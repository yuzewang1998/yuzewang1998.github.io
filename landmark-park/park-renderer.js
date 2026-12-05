import {Miniatures} from './miniatures.js?v=12';
import {makeSorter} from './sort-worker.js';
import {packingWidth,fullVertex,batchPrograms,compositeFragment,program,packedTexture,targets,dropTargets,bindTextures} from './park-gl.js?v=16';

const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>scale(a,1/(Math.hypot(...a)||1));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const frame=()=>new Promise(requestAnimationFrame);
const weightsA=[1,0,0,0];
const moveCodes=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE']);

function axes(camera){
  const forward=unit(sub(camera.target,camera.eye));
  const right=unit(cross(forward,camera.up));
  return {forward,right,down:unit(cross(forward,right))};
}

async function read(path,Type,count,signal,onBytes){
  const response=await fetch(path,{signal});
  if(!response.ok)throw Error('Unable to load the model ('+response.status+').');
  const expected=count*Type.BYTES_PER_ELEMENT;
  const wrongSize=()=>Error('Unexpected model file size for '+path);
  if(!response.body?.getReader){
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==expected)throw wrongSize();
    onBytes(bytes.byteLength);
    return new Type(bytes);
  }
  const bytes=new Uint8Array(expected),reader=response.body.getReader();
  let loaded=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(loaded+value.byteLength>expected){await reader.cancel();throw wrongSize();}
      bytes.set(value,loaded);loaded+=value.byteLength;
      onBytes(loaded);
    }
  }finally{reader.releaseLock();}
  if(loaded!==expected)throw wrongSize();
  return new Type(bytes.buffer);
}

export class ParkRenderer {
  constructor(canvas,options={}){
    this.canvas=canvas;this.options=options;
    const gl=canvas.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,premultipliedAlpha:false,powerPreference:'high-performance'});
    if(!gl)throw Error('Enable WebGL 2 and hardware acceleration to open the 3D viewer.');
    this.gl=gl;
    this.weights={};this.view='overview';this.fullScene=null;
    this.shTextures=[];this.photoCamera=null;
    this.overlayMasks=new Map();this.overlayTexture=null;
    this.overlayVersion=0;this.overlayMode=null;this.overlayLoading=false;
    this.counts={};this.ready=false;this.loading=false;this.locked=false;
    this.cached=null;this.selectedReferences={};this.referenceVersion=0;this.referenceLoading=false;this.generation=0;this.sortGeneration=0;
    this.pointers=new Map();this.moveKeys=new Set();this.autoFit=true;this.count=0;
    this.resize=new ResizeObserver(()=>{
      if(this.camera && this.autoFit && !this.flight && !this.loading)
        this.camera=this.fittedCamera(this.fullScene||'overview');
      this.cameraChanged();
    });
    this.resize.observe(canvas);this.controls();
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();this.contextLost=true;this.moveKeys.clear();this.options.onError?.(new Error('The graphics connection was lost. Reload the viewer to reconnect.'));
    });
  }
  async init(manifest){
    this.manifest=manifest;this.sites=manifest.scenes;
    if(!this.sites.length)throw Error('No landmarks are listed in the park manifest.');
    this.sites.forEach(s=>{
      if(s.references.length<4 || new Set(s.references.map(r=>r.id)).size!==s.references.length)
        throw Error('Some lighting references are missing for '+s.title+'.');
      this.weights[s.id]=[...weightsA];this.selectedReferences[s.id]=s.references.slice(0,4).map(r=>r.id);
    });
    this.camera=this.fittedCamera('overview');
    this.options.onStatus?.('Loading scene…');
    this.miniatures=new Miniatures(this.gl,this.sites);
    this.counts=Object.fromEntries(this.sites.map(s=>[s.id,0]));
    this.draw();this.ready=true;this.notify();return this;
  }
  prepareGaussians(){
    if(this.shaders)return;
    const gl=this.gl;
    this.float=!!gl.getExtension('EXT_color_buffer_float');
    this.shaders=batchPrograms(gl);this.mix=program(gl,fullVertex,compositeFragment);
    this.vao=gl.createVertexArray();this.indices=gl.createBuffer();
    gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.indices);
    gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,1,gl.UNSIGNED_INT,0,0);gl.vertexAttribDivisor(0,1);
    this.empty=gl.createVertexArray();gl.bindVertexArray(this.empty);
  }
  scene(id){return this.sites.find(s=>s.id===id);}
  fittedCamera(view){
    const photo=view===this.fullScene ? this.photoCamera : null;
    const c=view==='overview'?this.manifest.overview:(photo||this.scene(view).camera);
    const w=this.canvas.clientWidth||800,h=this.canvas.clientHeight||500;
    const fit=Math.max(1,(c.aspect || (view==='overview'?1.65:1.35))/(w/h));
    if(view!=='overview'){
      // Frame the source photo on narrower screens without moving away from its calibrated eye.
      const fovY=2*Math.atan(Math.tan(c.fovY*Math.PI/360)*fit)*180/Math.PI;
      return {eye:[...c.eye],target:[...c.target],up:[...c.up],fovY};
    }
    return {eye:add(c.target,scale(sub(c.eye,c.target),fit)),target:[...c.target],up:[...(c.up||[0,-1,0])],fovY:c.fovY};
  }
  async useView(id,camera){
    if(this.locked)throw Error('Unlock the camera to change views.');
    if(this.view!==id || this.fullScene!==id || this.loading || !this.orderReady)
      throw Error('Open a landmark to use this view.');
    const vectors=[camera?.eye,camera?.target,camera?.up];
    if(!vectors.every(v=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite))
      || !Number.isFinite(camera.fovY) || camera.fovY<=0 || camera.fovY>=180
      || !Number.isFinite(camera.aspect) || camera.aspect<=0
      || Math.hypot(...cross(sub(camera.target,camera.eye),camera.up))<1e-8)
      throw Error('This camera view is unavailable.');
    this.stopFlight();this.pointers.clear();this.moveKeys.clear();this.tap=null;
    this.photoCamera=camera;
    this.autoFit=true;this.camera=this.fittedCamera(id);this.cameraChanged();this.notify();
    const version=this.generation;
    await this.waitForSort(version);
    return this.generation===version;
  }
  dropCache(){
    this.cached?.controller.abort();this.cached=null;
  }
  sceneCache(s){
    if(this.cached?.id===s.id)return this.cached;
    this.dropCache();
    const width=packingWidth(s.full.count,this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));
    return this.cached={id:s.id,width,assets:new Map(),pending:new Map(),received:new Map(),controller:new AbortController()};
  }
  cachedAsset(cache,path,Type,count,store=cache.assets){
    if(store.has(path))return store.get(path);
    if(cache.pending.has(path))return cache.pending.get(path);
    const signal=cache.controller.signal;
    const request=read(path,Type,count,signal,bytes=>{
      cache.received.set(path,bytes);
      cache.report?.();
    }).then(data=>{
      if(signal.aborted)throw new DOMException('The selected landmark changed','AbortError');
      store.set(path,data);return data;
    }).finally(()=>{cache.pending.delete(path);cache.received.delete(path);});
    cache.pending.set(path,request);return request;
  }
  async loadAssets(cache,files,onProgress){
    const missing=files.filter(f=>!(f.store||cache.assets).has(f.path));
    const total=missing.reduce((sum,f)=>sum+f.count*f.type.BYTES_PER_ELEMENT,0);
    let previous=-1;
    const report=()=>{
      if(!onProgress || !total)return;
      const loaded=missing.reduce((sum,f)=>sum+((f.store||cache.assets).get(f.path)?.byteLength??cache.received.get(f.path)??0),0);
      const percent=Math.floor(100*loaded/total);
      if(previous!==percent){previous=percent;onProgress(loaded,total);}
    };
    cache.report=report;
    try{
      report();
      return await Promise.all(files.map(f=>this.cachedAsset(cache,f.path,f.type,f.count,f.store)));
    }finally{if(cache.report===report)cache.report=null;}
  }
  trimCache(site,ids){
    const cache=this.cached;
    if(cache?.id!==site.id)return;
    const keep=new Set([site.full.geometry,...site.references.filter(r=>ids.includes(r.id)).map(r=>r.sh)]);
    for(const path of cache.assets.keys())if(!keep.has(path))cache.assets.delete(path);
  }
  async loadDetail(site,cache,overlayMode,onProgress){
    const ids=this.selectedReferences[site.id],refs=ids.map(id=>site.references.find(r=>r.id===id));
    const n=site.full.count;
    const masks=(site.overlays||[]).filter(label=>overlayMode==='all' || label.id===overlayMode);
    const [geom,...values]=await this.loadAssets(cache,[
      {path:site.full.geometry,type:Float32Array,count:n*12},
      ...refs.map(r=>({path:r.sh,type:Uint8Array,count:n*48})),
      ...masks.map(label=>({path:label.mask,type:Uint8Array,count:n,store:this.overlayMasks}))
    ],onProgress);
    return {geom,sh:values.slice(0,refs.length),ids,width:cache.width};
  }
  exhibitCenter(s){
    const bounds=this.miniatures?.bounds?.get(s.id);
    return bounds?lerp(bounds.min,bounds.max,.5):add(s.exhibit,[0,-1.28*(s.exhibitScale||1),0]);
  }
  exhibitCamera(s){
    const target=this.exhibitCenter(s),c=this.camera;
    const offset=sub(c.eye,c.target),r=Math.hypot(...offset);
    const distance=Math.min(r,7.5*(s.exhibitScale||1));
    return {eye:add(target,scale(unit(offset),distance)),target,up:[0,-1,0],fovY:c.fovY};
  }
  cancelReference(){
    ++this.referenceVersion;
    if(this.referenceLoading && this.fullScene)this.selectedReferences[this.fullScene]=this.activeRefIds;
    this.referenceLoading=false;
  }
  focus(id,options){
    const activation=this.enter(id,options);this.activation=activation;return activation;
  }
  async enter(id,{approach=false,direct=false,onLoadStart,onDetailReady,overlayMode=null,onProgress}={}){
    const site=this.scene(id);if(!site || !this.ready)throw Error('This landmark is still loading.');
    const version=++this.generation;
    this.cancelReference();
    this.stopFlight();this.pointers.clear();this.moveKeys.clear();this.tap=null;this.view=id;
    if(this.fullScene===id && this.orderReady){
      this.loading=false;
      if(version===this.generation && this.activeRefIds!==this.selectedReferences[id])await this.applyReferences(site);
      this.notify();return;
    }
    this.showCartoon();
    try{
      if(approach){
        this.loading=false;this.autoFit=false;
        await this.flyTo(this.exhibitCamera(site),2200,true);
        if(version!==this.generation)return;
      }
      this.loading=true;this.autoFit=true;
      onLoadStart?.();
      this.options.onStatus?.('Loading scene…');
      const flight=approach||direct ? null : this.flyTo(this.exhibitCamera(site));
      this.notify();
      const cache=this.sceneCache(site);
      const getDetail=()=>this.loadDetail(site,cache,overlayMode,onProgress);
      const download=getDetail().then(detail=>{
        if(version===this.generation)this.options.onStatus?.('Preparing scene…');
        return detail;
      });
      let [detail]=await Promise.all([download,flight]);
      while(version===this.generation && detail.ids!==this.selectedReferences[id])detail=await getDetail();
      if(version!==this.generation)return;
      onDetailReady?.();
      this.parkCamera=this.camera;
      this.camera=this.fittedCamera(id);
      this.installGeometry(site,detail);
      await this.waitForSort(version);
      if(version===this.generation){
        this.loading=false;
        if(this.activeRefIds!==this.selectedReferences[id])await this.applyReferences(site);
        this.notify();
      }
    }catch(e){
      if(version!==this.generation || e.name==='AbortError')return;
      this.dropCache();this.loading=false;
      if(!this.contextLost)await this.overview();
      this.notify();throw e;
    }
  }
  async overview(){
    if(!this.ready)return;
    ++this.generation;this.cancelReference();
    if(this.cached?.pending.size)this.dropCache();
    this.stopFlight();
    this.pointers.clear();this.moveKeys.clear();this.tap=null;this.view='overview';this.loading=false;this.autoFit=true;
    this.showCartoon();
    this.options.onStatus?.('Loading scene…');this.notify();
    await this.flyTo(this.fittedCamera('overview'));
  }
  flyTo(dest,duration=760,dolly=false){
    this.stopFlight();
    const start=this.camera,begin=performance.now();
    const time=matchMedia('(prefers-reduced-motion: reduce)').matches?0:duration;
    const offset=sub(start.eye,start.target);
    const zoom=Math.hypot(...sub(dest.eye,dest.target))/(Math.hypot(...offset)||1);
    return new Promise(resolve=>{
      const token={resolve};this.flight=token;
      const tick=now=>{
        if(this.flight!==token)return;
        const x=time?clamp((now-begin)/time,0,1):1,t=x*x*(3-2*x);
        const target=lerp(start.target,dest.target,t);
        // A dolly keeps its viewing direction and scales the subject smoothly on screen.
        const eye=dolly ? add(target,scale(offset,zoom**t)) : lerp(start.eye,dest.eye,t);
        this.camera={eye,target,up:unit(lerp(start.up,dest.up,t)),fovY:start.fovY+(dest.fovY-start.fovY)*t};
        this.cameraChanged();
        if(x<1)token.frame=requestAnimationFrame(tick);
        else{this.flight=null;this.notify();resolve();}
      };
      token.frame=requestAnimationFrame(tick);
    });
  }
  stopFlight(){
    if(this.flight){cancelAnimationFrame(this.flight.frame);this.flight.resolve();this.flight=null;}
  }
  releaseGeometry(){
    const gl=this.gl;
    ++this.overlayVersion;this.overlayMode=null;this.overlayLoading=false;
    if(this.overlayTexture){gl.deleteTexture(this.overlayTexture);this.overlayTexture=null;}
    this.worker?.terminate();this.worker=null;this.localSort=null;this.sortBusy=false;
    this.sorted=-1;this.orderReady=false;this.lastForward=null;
    for(const t of this.shTextures)gl.deleteTexture(t);
    this.shTextures=[];
    if(this.geom)gl.deleteTexture(this.geom);
    if(this.colors)dropTargets(gl,this.colors);
    if(this.sceneTarget)dropTargets(gl,this.sceneTarget);
    if(this.indices){
      gl.bindBuffer(gl.ARRAY_BUFFER,this.indices);gl.bufferData(gl.ARRAY_BUFFER,0,gl.DYNAMIC_DRAW);
    }
    this.geom=null;this.colors=null;this.sceneTarget=null;this.count=0;this.fullScene=null;this.activeRefIds=null;
  }
  showCartoon(){
    this.photoCamera=null;
    if(this.parkCamera){this.camera=this.parkCamera;this.parkCamera=null;}
    if(this.count || this.geom || this.colors)this.releaseGeometry();
    this.counts=Object.fromEntries(this.sites.map(s=>[s.id,0]));
    this.cameraChanged();
  }
  installGeometry(site,{geom,sh,ids,width}){
    this.prepareGaussians();
    const gl=this.gl;
    this.count=site.full.count;this.counts[site.id]=this.count;
    this.fullScene=site.id;this.width=width;this.activeRefIds=ids;
    this.geom=packedTexture(gl,width,geom,gl.RGBA32F,gl.FLOAT);
    for(const coeff of sh)this.shTextures.push(packedTexture(gl,width,coeff,gl.RGBA8,gl.UNSIGNED_BYTE));
    this.colors=targets(gl,width,Math.ceil(this.count/width),this.float,4);
    this.dirtyColors=true;this.dirtyScene=true;this.orderReady=false;
    this.trimCache(site,ids);this.resetSort(geom);this.cameraChanged();
  }
  resetSort(geom){
    this.worker?.terminate();this.worker=null;this.sortBusy=false;this.localSort=null;this.sorted=-1;this.lastForward=null;
    const positions=()=>{
      const xyz=new Float32Array(geom.length/4);
      for(let i=0,j=0;i<geom.length;i+=12){
        xyz[j++]=geom[i];xyz[j++]=geom[i+1];xyz[j++]=geom[i+2];
      }
      return xyz;
    };
    const fallback=()=>{this.worker?.terminate();this.worker=null;this.localSort=makeSorter(positions());this.sortBusy=false;this.requestSort();};
    try{
      const w=new Worker(new URL('./sort-worker.js',import.meta.url),{type:'module'});this.worker=w;
      w.onmessage=({data})=>{if(w===this.worker)this.applySort(data.version,data.result);};
      w.onerror=()=>{if(w===this.worker)fallback();};
      const xyz=positions();w.postMessage({xyz},[xyz.buffer]);
    }catch{this.worker?.terminate();this.worker=null;this.localSort=makeSorter(positions());}
  }
  requestSort(){
    if(this.sortBusy || !this.camera || !this.count || this.sorted===this.sortGeneration)return;
    this.sortBusy=true;
    const version=this.sortGeneration,{forward}=axes(this.camera);
    if(this.worker)this.worker.postMessage({version,forward});
    else this.applySort(version,this.localSort(forward));
  }
  applySort(version,order){
    const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.indices);gl.bufferData(gl.ARRAY_BUFFER,order,gl.DYNAMIC_DRAW);
    this.sorted=version;this.orderReady=true;this.sortBusy=false;this.dirtyScene=true;
    this.schedule();if(this.sorted!==this.sortGeneration)this.requestSort();
  }
  cameraChanged(){
    if(!this.camera)return;
    const {forward}=axes(this.camera);
    if(!this.lastForward || dot(forward,this.lastForward)<1-1e-12){
      ++this.sortGeneration;this.lastForward=forward;this.requestSort();
    }
    this.dirtyColors=true;this.dirtyScene=true;this.schedule();
  }
  async setReference(id,slot,refId,onProgress){
    const site=this.scene(id);
    if(!site || !Number.isInteger(slot) || slot<0 || slot>=4 || !site.references.some(r=>r.id===refId))
      throw Error('This lighting reference is unavailable.');
    const ids=[...this.selectedReferences[id]],other=ids.indexOf(refId);
    if(other===slot)return;
    if(other!==-1)ids[other]=ids[slot];
    ids[slot]=refId;this.selectedReferences[id]=ids;
    if(this.view!==id){this.notify();return;}
    if(this.loading){await this.activation;return;}
    await this.applyReferences(site,onProgress);
  }
  async setOverlay(id,mode){
    const site=this.scene(id);
    const labels=site?.overlays || (site?.overlay ? [site.overlay] : []);
    if(!labels.length || this.fullScene!==id || this.view!==id)
      throw Error('Open a landmark with segmentation to highlight a part.');
    if(mode===true)mode='oceanus';
    if(mode===false || mode==='off' || mode===undefined)mode=null;
    const selected=mode==='all' ? labels : labels.filter(label=>label.id===mode);
    if(mode!==null && !selected.length)throw Error('This part is unavailable.');
    const version=++this.overlayVersion;
    this.overlayLoading=false;
    if(mode===this.overlayMode){this.notify();return;}
    if(mode===null){
      this.gl.deleteTexture(this.overlayTexture);this.overlayTexture=null;
      this.overlayMode=null;this.dirtyColors=true;this.dirtyScene=true;
      this.schedule();this.notify();return;
    }
    this.overlayLoading=true;this.notify();
    try{
      const masks=await Promise.all(selected.map(label=>this.cachedAsset(this.cached,label.mask,Uint8Array,site.full.count,this.overlayMasks)));
      if(version!==this.overlayVersion || this.contextLost)return;
      const packed=new Uint8Array(site.full.count*4);
      // Encode the winner's tint and confidence once per selection. All views and
      // all four light endpoints then use the same occlusion-correct membership.
      selected.forEach((label,index)=>{
        const color=label.id==='oceanus' ? 0 : Number.parseInt(label.color.slice(1),16);
        const r=color>>16,g=(color>>8)&255,b=color&255,mask=masks[index];
        for(let i=0,j=0;i<mask.length;i++,j+=4){
          if(mask[i]<=packed[j+3])continue;
          packed[j]=r;packed[j+1]=g;packed[j+2]=b;packed[j+3]=mask[i];
        }
      });
      const gl=this.gl,texture=packedTexture(gl,this.width,packed,gl.RGBA8,gl.UNSIGNED_BYTE);
      gl.deleteTexture(this.overlayTexture);this.overlayTexture=texture;
      this.overlayMode=mode;this.dirtyColors=true;this.dirtyScene=true;this.schedule();
    }catch(error){
      if(version===this.overlayVersion)throw error;
    }finally{
      if(version===this.overlayVersion){this.overlayLoading=false;this.notify();}
    }
  }
  async applyReferences(site,onProgress){
    const ids=this.selectedReferences[site.id],old=this.activeRefIds;
    if(!old || ids===old)return;
    const version=++this.referenceVersion,cache=this.cached;
    this.referenceLoading=true;this.notify();
    const gl=this.gl,newTextures=[];
    try{
      const refs=ids.map(id=>site.references.find(r=>r.id===id));
      const data=await this.loadAssets(cache,refs.map(r=>({path:r.sh,type:Uint8Array,count:site.full.count*48})),onProgress);
      if(version!==this.referenceVersion)return;
      const next=ids.map((id,i)=>{
        const index=old.indexOf(id);
        if(index>=0)return this.shTextures[index];
        const tex=packedTexture(gl,this.width,data[i],gl.RGBA8,gl.UNSIGNED_BYTE);
        newTextures.push(tex);return tex;
      });
      this.shTextures.forEach(t=>{if(!next.includes(t))gl.deleteTexture(t);});
      this.shTextures=next;this.activeRefIds=ids;
      this.trimCache(site,ids);this.dirtyColors=true;this.dirtyScene=true;this.schedule();
    }catch(e){
      for(const t of newTextures)gl.deleteTexture(t);
      if(version!==this.referenceVersion)return;
      this.selectedReferences[site.id]=old;throw e;
    }finally{
      if(version===this.referenceVersion){this.referenceLoading=false;this.notify();}
      else if(this.cached===cache && this.fullScene===site.id && !this.referenceLoading)this.trimCache(site,this.activeRefIds);
    }
  }
  setWeights(id,w){
    if(!this.weights[id] || w?.length!==4 || !w.every(x=>Number.isFinite(x)&&x>=0))throw Error('Invalid lighting weights.');
    const sum=w.reduce((a,b)=>a+b,0);if(!sum)return;
    this.weights[id]=w.map(x=>x/sum);
    this.schedule();this.notify();
  }
  setLocked(locked){
    this.locked=!!locked;this.pointers.clear();this.moveKeys.clear();
    if(this.locked)this.stopFlight();this.notify();
  }
  getState(){
    const weights=Object.fromEntries(Object.entries(this.weights).map(([id,w])=>[id,[...w]]));
    const selectedReferences=Object.fromEntries(Object.entries(this.selectedReferences).map(([id,ids])=>
      [id,[...(this.referenceLoading && id===this.fullScene ? this.activeRefIds : ids)]]));
    const c=this.camera;
    return {selectedReferences,referenceLoading:this.referenceLoading,overlayMode:this.overlayMode,overlayEnabled:this.overlayMode!==null,overlayLoading:this.overlayLoading,view:this.view,locked:this.locked,ready:this.ready,contextLost:!!this.contextLost,loading:this.loading,moving:!!this.flight,fullScene:this.fullScene,
      representation:this.fullScene&&this.orderReady?'gaussian':'cartoon',residentFullScenes:this.shTextures.length?[this.fullScene]:[],
      cachedFullScenes:this.cached?[this.cached.id]:[],
      counts:{...this.counts},weights,camera:c&&{eye:[...c.eye],target:[...c.target],up:[...c.up],fovY:c.fovY}};
  }
  notify(){this.options.onChange?.(this.getState());}
  project(id,part='center'){
    const s=this.scene(id),c=this.camera;
    if(!s||!c)return {x:0,y:0,visible:false};
    if(this.fullScene && this.fullScene!==id)return {x:0,y:0,visible:false};
    const point=this.fullScene ? (s.center||s.camera.target) : (part==='pin'&&s.pin ? s.pin : this.exhibitCenter(s));
    return this.projectPoint(point);
  }
  projectPoint(point){
    const c=this.camera;
    if(!c)return {x:0,y:0,z:0,visible:false};
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    const {right,down,forward}=axes(c),off=sub(point,c.eye),z=dot(off,forward);
    if(z<=.04)return {x:0,y:0,z,visible:false};
    const focal=.5*h/Math.tan(c.fovY*Math.PI/360);
    const x=w*.5+dot(off,right)*focal/z,y=h*.5+dot(off,down)*focal/z;
    return {x,y,z,visible:x>=0&&y>=0&&x<=w&&y<=h};
  }
  pickCartoon(clientX,clientY){
    if(this.view!=='overview'||!this.ready)return null;
    const rect=this.canvas.getBoundingClientRect(),c=this.camera,{right,down,forward}=axes(c);
    const focal=.5*rect.height/Math.tan(c.fovY*Math.PI/360);
    const ray=add(forward,add(scale(right,(clientX-rect.left-rect.width/2)/focal),
                              scale(down,(clientY-rect.top-rect.height/2)/focal)));
    let best=null,nearest=Infinity;
    for(const s of this.sites){
      const bounds=this.miniatures.bounds?.get(s.id);
      let eye=c.eye,dir=ray,lo=bounds?.min,hi=bounds?.max;
      if(!bounds){
        // Rotate the ray into the miniature's upright local exhibit box.
        const yaw=s.exhibitYaw||0,cs=Math.cos(yaw),sn=Math.sin(yaw),k=s.exhibitScale||1;
        const local=v=>[cs*v[0]+sn*v[2],v[1],-sn*v[0]+cs*v[2]];
        eye=local(sub(c.eye,s.exhibit));dir=local(ray);
        lo=[-2.15*k,-3.0*k,-1.25*k];hi=[2.15*k,.05*k,1.25*k];
      }
      let near=0,far=nearest;
      for(let i=0;i<3 && far>=near;i++){
        if(Math.abs(dir[i])<1e-8){
          if(eye[i]<lo[i] || eye[i]>hi[i])far=-1;
        }else{
          const a=(lo[i]-eye[i])/dir[i],b=(hi[i]-eye[i])/dir[i];
          near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
        }
      }
      if(far>=near && near<nearest){nearest=near;best=s;}
    }
    return best;
  }
  controls(){
    const el=this.canvas;el.style.touchAction='none';
    const stopKeys=()=>this.moveKeys.clear();
    window.addEventListener('blur',stopKeys);
    window.addEventListener('pagehide',stopKeys);
    document.addEventListener('visibilitychange',stopKeys);
    document.addEventListener('focusin',e=>{if(e.target!==el)stopKeys();});
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey){stopKeys();return;}
      if(e.defaultPrevented || e.isComposing || !moveCodes.has(e.code))return;
      if(e.target!==el && e.target!==document.body)return;
      if(this.locked || !this.ready || this.loading || this.flight || this.contextLost)return;
      e.preventDefault();
      if(e.repeat || this.moveKeys.has(e.code))return;
      this.stepKeys(performance.now());
      this.moveKeys.add(e.code);this.autoFit=false;this.schedule();
    });
    window.addEventListener('keyup',e=>{
      if(!this.moveKeys.has(e.code))return;
      this.stepKeys(performance.now());this.moveKeys.delete(e.code);
    });
    el.addEventListener('contextmenu',e=>e.preventDefault());
    el.addEventListener('pointerdown',e=>{
      if(this.locked || !this.ready || this.loading || (this.flight && this.view!=='overview'))return;
      this.stopFlight();this.autoFit=false;el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);
      this.tap=!this.pointers.size&&e.button===0&&!e.shiftKey ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
      this.pointers.set(e.pointerId,[e.clientX,e.clientY]);e.preventDefault();
    });
    el.addEventListener('pointermove',e=>{
      const prev=this.pointers.get(e.pointerId);if(!prev || this.locked)return;
      const pos=[e.clientX,e.clientY],dx=pos[0]-prev[0],dy=pos[1]-prev[1];
      if(this.tap&&Math.hypot(this.tap.x-pos[0],this.tap.y-pos[1])>5)this.tap=null;
      if(this.pointers.size===2){
        const other=[...this.pointers.entries()].find(([id])=>id!==e.pointerId)[1];
        const before=Math.hypot(prev[0]-other[0],prev[1]-other[1]),after=Math.hypot(pos[0]-other[0],pos[1]-other[1]);
        if(!this.zoomPaused()){
          if(before>2 && after>2)this.dolly(before/after,(pos[0]+other[0])/2,(pos[1]+other[1])/2);
          if(!this.zoomPaused())this.pan(dx/2,dy/2);
        }
      }else if(e.shiftKey || e.buttons===2 || e.buttons===4)this.pan(dx,dy);
      else this.orbit(dx,dy);
      this.pointers.set(e.pointerId,pos);e.preventDefault();
    });
    for(const n of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(n,e=>{
      this.pointers.delete(e.pointerId);
      if(this.tap?.id!==e.pointerId)return;
      const tap=this.tap;this.tap=null;
      if(n==='pointerup'&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<=5){
        const site=this.pickCartoon(e.clientX,e.clientY);
        if(site)this.options.onZoomFocus?.(site.id);
      }
    });
    el.addEventListener('wheel',e=>{
      e.preventDefault();if(this.locked||!this.ready||this.loading||(this.flight && this.view!=='overview')||this.zoomPaused())return;
      this.stopFlight();this.autoFit=false;
      const pixel=e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1;
      this.dolly(Math.exp(clamp(e.deltaY*pixel*.001,-.6,.6)),e.clientX,e.clientY);
    },{passive:false});
  }
  stepKeys(now){
    const seconds=this.moveKeys.size ? clamp((now-this.keyTime)/1000,0,.2) : 0;
    this.keyTime=Math.max(now,this.keyTime??now);
    if(!seconds)return;
    const held=this.moveKeys;
    const c=this.camera,{forward,right}=axes(c);
    const along=held.has('KeyW')-held.has('KeyS');
    const across=held.has('KeyD')-held.has('KeyA');
    const rise=held.has('KeyQ')-held.has('KeyE');
    if(!along && !across && !rise)return;
    const direction=unit(add(add(scale(forward,along),scale(right,across)),scale(unit(c.up),rise)));
    const radius=Math.hypot(...sub(c.target,c.eye));
    const delta=scale(direction,.65*radius*seconds);
    // Backward flight uses the same foreground suppression as backing away with the wheel.
    if(this.fullScene)c.retreatReference=Math.min(radius,(c.retreatReference??radius)+dot(delta,forward));
    c.eye=add(c.eye,delta);c.target=add(c.target,delta);this.cameraChanged();
  }
  orbit(dx,dy){
    const c=this.camera,v=sub(c.eye,c.target),r=Math.hypot(...v);
    const up=unit(c.up),height=dot(v,up)/r;
    const level=unit(sub(v,scale(up,r*height)));
    const angle=-dx*.005,elevation=clamp(Math.asin(clamp(height,-1,1))+dy*.005,-1.43,1.43);
    const turned=add(scale(level,Math.cos(angle)),scale(cross(up,level),Math.sin(angle)));
    c.eye=add(c.target,add(scale(turned,r*Math.cos(elevation)),scale(up,r*Math.sin(elevation))));
    this.cameraChanged();
  }
  pan(dx,dy){
    const c=this.camera,{right,down}=axes(c),r=Math.hypot(...sub(c.eye,c.target));
    const k=2*r*Math.tan(c.fovY*Math.PI/360)/this.canvas.clientHeight;
    const delta=add(scale(right,-dx*k),scale(down,-dy*k));
    c.eye=add(c.eye,delta);c.target=add(c.target,delta);this.cameraChanged();
  }
  zoomPaused(){return performance.now()<(this.zoomPauseUntil||0);}
  dolly(factor,clientX,clientY){
    const c=this.camera,v=sub(c.eye,c.target),r=Math.hypot(...v);
    const preset=this.fittedCamera(this.view),homeDistance=Math.hypot(...sub(preset.eye,preset.target));
    const next=clamp(r*factor,Math.min(.12,homeDistance*.03),Math.max(120,homeDistance*8));
    // Keep the closest distance reached around this freely panned orbit target.
    // A newly opened landmark or registered photo gets a fresh camera object.
    if(this.fullScene)c.retreatReference=Math.min(c.retreatReference ?? r,next,r);
    const hasPointer=Number.isFinite(clientX)&&Number.isFinite(clientY);
    const site=hasPointer && factor<1 ? this.pickCartoon(clientX,clientY) : null;
    if(site){
      // Zoom around the indicated landmark so it stays under the cursor.
      const anchor=this.exhibitCenter(site);
      c.target=add(anchor,scale(sub(c.target,anchor),next/r));
    }
    c.eye=add(c.target,scale(unit(v),next));this.cameraChanged();
    if(!hasPointer)return;
    if(site && next<=.7*homeDistance && this.options.onZoomFocus){
      this.zoomPauseUntil=performance.now()+850;this.options.onZoomFocus(site.id);
    }else if(this.fullScene && factor>1 && next>=2.1*homeDistance && this.options.onZoomOverview){
      this.zoomPauseUntil=performance.now()+850;this.options.onZoomOverview();
    }
  }
  schedule(){
    if(this.raf || this.contextLost)return;
    this.raf=requestAnimationFrame(now=>{
      if(this.moveKeys.size)this.stepKeys(now);
      this.raf=0;
      try{this.draw();}catch(e){this.moveKeys.clear();this.options.onError?.(e);}
      this.notify();
      if(this.moveKeys.size)this.schedule();
    });
  }
  shade(){
    const gl=this.gl,{p,u}=this.shaders.color;
    gl.disable(gl.BLEND);gl.bindVertexArray(this.empty);gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.colors.fbo);gl.viewport(0,0,this.colors.width,this.colors.height);
    gl.uniform1i(u.count,this.count);gl.uniform1i(u.packedWidth,this.width);
    gl.uniform3fv(u.eye,this.camera.eye);
    const site=this.scene(this.fullScene);
    const matrix=site.worldToSH[0].map((_,j)=>site.worldToSH.map(row=>row[j])).flat();
    gl.uniformMatrix3fv(u.worldToSH,false,matrix);
    gl.uniform1i(u.highlightLabel,this.overlayMode!==null);
    bindTextures(gl,u,this.shaders.shNames,[this.geom,...this.shTextures,this.overlayTexture||this.geom]);
    this.activeRefIds.forEach((id,k)=>gl.uniform1fv(u[this.shaders.scaleNames[k]],site.references.find(r=>r.id===id).scales));
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  draw(){
    if(!this.miniatures || !this.camera || this.contextLost)return;
    const gl=this.gl,el=this.canvas,cssW=Math.max(el.clientWidth,1),cssH=Math.max(el.clientHeight,1);
    const dpr=Math.min(devicePixelRatio||1,1.5,1400/cssW,960/cssH);
    const w=Math.max(1,Math.round(cssW*dpr)),h=Math.max(1,Math.round(cssH*dpr));
    if(el.width!==w || el.height!==h){el.width=w;el.height=h;}
    const c=(!this.orderReady && this.parkCamera)||this.camera;
    const {right,down,forward}=axes(c),focal=.5*h/Math.tan(c.fovY*Math.PI/360);
    if(!this.count || !this.orderReady){
      this.miniatures.draw({camera:c,right,down,forward,width:w,height:h,focal});return;
    }
    if(!this.sceneTarget || this.sceneTarget.width!==w || this.sceneTarget.height!==h){
      dropTargets(gl,this.sceneTarget);this.sceneTarget=targets(gl,w,h,this.float,4);this.dirtyScene=true;
    }
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true,true,true,true);
    if(this.dirtyColors){this.shade();this.dirtyColors=false;}
    if(this.dirtyScene){
      const {p,u}=this.shaders.splat;
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.sceneTarget.fbo);gl.viewport(0,0,w,h);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(p);gl.bindVertexArray(this.vao);
      bindTextures(gl,u,this.shaders.colorNames,[this.geom,...this.colors.textures]);
      gl.uniform1i(u.packedWidth,this.width);gl.uniform2f(u.viewport,w,h);gl.uniform2f(u.focal,focal,focal);
      gl.uniform3fv(u.right,right);gl.uniform3fv(u.down,down);gl.uniform3fv(u.forward,forward);gl.uniform3fv(u.eye,c.eye);
      const photo=this.photoCamera || this.scene(this.fullScene).camera;
      const radius=Math.hypot(...sub(c.eye,c.target));
      // Returning to the calibrated camera restores its foreground, even after a close zoom.
      const retreat=Math.min(Math.max(0,radius-(c.retreatReference ?? radius)),
        Math.hypot(...sub(c.eye,photo.eye)),.58*radius);
      const base=Math.hypot(...sub(photo.eye,photo.target));
      const t=clamp(retreat/(.40*base),0,1);
      const landmarkDepth=dot(sub(this.scene(this.fullScene).camera.target,c.eye),forward);
      gl.uniform3f(u.retreat,retreat,t*t*(3-2*t),landmarkDepth);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.count);
      gl.disable(gl.BLEND);this.dirtyScene=false;
    }
    const {p,u}=this.mix;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.bindVertexArray(this.empty);gl.useProgram(p);
    bindTextures(gl,u,['imageA','imageB','imageC','imageD'],this.sceneTarget.textures);
    gl.uniform4fv(u.weights,this.weights[this.fullScene]);
    gl.uniform3fv(u.eye,c.eye);gl.uniform3fv(u.right,right);gl.uniform3fv(u.down,down);gl.uniform3fv(u.forward,forward);
    gl.uniform2f(u.viewport,w,h);gl.uniform1f(u.focal,focal);
    const site=this.scene(this.fullScene);gl.uniform3fv(u.siteCenter,site.center||site.camera.target);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  async waitForSort(version){
    for(let i=0;i<600;i++){if(version!==this.generation || !this.count || (this.orderReady && !this.sortBusy && this.sorted===this.sortGeneration))return;await frame();}
    throw Error('Depth sorting timed out.');
  }
  async settled(){
    const until=performance.now()+120000;
    while((this.loading||this.referenceLoading||this.overlayLoading||this.flight||this.sortBusy||this.raf) && performance.now()<until)await frame();
    if(this.loading||this.referenceLoading||this.overlayLoading||this.flight||this.sortBusy||this.raf)throw Error('The landmark took too long to load.');
  }
  async capture(){await this.settled();this.draw();return this.canvas.toDataURL('image/png');}
}
