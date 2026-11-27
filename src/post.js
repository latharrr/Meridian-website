import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const QV = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const ATMO_F = /* glsl */`
#define PI 3.14159265
uniform sampler2D tScene; uniform sampler2D tDepth;
uniform mat4 uInvProj; uniform mat3 uCamRot; uniform vec3 uEarthC; uniform vec3 uSun; uniform float uLogFar;
uniform float uAtmoOn; uniform float uFrame; uniform float uDebug; uniform vec2 uSunUV; uniform float uFlare; uniform vec3 uSunTrans; uniform float uAspect; uniform float uSunI;
varying vec2 vUv;
const float RP=6371., RA=6471.;
const vec3 BR=vec3(5.802e-3,13.558e-3,33.1e-3);
const float BM=3.996e-3; const float BME=4.44e-3;
const vec3 BO=vec3(0.650e-3,1.881e-3,0.085e-3);
vec2 rsi(vec3 ro, vec3 rd, float r){ float b=dot(ro,rd); float c=dot(ro,ro)-r*r; float d=b*b-c; if(d<0.) return vec2(1e9,-1e9); d=sqrt(d); return vec2(-b-d,-b+d); }
vec3 dens(float h){ return vec3(exp(-h/8.), exp(-h/1.2), max(0.,1.-abs(h-25.)/15.)); }
void main(){
  vec3 col = texture2D(tScene,vUv).rgb;
  float d = texture2D(tDepth,vUv).r;
  vec2 ndc = vUv*2.-1.;
  vec4 vp = uInvProj*vec4(ndc,-1.,1.); vec3 vd = normalize(vp.xyz/vp.w);
  vec3 rd = normalize(uCamRot*vd);
  float dist = 1e12;
  if(d<0.9999999){ float w = exp2(d*uLogFar)-1.; dist = w/max(-vd.z,1e-5); }
  if(uAtmoOn>0.5){
    vec3 ro = -uEarthC;
    vec2 ta = rsi(ro,rd,RA);
    if(ta.y>0.){
      float t0=max(ta.x,0.);
      vec2 tp = rsi(ro,rd,RP-0.05);
      float t1 = ta.y; if(tp.x>0. && tp.x<tp.y) t1=min(t1,tp.x);
      t1 = min(t1, dist);
      if(t1>t0){
        const int N=14; float seg=(t1-t0)/float(N);
        float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))) + uFrame*0.6180339);
        vec3 sumR=vec3(0.), sumM=vec3(0.), od=vec3(0.);
        float mu=dot(rd,uSun);
        for(int i=0;i<N;i++){
          float t=t0+seg*(float(i)+jit);
          vec3 p=ro+rd*t; float h=length(p)-RP;
          vec3 dd=dens(h)*seg; od+=dd;
          vec2 tpl=rsi(p,uSun,RP);
          if(tpl.x>0. && tpl.x<tpl.y) continue;
          vec2 tl=rsi(p,uSun,RA);
          float sl=tl.y/4.; vec3 odl=vec3(0.);
          for(int j=0;j<4;j++){ vec3 q=p+uSun*sl*(float(j)+0.5); odl+=dens(length(q)-RP)*sl; }
          vec3 att=exp(-(BR*(od.x+odl.x) + BME*(od.y+odl.y) + BO*(od.z+odl.z)));
          sumR+=att*dd.x; sumM+=att*dd.y;
        }
        float pR=3./(16.*PI)*(1.+mu*mu);
        float g=0.8; float pM=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
        vec3 ins = (sumR*BR*pR + sumM*BM*pM)*uSunI;
        vec3 T = exp(-(BR*od.x + BME*od.y + BO*od.z));
        col = col*T + ins;
        if(uDebug>2.5) col = vec3(ins.b*10., float(N)*seg/1000., sumR.b/100.);
      }
    }
  }
  // lens flare from the sun, occlusion tested against depth
  if(uFlare>0.001){
    float vis=0.;
    for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ vec2 o=vec2(float(i),float(j))*0.0035; vis += step(0.9999999, texture2D(tDepth, uSunUV+o).r); }
    vis/=25.;
    if(vis>0.){
      vec2 asp=vec2(uAspect,1.);
      vec2 dir = vec2(0.5)-uSunUV;
      vec3 fl=vec3(0.);
      float ks[6] = float[](0.45,0.72,1.18,1.42,1.8,2.2);
      float rs[6] = float[](0.05,0.025,0.08,0.035,0.12,0.06);
      vec3 cs[6] = vec3[](vec3(0.3,0.45,1.),vec3(1.,0.6,0.3),vec3(0.35,1.,0.6),vec3(1.,0.4,0.7),vec3(0.4,0.6,1.),vec3(1.,0.8,0.4));
      for(int i=0;i<6;i++){ vec2 p=uSunUV+dir*ks[i]; float r=length((vUv-p)*asp); fl += cs[i]*smoothstep(rs[i],rs[i]*0.55,r)*0.05*(0.4+0.6*smoothstep(rs[i]*0.4,rs[i],r)); }
      vec2 dv=(vUv-uSunUV)*asp; float dr=length(dv);
      fl += vec3(0.6,0.75,1.0)*exp(-abs(dv.y)*520.)*exp(-abs(dv.x)*4.)*0.1;
      float ring = smoothstep(0.012,0.,abs(dr-0.32))*0.025;
      fl += vec3(0.7,0.8,1.)*ring;
      fl += vec3(1.,0.8,0.6)*0.012/(dr*dr*60.+0.02);
      col += fl*vis*uFlare*uSunTrans;
    }
  }
  if(uDebug>0.5 && uDebug<1.5) col = vec3(d);
  if(uDebug>1.5 && uDebug<2.5) col = vec3(uAtmoOn, fract(dist/10.), length(uEarthC)/7000.);
  gl_FragColor = vec4(col,1.);
}`;

const FINAL_F = /* glsl */`
uniform sampler2D tIn; uniform float uExposure; uniform float uTime; uniform float uFade; uniform vec2 uRes;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 aces(vec3 c){ const mat3 I=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
  const mat3 O=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
  c*=1./0.6; c=I*c; c=RRTAndODTFit(c); c=O*c; return clamp(c,0.,1.); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-0.055, step(0.0031308,c)); }
float h(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
void main(){
  vec2 c = vUv-0.5;
  float ca = dot(c,c)*0.004;
  vec3 col;
  col.r = texture2D(tIn, vUv - c*ca*2.).r;
  col.g = texture2D(tIn, vUv).g;
  col.b = texture2D(tIn, vUv + c*ca*2.).b;
  col = aces(col*uExposure);
  float vig = smoothstep(1.05, 0.28, length(c*vec2(uRes.x/uRes.y,1.))*0.9);
  col *= mix(0.72,1.,vig);
  col = srgb(col);
  col += (h(gl_FragCoord.xy+fract(uTime)*91.7)-0.5)*0.018;
  gl_FragColor = vec4(col*uFade,1.);
}`;

export class Pipeline {
  constructor(renderer){
    this.r = renderer;
    this.atmoU = { tScene:{value:null}, tDepth:{value:null}, uInvProj:{value:new THREE.Matrix4()}, uCamRot:{value:new THREE.Matrix3()}, uEarthC:{value:new THREE.Vector3()},
      uSun:{value:new THREE.Vector3(0,1,0)}, uLogFar:{value:1}, uAtmoOn:{value:1}, uFrame:{value:0}, uDebug:{value:0}, uSunUV:{value:new THREE.Vector2()}, uFlare:{value:0}, uSunTrans:{value:new THREE.Vector3(1,1,1)}, uAspect:{value:1}, uSunI:{value:22} };
    this.atmo = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader:QV, fragmentShader:ATMO_F, uniforms:this.atmoU, depthTest:false, depthWrite:false }));
    this.finalU = { tIn:{value:null}, uExposure:{value:1}, uTime:{value:0}, uFade:{value:0}, uRes:{value:new THREE.Vector2(1,1)} };
    this.final = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader:QV, fragmentShader:FINAL_F, uniforms:this.finalU, depthTest:false, depthWrite:false }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256,256), 0.55, 0.55, 1.0);
    this.setSize(2,2);
  }
  setSize(w,h){
    this.w=w; this.h=h;
    if(this.rtS) { this.rtS.dispose(); this.rtA.dispose(); }
    const dt = new THREE.DepthTexture(w,h); dt.type = THREE.FloatType;
    this.rtS = new THREE.WebGLRenderTarget(w,h,{ type:THREE.HalfFloatType, depthTexture:dt, samples: w*h>2.6e6 ? 2 : 4 });
    this.rtA = new THREE.WebGLRenderTarget(w,h,{ type:THREE.HalfFloatType });
    this.bloom.setSize(w,h);
    this.finalU.uRes.value.set(w,h);
    this.atmoU.uAspect.value = w/h;
  }
  render(scene, camera){
    const r=this.r;
    r.setRenderTarget(this.rtS); r.clear(); r.render(scene, camera);
    const U=this.atmoU;
    U.tScene.value=this.rtS.texture; U.tDepth.value=this.rtS.depthTexture;
    U.uInvProj.value.copy(camera.projectionMatrixInverse);
    U.uCamRot.value.setFromMatrix4(camera.matrixWorld);
    U.uLogFar.value = Math.log2(camera.far+1);
    r.setRenderTarget(this.rtA); this.atmo.render(r);
    this.bloom.render(r, null, this.rtA, 0, false);
    this.finalU.tIn.value=this.rtA.texture;
    r.setRenderTarget(null); this.final.render(r);
  }
}
