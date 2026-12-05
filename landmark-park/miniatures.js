import {buildMiniatureVertices} from './miniature-geometry.js?v=12';
import {program, fullVertex} from './park-gl.js';

const header = '#version 300 es\nprecision highp float;\n';
const projection = `
uniform vec3 eye, right, down, forward;
uniform vec2 viewport;
uniform float focal;
const float nearClip = 0.035, farClip = 250.0;
vec4 cameraClip(vec3 world) {
  vec3 delta = world-eye;
  float z = dot(delta,forward);
  vec2 xy = vec2(dot(delta,right),-dot(delta,down))*2.0*focal/viewport;
  float depth = ((farClip+nearClip)*z-2.0*nearClip*farClip)/(farClip-nearClip);
  return vec4(xy,depth,z);
}`;
const sunlight = `
const vec3 light = normalize(vec3(-0.68,-1.10,-0.74));
const vec3 lightX = normalize(cross(light,vec3(0.0,-1.0,0.0)));
const vec3 lightY = cross(-light,lightX);
vec3 sunlightClip(vec3 world) {
  vec3 relative = world-vec3(0.0,-1.2,0.0);
  return vec3(dot(relative,lightX)/17.6, dot(relative,lightY)/14.0, -dot(relative,light)/24.0);
}`;
const shadows = sunlight + `
uniform highp sampler2D shadowMap;
float shadowAt(vec3 world, float bias, float softness) {
  vec3 uvz = sunlightClip(world)*0.5+0.5;
  if(any(lessThan(uvz,vec3(0.0))) || any(greaterThan(uvz,vec3(1.0)))) return 0.0;
  vec2 stepUV = vec2(softness)/vec2(textureSize(shadowMap,0));
  float blocked = 0.0;
  for(int y=-1; y<=1; y++) {
    for(int x=-1; x<=1; x++) {
      vec2 uv = uvz.xy+vec2(x,y)*stepUV;
      blocked += step(texture(shadowMap,uv).r+bias,uvz.z);
    }
  }
  return blocked/9.0;
}`;
const meshVertex = header + projection + `
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 albedo;
out vec3 worldPosition, worldNormal, baseColor;
void main() {
  worldPosition=position; worldNormal=normal; baseColor=albedo;
  gl_Position=cameraClip(position);
}`;
const meshFragment = header + shadows + `
uniform vec3 eye;
in vec3 worldPosition, worldNormal, baseColor;
out vec4 color;
void main(){
  vec3 n=normalize(worldNormal);
  if(dot(n,eye-worldPosition)<0.0) n=-n;
  float direct=max(dot(n,light),0.0);
  float shade=shadowAt(worldPosition,0.00065+0.0013*(1.0-direct),1.15);
  float bounce=0.5-0.5*n.y;
  vec3 ambient=mix(vec3(.592,.603,.611),vec3(.780,.785,.790),bounce);
  vec3 illumination=ambient+vec3(.332,.324,.312)*direct*(1.0-.81*shade);
  color=vec4(clamp(baseColor*illumination,0.0,1.0),1.0);
}`;
const floorFragment = header + projection + shadows + `

out vec4 color;
void main(){
  vec2 pixel=(gl_FragCoord.xy-viewport*.5)*vec2(1.0,-1.0);
  vec3 ray=normalize(forward+(pixel.x*right+pixel.y*down)/focal);
  vec3 backdrop=vec3(1.0);
  gl_FragDepth=1.0;
  const float floorY=.035;
  if(ray.y>.0001 && eye.y<floorY){
    vec3 point=eye+ray*((floorY-eye.y)/ray.y);
    float dist=distance(eye,point);
    float nearField=exp(-max(dist-12.,0.)*.042)*smoothstep(.002,.12,ray.y);
    float shade=shadowAt(point,.00065,2.8);
    backdrop=mix(backdrop,vec3(.496,.488,.471),.44*shade*nearField);
    float z=dot(point-eye,forward);
    if(z>nearClip) gl_FragDepth=min(1.,farClip/(farClip-nearClip)*(1.-nearClip/z));
  }
  color=vec4(backdrop,1.);
}`;
const shadowVertex = header + sunlight + `
layout(location=0) in vec3 position;
void main(){gl_Position=vec4(sunlightClip(position),1.0);}`;
const shadowFragment = header + 'void main(){}';
const presentFragment = header + `
uniform highp sampler2D image;
out vec4 color;
void main(){color=texelFetch(image,ivec2(gl_FragCoord.xy),0);}`;

function cameraUniforms(gl,u,{camera,right,down,forward,width,height,focal}) {
  gl.uniform3fv(u.eye,camera.eye);
  gl.uniform3fv(u.right,right);gl.uniform3fv(u.down,down);gl.uniform3fv(u.forward,forward);
  gl.uniform2f(u.viewport,width,height);gl.uniform1f(u.focal,focal);
}
function texture2D(gl,internal,w,h){
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,internal,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}
function requireComplete(gl) {
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
    throw Error('Unable to initialize the miniature park renderer.');
}

export class Miniatures {
  constructor(gl,sites){
    this.gl=gl;
    this.bounds=new Map();
    this.surface=program(gl,meshVertex,meshFragment);
    this.ground=program(gl,fullVertex,floorFragment);
    this.present=program(gl,fullVertex,presentFragment);
    const geometry=buildMiniatureVertices(sites,this.bounds);
    this.vertexCount=geometry.length/9;
    this.vao=gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,geometry,gl.STATIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
    }
    this.empty=gl.createVertexArray();
    const colorSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA8,gl.SAMPLES);
    const depthSamples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
    this.samples=Math.max(0,...Array.from(colorSamples).filter(n=>n<=4 && depthSamples.includes(n)));
    this.bakeShadow();
  }

  bakeShadow(){
    const gl=this.gl, size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.shadow=texture2D(gl,gl.DEPTH_COMPONENT24,size,size);
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.shadow,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    requireComplete(gl);
    const {p}=program(gl,shadowVertex,shadowFragment);
    gl.viewport(0,0,size,size);gl.depthMask(true);gl.clearDepth(1.);
    gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(p);gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES,0,this.vertexCount);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.deleteFramebuffer(fbo);gl.deleteProgram(p);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  }

  sizeTarget(width,height){
    const gl=this.gl;
    if(this.target?.width===width && this.target.height===height)return;
    if(this.target){
      const t=this.target;
      gl.deleteRenderbuffer(t.color);gl.deleteRenderbuffer(t.depth);
      gl.deleteTexture(t.image);gl.deleteFramebuffer(t.fbo);gl.deleteFramebuffer(t.resolve);
    }
    const fbo=gl.createFramebuffer(),resolve=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,resolve);
    const image=texture2D(gl,gl.RGBA8,width,height);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0);
    requireComplete(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    const attach=(format,attachment)=>{
      const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER,this.samples,format,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,rb);
      return rb;
    };
    const color=attach(gl.RGBA8,gl.COLOR_ATTACHMENT0),depth=attach(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT);
    requireComplete(gl);
    this.target={width,height,fbo,resolve,image,color,depth};
  }

  draw(view){
    const gl=this.gl,{width,height}=view;
    this.sizeTarget(width,height);
    const target=this.target;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.viewport(0,0,width,height);
    gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.shadow);
    gl.useProgram(this.ground.p);cameraUniforms(gl,this.ground.u,view);
    gl.uniform1i(this.ground.u.shadowMap,0);
    gl.bindVertexArray(this.empty);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.depthFunc(gl.LESS);gl.useProgram(this.surface.p);
    cameraUniforms(gl,this.surface.u,view);gl.uniform1i(this.surface.u.shadowMap,0);
    gl.bindVertexArray(this.vao);gl.drawArrays(gl.TRIANGLES,0,this.vertexCount);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.fbo);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target.resolve);
    gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.present.p);gl.bindTexture(gl.TEXTURE_2D,target.image);
    gl.uniform1i(this.present.u.image,0);gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(null);
  }
}
