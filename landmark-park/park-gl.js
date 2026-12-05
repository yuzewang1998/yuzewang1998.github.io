const header = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
const fullVertex = header + `
void main() {
  vec2 xy = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(xy * 2.0 - 1.0,0.,1.);
}`;
const address = 'uniform int packedWidth; ivec2 addr(int i){return ivec2(i % packedWidth, i / packedWidth);}';
function batchPrograms(gl) {
  const slots=['A','B','C','D'];
  const lines=emit=>slots.map(emit).join('\n');
  const outputs=lines((s,i)=>`layout(location=${i}) out vec4 out${s};`);
  const colorFragment = header + address + outputs + `
uniform sampler2D geom;
uniform sampler2D labelMask;
uniform bool highlightLabel;
${lines(s=>`uniform sampler2D sh${s}; uniform float scale${s}[16];`)}
uniform vec3 eye;
uniform int count;
uniform mat3 worldToSH;
vec3 evaluateSH(sampler2D coeffs, float scales[16], int offset, float basis[16]) {
  vec3 result=vec3(0.5);
  for(int j=0;j<4;j++) {
    int p=offset+j*3;
    vec4 a=(texelFetch(coeffs,addr(p),0)*255.0-128.0)/127.0;
    vec4 b=(texelFetch(coeffs,addr(p+1),0)*255.0-128.0)/127.0;
    vec4 c=(texelFetch(coeffs,addr(p+2),0)*255.0-128.0)/127.0;
    int k=j*4;
    result += a.xyz * (basis[k]*scales[k]);
    result += vec3(a.w,b.xy) * (basis[k+1]*scales[k+1]);
    result += vec3(b.zw,c.x) * (basis[k+2]*scales[k+2]);
    result += c.yzw * (basis[k+3]*scales[k+3]);
  }
  return max(result,vec3(0));
}
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  int i=xy.y*packedWidth+xy.x;
  if(i>=count){${lines(s=>`out${s}=vec4(0);`)}return;}
  vec3 dir=worldToSH*normalize(texelFetch(geom,addr(3*i),0).xyz-eye);
  float x=dir.x,y=dir.y,z=dir.z,xx=x*x,yy=y*y,zz=z*z;
  float basis[16]=float[16](0.2820947918,-0.4886025119*y,0.4886025119*z,-0.4886025119*x,
    1.0925484306*x*y,-1.0925484306*y*z,0.3153915653*(2.*zz-xx-yy),-1.0925484306*x*z,
    0.5462742153*(xx-yy),-0.5900435899*y*(3.*xx-yy),2.8906114426*x*y*z,
    -0.4570457995*y*(4.*zz-xx-yy),0.3731763326*z*(2.*zz-3.*xx-3.*yy),
    -0.4570457995*x*(4.*zz-xx-yy),1.4453057213*z*(xx-yy),-0.5900435899*x*(xx-3.*yy));
  vec4 label=highlightLabel ? texelFetch(labelMask,xy,0) : vec4(0.);
  ${lines(s=>`vec3 rgb${s}=evaluateSH(sh${s},scale${s},12*i,basis);
    if(label.a>0.){
      float luma=clamp(dot(rgb${s},vec3(.2126,.7152,.0722)),0.,1.);
      vec3 teal=vec3(.025,.34,.35)+vec3(.16,.68,.61)*luma;
      vec3 tint=all(equal(label.rgb,vec3(0.))) ? teal : label.rgb*(.36+.78*luma);
      rgb${s}=mix(rgb${s},tint,.92*label.a);
    }
    out${s}=vec4(rgb${s},1);`)}
}`;
  const splatVertex = header + address + `
layout(location=0) in uint splatIndex;
uniform sampler2D geom;
${lines(s=>`uniform sampler2D colors${s}; flat out vec3 color${s};`)}
uniform vec2 viewport, focal;
// Distance backed up, fade strength, and depth of the landmark along the current gaze.
uniform vec3 retreat;
uniform vec3 right, down, forward, eye;
flat out vec4 conicOpacity;
out vec2 delta;
void main(){
  int i=int(splatIndex);
  vec4 position=texelFetch(geom,addr(i*3),0);
  vec3 offset=position.xyz-eye;
  float z=dot(offset,forward);
  gl_Position=vec4(2,2,2,1);
  if(retreat.x>0.04)position.w*=smoothstep(.80*retreat.x,1.02*retreat.x,z);
  if(z<=0.04 || position.w<1./255.)return;
  vec2 projected=vec2(dot(offset,right),dot(offset,down))/z;
  vec2 center=projected*focal;
  vec2 clamped=clamp(projected,-0.65*viewport/focal,0.65*viewport/focal);
  vec3 jacX=(right-clamped.x*forward)*(focal.x/z);
  vec3 jacY=(down-clamped.y*forward)*(focal.y/z);
  vec4 c=texelFetch(geom,addr(i*3+1),0);
  vec4 shape=texelFetch(geom,addr(i*3+2),0);
  vec2 d=shape.xy;
  mat3 cov=mat3(c.x,c.y,c.z,c.y,c.w,d.x,c.z,d.x,d.y);
  vec3 cjX=cov*jacX, cjY=cov*jacY;
  float xx=dot(jacX,cjX)+0.3,yy=dot(jacY,cjY)+0.3,xy=dot(jacX,cjY);
  float det=xx*yy-xy*xy;
  if(det<=0.)return;
  // Attenuate only poorly supported foreground splats large enough to obscure the view.
  // shape.z is the offline SfM risk. Annotated rows have zero risk.
  if(retreat.y>0. && retreat.z>0. && shape.z>.35){
    float trace=xx+yy;
    float span=sqrt(trace)/min(viewport.x,viewport.y);
    float thinness=trace*inversesqrt(det);
    float depth=z/retreat.z;
    float sheet=smoothstep(.055,.17,span)*(1.-smoothstep(.52,.90,depth));
    float streak=smoothstep(3.,7.,thinness)*smoothstep(.012,.06,span)*(1.-smoothstep(.76,.99,depth));
    float extinction=max(4.*sheet,5.5*streak)*retreat.y*smoothstep(.35,.95,shape.z);
    position.w*=exp(-extinction);
    if(position.w<1./255.)return;
  }
  vec2 extent=ceil(sqrt(max(vec2(0), 2.*log(255.*position.w)*vec2(xx,yy))));
  if(any(greaterThan(abs(center)-extent,viewport*0.5)))return;
  vec2 corner=vec2((gl_VertexID&1)==0?-1.:1., (gl_VertexID&2)==0?-1.:1.);
  delta=extent*corner;
  gl_Position=vec4(2.*(center+delta)*vec2(1,-1)/viewport,0,1);
  conicOpacity=vec4(yy/det,-xy/det,xx/det,position.w);
  ivec2 uv=addr(i);
  ${lines(s=>`color${s}=texelFetch(colors${s},uv,0).rgb;`)}
}`;
  const splatFragment = header + outputs + `
${lines(s=>`flat in vec3 color${s};`)}
flat in vec4 conicOpacity;
in vec2 delta;
void main(){
  float power=-0.5*(conicOpacity.x*delta.x*delta.x+conicOpacity.z*delta.y*delta.y)-conicOpacity.y*delta.x*delta.y;
  float a=min(0.99,conicOpacity.w*exp(power));
  if(a<1./255.)discard;
  ${lines(s=>`out${s}=vec4(color${s}*a,a);`)}
}`;
  return {
    color:program(gl,fullVertex,colorFragment),
    splat:program(gl,splatVertex,splatFragment),
    shNames:['geom',...slots.map(s=>'sh'+s),'labelMask'],
    colorNames:['geom',...slots.map(s=>'colors'+s)],
    scaleNames:slots.map(s=>'scale'+s)
  };
}
// The four cached photos share geometry and transmittance. Their weighted mix
// preserves the alpha channel for the reconstructed scene and its backdrop.
const compositeFragment = header + `
uniform sampler2D imageA, imageB, imageC, imageD;
uniform vec4 weights;
uniform vec3 eye, right, down, forward;
uniform vec3 siteCenter;
uniform vec2 viewport;
uniform float focal;
out vec4 color;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 scene=texelFetch(imageA,p,0)*weights.x+texelFetch(imageB,p,0)*weights.y+
             texelFetch(imageC,p,0)*weights.z+texelFetch(imageD,p,0)*weights.w;
  vec2 pixel=(gl_FragCoord.xy-viewport*.5)*vec2(1.,-1.);
  vec3 ray=normalize(forward+(pixel.x*right+pixel.y*down)/focal);
  vec3 sky=mix(vec3(.85,.873,.85),vec3(.939,.932,.880),smoothstep(-.48,.1,ray.y));
  vec3 backdrop=sky;
  float t=abs(ray.y)>.0001 ? -eye.y/ray.y : -1.;
  if(t>0. && eye.y<0.){
    vec2 ground=(eye+t*ray).xz;
    vec2 grid=abs(fract(ground*.5+.5)-.5)/max(fwidth(ground*.5),vec2(.0001));
    float line=1.-min(1.,min(grid.x,grid.y));
    vec2 offset=(ground-siteCenter.xz)/vec2(2.4,1.4);
    float contact=exp(-dot(offset,offset));
    float nearGround=exp(-max(t-8.,0.)*.052)*smoothstep(.0,.09,ray.y);
    backdrop=mix(sky,vec3(.925,.914,.861)-.034*line-.075*min(contact,1.),nearGround);
  }
  color=vec4(scene.rgb+(1.-scene.a)*backdrop,1.);
}`;
function program(gl,vSource,fSource) {
  const p=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vSource],[gl.FRAGMENT_SHADER,fSource]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name;
    u[name.replace(/\[0\]$/,'')]=gl.getUniformLocation(p,name);
  }
  return {p,u};
}
function texture(gl,w,h,internal,type,data,format=gl.RGBA) {
  const t=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,format,type,data);
  return t;
}
// One SH set stores twelve RGBA texels per Gaussian. Choose a width that
// fits the largest set on this device, shared by data and color shaders.
function packingWidth(count,maxSize) {
  const texels=count*12;
  if(!Number.isSafeInteger(count) || count<=0 || texels>maxSize*maxSize)
    throw Error('The lighting data exceeds this GPU’s texture limit.');
  let width=Math.min(2048,maxSize);
  while(width*maxSize<texels)width=Math.min(width*2,maxSize);
  return width;
}
function packedTexture(gl,width,arr,internal,type) {
  const channels=internal===gl.R8 ? 1 : 4,format=channels===1 ? gl.RED : gl.RGBA;
  const texels=arr.length/channels, rows=Math.floor(texels/width), tail=texels%width;
  const t=texture(gl,width,rows+Number(tail>0),internal,type,null,format);
  // Upload row ranges from the same view, without a padded copy of each array.
  if(rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,rows,format,type,arr,0);
  if(tail)gl.texSubImage2D(gl.TEXTURE_2D,0,0,rows,tail,1,format,type,arr,rows*width*channels);
  if(gl.getError()!==gl.NO_ERROR){gl.deleteTexture(t);throw Error('This GPU could not load the landmark textures.');}
  return t;
}
function targets(gl,w,h,float,count) {
  const fbo=gl.createFramebuffer(), buffers=[], textures=[];
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  for(let i=0;i<count;i++){
    const t=texture(gl,w,h,float?gl.RGBA16F:gl.RGBA8,float?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    buffers.push(gl.COLOR_ATTACHMENT0+i);textures.push(t);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,buffers[i],gl.TEXTURE_2D,t,0);
  }
  gl.drawBuffers(buffers);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    dropTargets(gl,{fbo,textures});
    throw Error('This GPU does not support the required framebuffers.');
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {fbo,textures,width:w,height:h};
}
function dropTargets(gl,target) {
  if(!target)return;
  gl.deleteFramebuffer(target.fbo);
  for(const t of target.textures)gl.deleteTexture(t);
}
function bindTextures(gl,uniforms,names,textures){
  names.forEach((name,i)=>{
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
    gl.uniform1i(uniforms[name],i);
  });
}

export {packingWidth,fullVertex,batchPrograms,compositeFragment,program,texture,packedTexture,targets,dropTargets,bindTextures};
