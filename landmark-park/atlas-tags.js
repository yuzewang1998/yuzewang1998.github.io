import {PartNote} from './note-card.js';

const svgNS='http://www.w3.org/2000/svg';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

function svg(name,cls) {
  const element=document.createElementNS(svgNS,name);
  if(cls)element.setAttribute('class',cls);
  return element;
}

function makeTag(container,lines,label,onSelect) {
  const button=document.createElement('button');
  button.type='button';
  button.className='atlas-tag';
  button.dataset.labelId=label.id;
  button.setAttribute('aria-label',label.code+' · '+label.en);
  button.setAttribute('aria-controls','trevi-part-note');
  button.setAttribute('aria-expanded','false');
  for(const [cls,text] of [['code',label.code],['name',label.en]]) {
    const span=document.createElement('span');
    span.className='atlas-tag-'+cls;
    span.textContent=text;
    button.append(span);
  }
  button.style.setProperty('--tag-ink',label.color);
  button.addEventListener('click',event=>onSelect(label.id,button,event.detail===0));
  container.append(button);

  const group=svg('g','atlas-leader');
  group.dataset.labelId=label.id;
  group.style.setProperty('--tag-ink',label.color);
  const wire=svg('polyline','atlas-wire'),underlay=svg('polyline','atlas-wire-under');
  const point=svg('circle','atlas-tip');
  point.setAttribute('r','3.1');
  group.append(underlay,wire,point);
  lines.append(group);
  return {button,group,wire,underlay,point};
}

// Order on each margin follows the projected anchors, even when the camera turns.
function placeRail(items,side,size) {
  if(!items.length)return [];
  const {w,h,tagW,tagH,pad,top,bottom,offset,gap}=size;
  const first=side===0;
  const tip=first ? Math.min(...items.map(a=>a.x)) : Math.max(...items.map(a=>a.x));
  const railX=size.edgeRails ? (first?pad:w-pad-tagW)
              : first ? clamp(tip-tagW-offset,pad,w*.50-tagW-gap/2)
                    : clamp(tip+offset,w*.50+gap/2,w-pad-tagW);
  const minY=top+tagH/2,maxY=h-bottom-tagH/2;
  items.sort((a,b)=>a.y-b.y || a.order-b.order);
  const rows=[];
  for(const a of items){
    const ideal=clamp(a.y,minY,maxY);
    rows.push(Math.max(ideal,rows.length?rows.at(-1)+tagH+gap:minY));
  }
  if(rows.at(-1)>maxY){
    rows[rows.length-1]=maxY;
    for(let i=rows.length-2;i>=0;i--)rows[i]=Math.min(rows[i],rows[i+1]-tagH-gap);
  }
  // Center a cluster around its own leaders instead of stacking only downwards.
  const bias=items.reduce((sum,a,i)=>sum+a.y-rows[i],0)/rows.length;
  const shift=clamp(bias,minY-rows[0],maxY-rows.at(-1));
  return items.map((a,i)=>{
    const cy=rows[i]+shift,edge=first?railX+tagW:railX;
    const dx=edge-a.x;
    const elbow=a.x+Math.sign(dx)*Math.min(Math.abs(dx)*.65,Math.abs(cy-a.y)+8);
    return {...a,side,left:railX,cy,edge,elbow};
  });
}

// The long segment runs horizontally toward the margin. Prefer assignments
// that keep it away from other endpoints at the same height.
function wireClearance(tag,point) {
  const nearEnd=clamp(point.x,Math.min(tag.elbow,tag.edge),Math.max(tag.elbow,tag.edge));
  const nearHorizontal=Math.hypot(point.x-nearEnd,point.y-tag.cy);
  const dx=tag.elbow-tag.x,dy=tag.cy-tag.y;
  const t=clamp(((point.x-tag.x)*dx+(point.y-tag.y)*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.min(nearHorizontal,Math.hypot(point.x-tag.x-t*dx,point.y-tag.y-t*dy));
}

function placement(items,size) {
  const {w,h,tagW,tagH,top,bottom,gap}=size;
  let best,lowest=Infinity;
  const capacity=Math.floor((h-top-bottom+gap)/(tagH+gap));
  for(let bits=0;bits<2**items.length;bits++){
    const sides=[[],[]];
    for(let i=0;i<items.length;i++)sides[(bits>>i)&1].push(items[i]);
    if(sides.some(side=>side.length>capacity))continue;
    const layout=[...placeRail(sides[0],0,size),...placeRail(sides[1],1,size)];
    let cost=size.edgeRails ? (sides[0].length-sides[1].length)**2*w*.018 : 0;
    for(const tag of layout) {
      const right=tag.left+tagW;
      const outward=tag.side?tag.edge-tag.x:tag.x-tag.edge;
      cost+=Math.hypot(outward,tag.y-tag.cy)+Math.abs(tag.y-tag.cy)*.65;
      if(outward<7)cost+=(7-outward)*3;
      // Stable when a point moves slightly around the centerline.
      if(tag.previousSide!==undefined && tag.previousSide!==tag.side)cost+=Math.min(35,w*.055);
      for(const p of items){
        if(p.x>=tag.left-5 && p.x<=right+5 && Math.abs(p.y-tag.cy)<tagH*.5+5)cost+=tagW*4;
        if(p.id!==tag.id && Math.abs(p.y-tag.cy)<tagH+gap)
          cost+=Math.max(0,9-wireClearance(tag,p))*10;
      }
    }
    if(cost<lowest){best=layout;lowest=cost;}
  }
  return best||[];
}

function drawLeader(entry,tip,elbow,edge,y) {
  const path=[[tip.x,tip.y],[elbow,y],[edge,y]]
    .map(pair=>pair.map(v=>v.toFixed(1)).join(',')).join(' ');
  entry.wire.setAttribute('points',path);entry.underlay.setAttribute('points',path);
  entry.point.setAttribute('cx',tip.x.toFixed(1));entry.point.setAttribute('cy',tip.y.toFixed(1));
}

export class AtlasTags {
  constructor(container,onSelect,onClose) {
    this.container=container;
    this.onSelect=onSelect;
    this.entries=new Map();
    this.sides=new Map();
    container.classList.add('atlas-tags');
    this.lines=svg('svg','atlas-lines');
    this.lines.setAttribute('aria-hidden','true');
    container.append(this.lines);
    this.note=new PartNote(container,onClose);
  }

  draw(labels,activeId,project) {
    const container=this.container;
    container.hidden=!activeId;
    const selected=labels.find(label=>label.id===activeId);
    if(!selected){
      this.note.hide();
      this.noteSide=null;
    }
    if(!activeId)return;
    const w=container.clientWidth,h=container.clientHeight;
    const small=w<=520;
    const tagW=small?91:128,tagH=small?32:34,gap=small?5:10;
    const size={w,h,tagW,tagH,gap,edgeRails:activeId==='all',pad:small?5:clamp(w*.056,18,84),top:60,bottom:small?23:36,offset:small?14:Math.min(86,w*.09)};
    container.classList.toggle('atlas-small',small);
    if(this.tagWidth!==tagW){
      container.style.setProperty('--plate-width',tagW+'px');
      container.style.setProperty('--plate-height',tagH+'px');
      this.tagWidth=tagW;
    }
    const active=[];
    for(const [order,label] of labels.entries()) {
      if(activeId!=='all' && label.id!==activeId)continue;
      const projected=label.anchors.map(anchor=>project(anchor));
      const point=projected.find(p=>p?.visible && p.x>4 && p.x<w-4 && p.y>4 && p.y<h-4);
      if(point)active.push({id:label.id,order,x:point.x,y:point.y,previousSide:this.sides.get(label.id)});
      if(!this.entries.has(label.id))this.entries.set(label.id,makeTag(container,this.lines,label,this.onSelect));
    }
    const docked=w<=560;
    if(selected){
      if(this.note.selected!==selected.id){
        this.noteSide=this.sides.get(selected.id)??null;
        this.noteHeightFraction=.38;
      }
      this.note.show(selected,docked,active.length>0);
    }
    const expanded=selected && !docked;
    const layout=!expanded && w>=2*tagW+2*size.pad ? placement(active,size) : [];
    const visible=new Set();
    for(const tag of layout) {
      visible.add(tag.id);
      this.sides.set(tag.id,tag.side);
      const entry=this.entries.get(tag.id);
      const {button}=entry;
      button.style.transform='translate('+Math.round(tag.left)+'px,'+Math.round(tag.cy-tagH/2)+'px)';
      drawLeader(entry,tag,tag.elbow,tag.edge,tag.cy);
    }
    if(expanded){
      visible.add(selected.id);
      this.positionNote(w,h,active[0],this.entries.get(selected.id));
    }
    for(const [id,entry] of this.entries) {
      const show=visible.has(id);
      const current=activeId===id;
      entry.button.classList.toggle('note-heading-tag',!!expanded && current);
      entry.button.setAttribute('aria-pressed',String(current));
      entry.button.setAttribute('aria-expanded',String(current));
      entry.button.hidden=!show;
      entry.group.style.display=show && (!expanded || active.length)?'':'none';
    }
  }

  positionNote(w,h,tip,entry) {
    const card=this.note.element;
    const pad=clamp(Math.round(w*.035),14,40);
    const cardW=clamp(Math.round(w*.32),230,304);
    card.style.setProperty('--note-width',cardW+'px');
    const height=card.offsetHeight;
    if(tip) {
      const space=[tip.x-(pad+cardW),w-pad-cardW-tip.x];
      if(this.noteSide===null)this.noteSide=tip.x<w/2?0:1;
      // Keep the card on the same rail until it would cover its own anchor.
      if(space[this.noteSide]<10 && space[1-this.noteSide]>24)this.noteSide=1-this.noteSide;
      this.noteHeightFraction=tip.y/h;
    }
    const right=this.noteSide!==0;
    const left=right?w-pad-cardW:pad;
    const minTop=right?pad:Math.max(60,pad);
    const top=clamp(Math.round(this.noteHeightFraction*h)-30,minTop,Math.max(minTop,h-height-pad));
    card.style.transform='translate('+left+'px,'+top+'px)';
    const button=entry.button;
    button.style.setProperty('--note-title-width',(cardW-58)+'px');
    button.style.transform='translate('+(left+9)+'px,'+(top+9)+'px)';
    if(tip){
      const edge=right?left:left+cardW,cy=top+30;
      const dx=edge-tip.x;
      const elbow=tip.x+Math.sign(dx)*Math.min(Math.abs(dx)*.65,Math.abs(cy-tip.y)+9);
      drawLeader(entry,tip,elbow,edge,cy);
    }
  }
}
