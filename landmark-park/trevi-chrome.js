const root=document.documentElement;
const track=document.getElementById('destinations');
const previous=document.getElementById('galleryPrev');
const next=document.getElementById('galleryNext');
const gesture=document.getElementById('gesture');
const heading=document.querySelector('.brand h1');
let enabled=null;
let previousNeighbor=null;

function updatePaging(){
  if(!enabled)return;
  previous.disabled=track.scrollLeft<=2;
  next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
}

function arrangeGallery(){
  if(!enabled)return;
  const featured=track.querySelector('[data-scene="trevi"]');
  if(!featured || featured===track.firstElementChild)return;
  previousNeighbor=featured.nextElementSibling;
  track.prepend(featured);
  track.scrollLeft=0;
  updatePaging();
}

// Navigation buttons arrive after the park manifest on a direct scene link.
new MutationObserver(arrangeGallery).observe(track,{childList:true});
new ResizeObserver(updatePaging).observe(track);
track.addEventListener('scroll',updatePaging,{passive:true});

function pageBy(direction){
  const first=track.children[0],second=track.children[1];
  if(!first || !second)return;
  const pitch=second.offsetLeft-first.offsetLeft;
  const visible=Math.max(1,Math.floor((track.clientWidth+4)/pitch));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.scrollBy({left:direction*visible*pitch,behavior:reduced?'instant':'smooth'});
}
previous.addEventListener('click',()=>pageBy(-1));
next.addEventListener('click',()=>pageBy(1));

export function setTreviChrome(isTrevi){
  if(isTrevi===enabled)return;
  enabled=isTrevi;
  root.classList.toggle('trevi-studio',enabled);
  heading.textContent=enabled?'Trevi Fountain':'Landmark Park';
  const touch=matchMedia('(pointer:coarse)').matches;
  const gestures=touch?'Drag to orbit · Pinch to zoom':'Drag to orbit · Shift-drag to pan · Scroll to zoom';
  gesture.textContent=enabled?(touch?'Tap':'Click')+' a label to read more · '+gestures:gestures;
  if(enabled){
    arrangeGallery();
    requestAnimationFrame(updatePaging);
  }else{
    const featured=track.querySelector('[data-scene="trevi"]');
    if(featured && featured===track.firstElementChild){
      track.insertBefore(featured,previousNeighbor);
      previousNeighbor=null;
    }
    track.scrollLeft=0;
  }
}
