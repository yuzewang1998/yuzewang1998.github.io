import {buildTrevi} from './trevi-model.js?v=12';
import {buildGate} from './gate-model.js';
import {buildBuckingham,buildNotreDame,buildPantheon} from './classic-models.js';
import {buildNara,buildSacreCoeur,buildTajMahal} from './dome-models.js';
import {buildGarden} from './avenue-garden.js';
const models = {trevi:buildTrevi,brandenburg:buildGate,buckingham:buildBuckingham,
  'notre-dame':buildNotreDame,pantheon:buildPantheon,'sacre-coeur':buildSacreCoeur,
  'taj-mahal':buildTajMahal,nara:buildNara};

const TAU = 2 * Math.PI;
const diff = (a,b) => a.map((x,i)=>x-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = v => v.map(x=>x/(Math.hypot(...v)||1));
const palette = new Map();
function rgb(hex) {
  if (!palette.has(hex)) palette.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
  return palette.get(hex);
}

// Mesh authors work in a right-handed local frame: upright y and front-facing +z.
// Use the same world placement and right/down/forward convention as the real sites.
class ModelBuilder {
  constructor(vertices, center, yaw, scale) {
    this.vertices=vertices; this.center=center; this.scale=scale;
    this.cos=Math.cos(yaw); this.sin=Math.sin(yaw);
  }
  point([x,y,z]) {
    const {cos,sin,scale,center}=this;
    return [center[0]+scale*(cos*x+sin*z),center[1]-scale*y,center[2]+scale*(sin*x-cos*z)];
  }
  triangle(a,b,c,color) {
    const p=this.point(a),q=this.point(b),r=this.point(c);
    const n=cross(diff(q,p),diff(r,p));
    if (Math.hypot(...n)<1e-10) return;
    const normal=unit(n), tint=rgb(color);
    for (const v of [p,q,r]) this.vertices.push(...v,...normal,...tint);
  }
  quad(a,b,c,d,color) {
    this.triangle(a,b,c,color); this.triangle(a,c,d,color);
  }
  box([x,y,z],[w,h,d],color) {
    const corners=[];
    for (const dz of [-1,1]) for (const dy of [-1,1]) for (const dx of [-1,1]) {
      corners.push([x+dx*w/2,y+dy*h/2,z+dz*d/2]);
    }
    for (const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]]) {
      this.quad(corners[a],corners[b],corners[c],corners[d],color);
    }
  }
  ellipsoid([x,y,z],[rx,ry,rz],color,segments=10,rings=6) {
    const point=(i,j)=>{
      const lat=Math.PI*(j/rings-.5),lon=TAU*i/segments;
      return [x+rx*Math.cos(lat)*Math.cos(lon),y+ry*Math.sin(lat),z+rz*Math.cos(lat)*Math.sin(lon)];
    };
    for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
      this.quad(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),color);
    }
  }
  tube(bottom,top,rb,rt,color,segments) {
    const direction=unit(diff(top,bottom));
    const u=unit(cross(direction,Math.abs(direction[2])<.9?[0,0,1]:[1,0,0]));
    const v=cross(direction,u);
    const circle=(center,r,i)=>center.map((n,j)=>n+r*(u[j]*Math.cos(TAU*i/segments)+v[j]*Math.sin(TAU*i/segments)));
    for(let i=0;i<segments;i++){
      const b0=circle(bottom,rb,i),b1=circle(bottom,rb,i+1),t0=circle(top,rt,i),t1=circle(top,rt,i+1);
      this.quad(b0,b1,t1,t0,color);
      this.triangle(bottom,b1,b0,color);this.triangle(top,t0,t1,color);
    }
  }
  cylinder([x,y,z],height,bottomRadius,topRadius,color,segments=12) {
    this.tube([x,y-height/2,z],[x,y+height/2,z],bottomRadius,topRadius,color,segments);
  }
  beam(a,b,r,color,segments=8) {
    this.tube(a,b,r,r,color,segments);
  }
}

export function buildMiniatureVertices(sites,bounds=new Map()) {
  const vertices=[];
  for (const site of sites) {
    if (!models[site.id]) throw Error('Missing miniature model for '+site.id);
    const start=vertices.length;
    const mesh=new ModelBuilder(vertices,site.exhibit,site.exhibitYaw||0,site.exhibitScale||1);
    models[site.id](mesh);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=start;i<vertices.length;i+=9) for(let axis=0;axis<3;axis++){
      min[axis]=Math.min(min[axis],vertices[i+axis]);max[axis]=Math.max(max[axis],vertices[i+axis]);
    }
    bounds.set(site.id,{min,max});
  }
  if(sites.length>1)buildGarden(new ModelBuilder(vertices,[0,0,0],0,1));
  return new Float32Array(vertices);
}
