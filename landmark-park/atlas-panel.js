import {AtlasTags} from './atlas-tags.js?v=12';

const byId = id => document.getElementById(id);
const partNotes = {
  'winged-horses':'The edges of the horses can blend into the surrounding rock.',
  window:'Some window frames are included in the highlight.',
  water:'Estimated water surface. Some wet stone edges are included.'
};

function samePose(a,b) {
  return ['eye','target','up'].every(key=>a[key].every((value,i)=>Math.abs(value-b[key][i])<=1e-4));
}

export class AtlasPanel {
  constructor({select,poseChanged}) {
    this.select=select;this.poseChanged=poseChanged;
    this.choices=new Map();
    this.active=null;this.pose=null;this.poseRequest=0;
    this.returnMode='all';this.opener=null;this.selectionRequest=0;
    this.tags=new AtlasTags(byId('atlasTags'),
      (id,button,keyboard)=>this.toggle(id,button,keyboard),()=>this.closeNote());
    this.all=byId('atlasAll');
    this.all.setAttribute('aria-label','All parts');
    this.all.addEventListener('click',()=>this.toggle('all'));
  }
  async toggle(id,button,keyboard=false) {
    if(id===this.active && id!=='all'){await this.closeNote();return;}
    const request=++this.selectionRequest;
    if(id==='all'){
      this.opener=null;
      await this.select(this.active==='all'?null:'all');
      return;
    }
    if(!this.active || this.active==='all')this.returnMode=this.active;
    this.opener=button;
    await this.select(id);
    if(request!==this.selectionRequest || this.active!==id)return;
    const card=document.querySelector('.part-note[data-label-id="'+id+'"]');
    if(!card || !card.getClientRects().length)return;
    if(keyboard)card.querySelector('.note-close')?.focus({preventScroll:true});
    const bounds=card.getBoundingClientRect();
    if(bounds.bottom<0 || bounds.top>innerHeight)card.scrollIntoView({block:'nearest'});
  }
  async closeNote() {
    const id=this.active;
    if(!id || id==='all')return;
    const request=++this.selectionRequest;
    const opener=this.opener;
    const mode=this.returnMode;
    this.opener=null;
    await this.select(mode);
    if(request!==this.selectionRequest || !this.scene || this.active!==mode)return;
    const target=opener?.isConnected && opener.getClientRects().length ? opener : this.choices.get(id);
    target?.focus({preventScroll:true});
  }
  setScene(scene) {
    this.scene=scene?.overlays?scene:null;
    this.pose=null;this.poseRequest++;this.active=null;
    this.returnMode='all';this.opener=null;this.selectionRequest++;
    byId('atlasPanel').hidden=!this.scene;
    this.tags.draw([],null,()=>null);
    if(!this.scene || this.choices.size)return;
    for(const label of scene.overlays) {
      const chip=document.createElement('button');
      chip.type='button';chip.textContent=label.en;
      chip.dataset.part=label.id;chip.style.setProperty('--part-color',label.color);
      chip.setAttribute('aria-pressed','false');
      chip.setAttribute('aria-controls','trevi-part-note');
      chip.setAttribute('aria-expanded','false');
      if(partNotes[label.id])chip.title=partNotes[label.id];
      chip.addEventListener('click',event=>this.toggle(label.id,chip,event.detail===0));
      byId('atlasParts').append(chip);this.choices.set(label.id,chip);
    }
  }
  // Only previously shared URLs with an explicit pose need the photo-camera table.
  async setPose(id,renderer) {
    const scene=this.scene;
    if(!scene || !/^\d+$/.test(String(id)))return;
    const request=++this.poseRequest;
    if(!this.viewTable) {
      this.viewTable=fetch(scene.views).then(response=>{
        if(!response.ok)throw Error('The shared camera view could not be loaded.');
        return response.json();
      }).catch(error=>{this.viewTable=null;throw error;});
    }
    const {views}=await this.viewTable;
    if(request!==this.poseRequest)return;
    const view=views.find(item=>item.id===Number(id));
    if(!view)return;
    this.pose=null;
    await renderer.useView(scene.id,view.camera);
    const camera=renderer.getState().camera;
    if(request===this.poseRequest && camera && samePose(view.camera,camera)){
      this.pose={id:String(view.id),camera};
    }
  }
  sync(state,renderer,busy) {
    if(!this.scene)return;
    const full=state?.fullScene===this.scene.id && state.view===this.scene.id;
    const active=full?state.overlayMode:null;
    this.active=active;
    this.all.setAttribute('aria-pressed',String(active==='all'));
    this.all.disabled=!full || busy;
    for(const [id,chip] of this.choices) {
      chip.disabled=this.all.disabled;
      chip.setAttribute('aria-pressed',String(active===id));
      chip.setAttribute('aria-expanded',String(active===id));
    }
    if(this.pose && full && !samePose(this.pose.camera,state.camera)){
      this.pose=null;this.poseChanged();
    }
    this.tags.draw(this.scene.overlays,active,point=>renderer.projectPoint(point));
  }
}
