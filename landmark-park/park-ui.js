import {AtlasPanel} from './atlas-panel.js?v=12';
import {setTreviChrome} from './trevi-chrome.js';
const $ = id => document.getElementById(id);
const home = 'overview';
const letters = 'ABCD';
const pins = new Map();
const scenes = new Map();
const navButtons = new Map();
let atlas;
let renderer, ready = false, active = home, busy = false, sequence = 0;
let pointId = null, latestPoint, pointFrame = 0;
let weightButtons = [], shownWeights = [], slotButtons = [], candidateButtons = [];
const activeSlots = new Map();
let displayedIds = [], pinsVisible = true, mixerScene = home;

window.parkStudio = {
  get renderer() { return renderer; },
  getState() { return {...(renderer?.getState() || {}), uiView:active, uiBusy:busy, uiReady:ready}; }
};
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function action(cls, label, fn) {
  const button = el('button',cls);
  button.type = 'button';
  button.setAttribute('aria-label',label);
  button.addEventListener('click',fn);
  return button;
}
function image(src) {
  const node = el('img');
  node.alt = ''; node.src = src; node.draggable = false;
  return node;
}
function status(text) {
  if (text && (!ready || busy)) $('loadText').textContent = text;
}
function progressText(label,loaded,total) {
  const mb=bytes=>(bytes/1e6).toFixed(1);
  return label+' '+Math.floor(100*loaded/total)+'% · '+mb(loaded)+' / '+mb(total)+' MB';
}
function fail(error) {
  const message = String(error?.message || error || 'Unable to load this scene.');
  if (!ready || renderer?.gl?.isContextLost()) {
    ready = false;
    document.body.dataset.ready = 'false';
    controls(); updatePins();
    $('load').hidden = false;
    $('load').querySelector('i').hidden = true;
    $('loadText').textContent = message;
    $('retry').hidden = false;
  } else {
    $('notice').textContent = message;
  }
}
function updatePins() {
  for (const [id,pin] of pins) {
    if (!pinsVisible || !ready || active !== home) { pin.hidden = true; continue; }
    const p = renderer.project(id,'pin');
    if (!p || !p.visible || !Number.isFinite(p.x+p.y)) {pin.hidden = true; continue;}
    pin.hidden = false;
    pin.style.transform = 'translate('+p.x+'px,'+p.y+'px) translate(-50%,var(--pin-offset,-100%))';
  }
}
function overlayControl(state) {
  atlas?.sync(state,renderer,busy);
}
function onChange(state) {
  updatePins();
  if (!state || !ready) return;
  overlayControl(state);
  if (active !== home && state.view === active) {
    const ids = state.selectedReferences?.[active];
    if (ids && ids.some((id,i)=>id !== displayedIds[i])) showReferences(ids);
  }
  const locked = !!state.locked;
  if ($('lock').getAttribute('aria-pressed') !== String(locked)) {
    $('lock').setAttribute('aria-pressed',String(locked));
    $('lock').textContent = locked ? 'Unlock view' : 'Lock view';
    $('scene').classList.toggle('is-locked',locked);
  }
}
function buildNavigation(manifest) {
  for (const scene of manifest.scenes) {
    scenes.set(scene.id,scene);
    const btn = action('dest','Visit '+scene.title,()=>navigate(scene.id));
    btn.dataset.scene = scene.id;
    btn.disabled = !ready;
    btn.setAttribute('aria-pressed','false');
    const place = el('span','place');
    place.append(el('strong','',scene.title),el('small','',scene.city));
    const arrow = el('span','arrow','↗');
    arrow.setAttribute('aria-hidden','true');
    btn.append(image('gallery/'+scene.id+'.jpg'),place,arrow);
    $('destinations').append(btn);
    navButtons.set(scene.id,btn);
    if (scene.id === 'trevi') {
      pins.set(scene.id,$('startTrevi'));
      continue;
    }
    const pin = action('pin','Visit '+scene.title,()=>navigate(scene.id));
    pin.dataset.pin = scene.id; pin.textContent = scene.title; pin.hidden = true;
    $('pins').append(pin);
    pins.set(scene.id,pin);
  }
}
function presentScene(id) {
  const trevi=id==='trevi';
  document.body.dataset.view=id;
  setTreviChrome(trevi);
  const gallery=$('sourceGallery'), photos=scenes.get(id)?.sourcePhotos;
  if(gallery.dataset.scene!==id){
    // Direct links may set the view before its manifest entry arrives.
    gallery.dataset.scene=scenes.has(id) || id===home ? id : '';
    gallery.hidden=!photos?.length;
    $('parkAbout').hidden=!gallery.hidden;
    $('sourcePhotos').replaceChildren(...(photos||[]).map(photo=>{
      const item=el('li');
      const thumb=el('img');
      thumb.alt=photo.alt; thumb.width=photo.width; thumb.height=photo.height;
      thumb.decoding='async'; thumb.src=photo.src;
      item.append(thumb);
      return item;
    }));
  }
  const title=scenes.get(id)?.title || (trevi?'Trevi Fountain':'Landmark Park');
  document.title=id===home?'Landmark Park':title+' · Landmark Park';
  $('scene').setAttribute('aria-label',title+' in 3D. Drag to orbit, Shift-drag to pan, and scroll to zoom.');
}
function controls() {
  overlayControl(renderer?.getState());
  $('pinToggle').hidden = active !== home;
  $('pinToggle').disabled = !ready;
  $('pinToggle').setAttribute('aria-pressed',String(pinsVisible));
  $('treviBack').hidden = active === home;
  $('treviBack').disabled = !ready;
  $('lock').disabled = !ready || busy;
  for (const [id,btn] of navButtons) {
    btn.disabled = !ready;
    btn.setAttribute('aria-pressed',String(id === active));
  }
  const disabled = !ready || busy || active === home;
  for (const btn of [...weightButtons,...slotButtons,...candidateButtons]) btn.disabled = disabled;
  $('mixer').setAttribute('aria-disabled',String(disabled));
}
function showWeights(weights) {
  if (!weights?.length || !weightButtons.length) return;
  shownWeights = weights;
  const u = weights[1]+weights[2], v = weights[2]+weights[3];
  $('mixer').style.setProperty('--u',u*100+'%');
  $('mixer').style.setProperty('--v',v*100+'%');
  weightButtons.forEach((btn,i)=>{
    const val = Math.round(weights[i]*1000)/10+'%';
    const out = btn.querySelector('output');
    if (out.textContent !== val) out.textContent = val;
    btn.setAttribute('aria-pressed',String(weights[i] > .99999));
  });
}
function commitWeights(weights) {
  if (!ready || busy || active === home) return;
  renderer.setWeights(active,weights);
  showWeights(weights);
}
function endpoint(index) { commitWeights([0,1,2,3].map(i=>Number(i===index))); }
function updateLocation() {
  const url = new URL(location.href);
  url.hash = active === home ? '' : active;
  const mode=scenes.get(active)?.overlays && renderer.getState().overlayMode;
  if (active==='trevi') url.searchParams.set('label',mode||'off');
  else url.searchParams.delete('label');
  if(atlas?.scene && atlas.pose)url.searchParams.set('view',atlas.pose.id);
  else url.searchParams.delete('view');
  if (url.href !== location.href) history.replaceState(null,'',url.href);
}
function legacyFullView() {
  if (location.hash !== '#full' || !location.pathname.startsWith('/reports/landmark-gs/miniature-park/')) return false;
  location.replace(new URL('../cartoon-v3/index.html#full', document.baseURI));
  return true;
}
function openLocation() {
  if (legacyFullView()) return;
  const id = location.hash.slice(1);
  const requested=new URL(location.href).searchParams.get('label');
  const allowed=scenes.get(id)?.overlays?.some(label=>label.id===requested);
  const mode=requested==='off' ? null : allowed ? requested : 'all';
  return navigate(scenes.has(id)?id:home,mode,new URL(location.href).searchParams.get('view'),true);
}
function showReferences(ids) {
  const scene = scenes.get(active);
  if (!scene || !weightButtons.length) return;
  displayedIds = [...ids];
  const slot = activeSlots.get(active) || 0;
  ids.forEach((id,i)=>{
    const ref = scene.references.find(r=>r.id===id);
    if (!ref) return;
    const btn = weightButtons[i];
    const img = btn.querySelector('img');
    if (img.getAttribute('src') !== ref.thumb) img.src = ref.thumb;
    const title=ref.title;
    btn.querySelector('.ref-info span').textContent = title;
    btn.setAttribute('aria-label','Use light '+letters[i]+', '+title);
    slotButtons[i].setAttribute('aria-pressed',String(i===slot));
    slotButtons[i].setAttribute('aria-label','Replace '+letters[i]+', currently '+title);
  });
  for (const btn of candidateButtons) {
    const used = ids.indexOf(btn.dataset.candidate);
    btn.setAttribute('aria-pressed',String(used === slot));
    if (used < 0) delete btn.dataset.assigned;
    else btn.dataset.assigned = letters[used];
    const position=used<0?', assign to '+letters[slot]:', in '+letters[used];
    btn.setAttribute('aria-label',btn.title+position);
  }
}
async function chooseReference(refId) {
  if (!ready || busy || active === home) return;
  const id = active, slot = activeSlots.get(id) || 0;
  if (displayedIds[slot] === refId) return;
  const seq = ++sequence;
  busy = true;
  $('notice').textContent = 'Loading light…';
  controls();
  try {
    await renderer.setReference(id,slot,refId,(loaded,total)=>{
      if(seq===sequence)$('notice').textContent=progressText('Loading light…',loaded,total);
    });
    if (seq === sequence) $('notice').textContent = '';
  } catch (error) {
    if (seq === sequence) fail(error);
  } finally {
    if (seq === sequence) {
      busy = false;
      const state = renderer.getState();
      showReferences(state.selectedReferences[id]);
      showWeights(state.weights[id]);
      controls();
    }
  }
}
function buildMixer(id) {
  mixerScene=id;
  if (pointFrame) cancelAnimationFrame(pointFrame);
  pointFrame = 0; latestPoint = null; pointId = null;
  $('lighting').hidden = id === home;
  $('overviewHint').hidden = id !== home;
  atlas.setScene(scenes.get(id));
  $('sceneTitle').textContent = scenes.get(id)?.title || '';
  $('sceneCity').textContent = id==='trevi' ? 'Rome, Italy' : scenes.get(id)?.city || '';
  weightButtons = []; slotButtons = []; candidateButtons = []; displayedIds = []; shownWeights = [];
  for (const key of ['weights','slots','candidates']) $(key).replaceChildren();
  $('library').open = false;
  if (id === home) return;
  const scene = scenes.get(id);
  for (let i=0;i<4;i++) {
    const btn = action('ref','Light '+letters[i],()=>endpoint(i));
    btn.dataset.endpoint = i;
    const photo = el('span','ref-photo'), info = el('span','ref-info');
    const img = el('img'); img.alt = ''; img.draggable = false;
    photo.append(img,el('b','',letters[i]));
    info.append(el('span'),el('output','','0%'));
    btn.append(photo,info);
    $('weights').append(btn);
    weightButtons.push(btn);
    const slot = action('slot','Replace '+letters[i],()=>{
      activeSlots.set(id,i);
      showReferences(displayedIds);
    });
    slot.dataset.slot = i; slot.textContent = letters[i];
    $('slots').append(slot);
    slotButtons.push(slot);
  }
  for (const ref of scene.references) {
    const title=ref.title;
    const candidate = action('candidate',title,()=>chooseReference(ref.id));
    candidate.dataset.candidate = ref.id;
    candidate.title = title;
    candidate.append(image(ref.thumb),el('span','',title));
    $('candidates').append(candidate);
    candidateButtons.push(candidate);
  }
  const state = renderer.getState();
  showReferences(state.selectedReferences?.[id] || scene.references.slice(0,4).map(r=>r.id));
  showWeights(state.weights?.[id] || [1,0,0,0]);
}
async function navigate(id,openOverlay='all',viewId=null,fromLink=false) {
  if (!ready || (!scenes.has(id) && id !== home) || (busy && active===id && !fromLink)) return;
  if (!fromLink && document.activeElement?.matches('#destinations button, #pins button, #treviBack'))
    $('scene').focus({preventScroll:true});
  const seq = ++sequence;
  const prior = active;
  const approach = id==='trevi' && prior===home && !fromLink;
  active = id; busy = true;
  const showDetail = () => {
    presentScene(id);
    if (mixerScene!==id) buildMixer(id);
    controls();
  };
  if (approach) {
    const stage=$('viewport'),bounds=stage.getBoundingClientRect();
    const visible=Math.min(innerHeight,bounds.bottom)-Math.max(0,bounds.top);
    if (visible < .8*Math.min(innerHeight,bounds.height))
      stage.scrollIntoView({block:'start',behavior:'instant'});
  } else showDetail();
  if (id==='trevi' && renderer.getState().locked) renderer.setLocked(false);
  $('notice').textContent = '';
  $('load').hidden = approach;
  $('loadText').textContent = 'Loading scene…';
  controls(); updatePins();
  try {
    if (id === home) await renderer.overview();
    else {
      await renderer.focus(id,{
        approach, direct: id==='trevi' && fromLink,
        overlayMode:openOverlay,
        onProgress:(loaded,total)=>{
          if(seq===sequence)status(progressText('Loading scene…',loaded,total));
        },
        onLoadStart: () => { $('load').hidden=false; },
        onDetailReady: approach ? showDetail : undefined
      });
      if (seq===sequence && atlas.scene){
        if(viewId!==null)await atlas.setPose(viewId,renderer);
        if(seq===sequence)await renderer.setOverlay(id,openOverlay);
      }
    }
  } catch (err) {
    if (seq === sequence) {
      const view = renderer.getState().view;
      if (view === home || scenes.has(view)) {
        active = view; presentScene(view);
        buildMixer(view);
      }
      fail(err);
    }
  } finally {
    if (seq === sequence) {
      busy = false; $('load').hidden = $('retry').hidden;
      if (active !== home) showWeights(renderer.getState().weights?.[active] || [1,0,0,0]);
      controls(); onChange(renderer.getState()); updateLocation();
    }
  }
}
function blend(u,v) { commitWeights([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v]); }
const clamp = x=>Math.max(0,Math.min(1,x));
function flushPoint() {
  pointFrame = 0;
  if (!latestPoint) return;
  const [x,y]=latestPoint, rect=$('mixer').getBoundingClientRect();
  latestPoint=null;
  // Include the border in the selectable corners, including subpixel touch positions.
  const coord=(value,start,size)=>value-start<=2?0:start+size-value<=2?1:clamp((value-start)/size);
  blend(coord(x,rect.left,rect.width),coord(y,rect.top,rect.height));
}
function setupMixer() {
  const box=$('mixer');
  box.addEventListener('pointerdown',event=>{
    if (!ready || busy || active === home || pointId !== null || event.button !== 0) return;
    pointId=event.pointerId;
    box.setPointerCapture(pointId); box.focus({preventScroll:true});
    latestPoint=[event.clientX,event.clientY]; flushPoint();
  });
  box.addEventListener('pointermove',event=>{
    if (pointId !== event.pointerId) return;
    latestPoint=[event.clientX,event.clientY];
    if (!pointFrame) pointFrame=requestAnimationFrame(flushPoint);
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) box.addEventListener(name,event=>{
    if (pointId !== event.pointerId) return;
    if (pointFrame) cancelAnimationFrame(pointFrame);
    if (name === 'pointerup') latestPoint=[event.clientX,event.clientY];
    flushPoint(); pointId=null;
  });
  box.addEventListener('keydown',event=>{
    if (!ready || busy || active === home) return;
    const k=event.key, step=event.shiftKey ? 0.1 : 0.025;
    if (/^[1-4]$/.test(k)) endpoint(Number(k)-1);
    else {
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];
      if (!dir) return;
      blend(clamp(shownWeights[1]+shownWeights[2]+dir[0]*step),
            clamp(shownWeights[2]+shownWeights[3]+dir[1]*step));
    }
    event.preventDefault();
  });
}
function prepareHomepageEntry() {
  const cancel=new AbortController();
  const stop=()=>cancel.abort();
  for(const type of ['pointerdown','keydown','wheel','visibilitychange','pagehide','hashchange'])
    window.addEventListener(type,stop,{capture:true,passive:true,signal:cancel.signal});
  return () => {
    if (cancel.signal.aborted) return;
    const timer=setTimeout(()=>{
      stop();
      if (!document.hidden && !location.hash && active===home && !busy) navigate('trevi');
    },350);
    cancel.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  };
}
async function init() {
  if (legacyFullView()) return;
  const url=new URL(location.href);
  const startTrevi=!url.hash && url.searchParams.get('start')==='trevi' ? prepareHomepageEntry() : null;
  if(url.searchParams.get('start')==='trevi'){
    url.searchParams.delete('start');history.replaceState(null,'',url);
  }
  presentScene(location.hash==='#trevi'?'trevi':home);
  $('retry').addEventListener('click',()=>location.reload());
  $('startTrevi').addEventListener('click',async event=>{
    await navigate('trevi');
    if (event.detail===0 && active==='trevi') $('treviBack').focus({preventScroll:true});
  });
  $('treviBack').addEventListener('click',async event=>{
    const from=active;
    await navigate(home);
    if (event.detail===0 && active===home) {
      const pin=pins.get(from);
      (pin && !pin.hidden ? pin : navButtons.get(from))?.focus({preventScroll:true});
    }
  });
  $('pinToggle').addEventListener('click',()=>{
    pinsVisible = !pinsVisible; controls(); updatePins();
  });
  $('lock').addEventListener('click',()=>{
    if (!ready || busy) return;
    renderer.setLocked(!renderer.getState().locked); onChange(renderer.getState());
  });
  const select=async mode=>{
    if (!ready || busy || !atlas.scene) return;
    const id=active;
    $('notice').textContent='';
    try { await renderer.setOverlay(id,mode); }
    catch(err){ if (id===active) fail(err); }
    if(id===active){overlayControl(renderer.getState());updateLocation();}
  };
  atlas=new AtlasPanel({select,poseChanged:updateLocation});
  setupMixer();
  try {
    const [module,response]=await Promise.all([import('./park-renderer.js?v=20'),fetch('./data/park.json?v=17')]);
    if (!response.ok) throw Error('Unable to load the landmark list ('+response.status+').');
    const manifest=await response.json();
    buildNavigation(manifest);
    presentScene(location.hash==='#trevi'?'trevi':home);
    renderer=new module.ParkRenderer($('scene'),{
      onStatus:status,onChange,onError:fail,
      onZoomFocus:id=>navigate(id),onZoomOverview:()=>navigate(home)
    });
    await renderer.init(manifest);
    ready=true; document.body.dataset.ready='true';
    $('load').hidden=true;
    controls(); onChange(renderer.getState());
    window.addEventListener('hashchange',openLocation);
    if (location.hash) await openLocation();
    else startTrevi?.();
  } catch(err) { fail(err); }
}
init();
