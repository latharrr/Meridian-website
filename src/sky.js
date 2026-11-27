import * as THREE from 'three';
import { NOISE } from './glsl.js';

const STAR_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aMag; attribute vec3 aCol;
uniform float uDpr; uniform float uI;
varying vec3 vC;
void main(){
  vC = aCol*aMag*uI;
  vec4 mv = modelViewMatrix*vec4(position,1.);
  gl_Position = projectionMatrix*mv;
  gl_PointSize = (1.3 + 2.6*sqrt(aMag))*uDpr;
  #include <logdepthbuf_vertex>
}`;
const STAR_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
varying vec3 vC;
void main(){
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord*2.-1.; float r = dot(c,c);
  float a = exp(-r*4.5);
  gl_FragColor = vec4(vC*a, 1.);
}`;
const MW_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vD;
void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
const MW_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uGN; uniform vec3 uGC; uniform float uI; uniform sampler2D tMap; uniform float uTex;
varying vec3 vD;
${NOISE}
void main(){
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vD);
  float b = asin(clamp(dot(d,uGN),-1.,1.));
  float toC = acos(clamp(dot(normalize(d-uGN*dot(d,uGN)), uGC),-1.,1.));
  float warp = sfbm(d*3.,4)*0.06;
  float bb = b + warp;
  float band = exp(-pow(bb/0.2,2.))*0.5 + exp(-pow(bb/0.075,2.));
  float bulge = exp(-pow(toC/0.55,2.))*exp(-pow(bb/0.22,2.))*1.6;
  float cl = sfbm(d*9.,6)*0.5+0.5;
  float dust = smoothstep(0.42,0.75, sfbm(d*5.5+vec3(2.,1.,0.),6)*0.5+0.5 + 0.2*cl) * exp(-pow((bb-0.01)/0.05,2.));
  float I = (band*(0.55+0.7*cl) + bulge*(0.6+0.5*cl))*(1.-0.85*dust);
  vec3 col = mix(vec3(0.62,0.7,0.95), vec3(1.0,0.82,0.62), clamp(bulge*0.8,0.,1.));
  float neb = smoothstep(0.62,0.9, sfbm(d*14.+1.3,5)*0.5+0.5)*exp(-pow(bb/0.12,2.));
  col = col*I + vec3(0.9,0.25,0.3)*neb*0.35;
  if(uTex>0.5){ vec3 gU = cross(uGN,uGC); float l = atan(dot(d,gU), dot(d,uGC)); vec3 t = texEq(tMap, vec2(0.5 - l/6.2831853, b/3.14159265+0.5)).rgb; col = t*28.; }
  gl_FragColor = vec4(col*uI, 1.);
}`;

export function createSky(gN, gC){
  const group = new THREE.Group();
  const N = 34000; const pos=new Float32Array(N*3), mag=new Float32Array(N), col=new Float32Array(N*3);
  let s=777; const R=()=>((s=(s*16807)%2147483647)/2147483647);
  const gU = new THREE.Vector3().crossVectors(gN, gC);
  const pal = [[0.62,0.72,1.0],[0.82,0.87,1.0],[1,1,1],[1,0.94,0.82],[1,0.82,0.62],[1,0.68,0.48]];
  const v = new THREE.Vector3(); const D=4e9;
  for(let i=0;i<N;i++){
    let plane=false;
    if(R()<0.5){ // galactic disc
      const l = (R()<0.05 ? (R()-0.5)*1.8 : R()*Math.PI*2); plane=true;
      let g=0; for(let k=0;k<4;k++) g+=R(); const b=(g-2)*0.2;
      v.copy(gC).multiplyScalar(Math.cos(l)*Math.cos(b)).addScaledVector(gU, Math.sin(l)*Math.cos(b)).addScaledVector(gN, Math.sin(b));
    } else { const z=R()*2-1, t=R()*Math.PI*2, r=Math.sqrt(1-z*z); v.set(r*Math.cos(t), z, r*Math.sin(t)); }
    pos[i*3]=v.x*D; pos[i*3+1]=v.y*D; pos[i*3+2]=v.z*D;
    mag[i] = (0.03 + 3.2*Math.pow(R(),14) + 0.25*Math.pow(R(),4))*(plane?0.55:1);
    const c = pal[Math.min(5, Math.floor(Math.pow(R(),1.3)*6))];
    col[i*3]=c[0]; col[i*3+1]=c[1]; col[i*3+2]=c[2];
  }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('aMag',new THREE.BufferAttribute(mag,1)); g.setAttribute('aCol',new THREE.BufferAttribute(col,3));
  const su = { uDpr:{value:1}, uI:{value:1.3} };
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader:STAR_V, fragmentShader:STAR_F, uniforms:su, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  stars.frustumCulled=false; stars.renderOrder=-10;
  const mu = { uGN:{value:gN.clone()}, uGC:{value:gC.clone()}, uI:{value:0.035}, tMap:{value:null}, uTex:{value:0} };
  const mw = new THREE.Mesh(new THREE.SphereGeometry(5e9, 64, 32), new THREE.ShaderMaterial({ vertexShader:MW_V, fragmentShader:MW_F, uniforms:mu, side:THREE.BackSide, depthWrite:false }));
  mw.frustumCulled=false; mw.renderOrder=-11;
  group.add(mw, stars);
  return { group, su, mu };
}

// Sun: limb-darkened disc + camera-facing glow
const SUN_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vW;
void main(){ vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
  #include <logdepthbuf_vertex>
}`;
const SUN_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform float uTime; uniform vec3 uC;
varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  #include <logdepthbuf_fragment>
  vec3 V = normalize(-vW);
  float mu = max(dot(normalize(vN), normalize(V - vec3(0.))) , 0.);
  float gran = vnoise3(vN*180.+uTime*0.05)*0.5+0.5;
  float limb = 1. - 0.62*(1.-mu) - 0.2*(1.-mu*mu);
  gl_FragColor = vec4(uC*limb*(0.92+0.12*gran), 1.);
}`;
const GLOW_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform float uI; varying vec2 vUv;
void main(){
  #include <logdepthbuf_fragment>
  vec2 c = vUv*2.-1.; float r = length(c);
  float a = atan(c.y,c.x);
  float g = exp(-r*7.)*0.9 + 0.035/(r*14.+0.35) + exp(-r*2.2)*0.04;
  float rays = (0.6+0.4*pow(abs(sin(a*7.+1.3)),18.))*exp(-r*3.5)*0.1;
  g = (g+rays)*smoothstep(1.,0.6,r);
  gl_FragColor = vec4(vec3(1.0,0.83,0.62)*g*uI, 1.);
}`;
const GLOW_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
export function createSun(){
  const su = { uTime:{value:0}, uC:{value:new THREE.Color(1.0,0.86,0.66).multiplyScalar(60)} };
  const disc = new THREE.Mesh(new THREE.SphereGeometry(695700, 64, 32), new THREE.ShaderMaterial({ vertexShader:SUN_V, fragmentShader:SUN_F, uniforms:su, depthWrite:false }));
  disc.renderOrder=-5; disc.frustumCulled=false;
  const gu = { uI:{value:3} };
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({ vertexShader:GLOW_V, fragmentShader:GLOW_F, uniforms:gu, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  glow.renderOrder=-4; glow.frustumCulled=false;
  return { disc, glow, su, gu };
}

// Planets drawn as points of light when too far to resolve
const DOT_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aCol; attribute float aR; attribute float aB;
uniform float uScale; uniform float uDpr;
varying vec3 vC; varying float vA;
void main(){
  vec4 mv = modelViewMatrix*vec4(position,1.);
  float d = max(-mv.z, 1.);
  float pr = aR/d*uScale;
  vA = 1. - smoothstep(1.2, 3.5, pr);
  vC = aCol*aB;
  gl_Position = projectionMatrix*mv;
  gl_PointSize = (2.2 + aB*1.2)*uDpr;
  #include <logdepthbuf_vertex>
}`;
const DOT_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
varying vec3 vC; varying float vA;
void main(){
  #include <logdepthbuf_fragment>
  vec2 c=gl_PointCoord*2.-1.; float a=exp(-dot(c,c)*3.5)*vA; if(a<0.01) discard;
  gl_FragColor=vec4(vC*a,1.);
}`;
export function createDots(list){ // list: [{color:[r,g,b], R, b}]
  const n=list.length; const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n*3),3));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(list.flatMap(d=>d.color)),3));
  g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(list.map(d=>d.R)),1));
  g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(list.map(d=>d.b)),1));
  const u={ uScale:{value:800}, uDpr:{value:1} };
  const p=new THREE.Points(g,new THREE.ShaderMaterial({ vertexShader:DOT_V, fragmentShader:DOT_F, uniforms:u, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  p.frustumCulled=false; p.renderOrder=-3;
  return { points:p, u };
}

// Speed streaks around the camera during cruise
const STREAK_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOff; attribute float aEnd;
uniform vec3 uShift; uniform vec3 uDir; uniform float uLen; uniform float uBox; uniform float uA;
varying float vA;
void main(){
  vec3 p = mod(aOff - uShift, uBox) - uBox*0.5;
  float fade = 1. - smoothstep(uBox*0.25, uBox*0.5, length(p));
  p -= uDir*uLen*aEnd;
  vA = uA*fade*(1.-aEnd);
  vec4 mv = modelViewMatrix*vec4(p,1.);
  gl_Position = projectionMatrix*mv;
  #include <logdepthbuf_vertex>
}`;
const STREAK_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
varying float vA;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vec3(0.75,0.85,1.0)*vA, 1.);
}`;
export function createStreaks(){
  const N=900; const off=new Float32Array(N*2*3), end=new Float32Array(N*2);
  let s=99; const R=()=>((s=(s*16807)%2147483647)/2147483647);
  for(let i=0;i<N;i++){ const x=R(), y=R(), z=R(); for(let k=0;k<2;k++){ off[(i*2+k)*3]=x*0.6; off[(i*2+k)*3+1]=y*0.6; off[(i*2+k)*3+2]=z*0.6; end[i*2+k]=k; } }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N*6),3));
  g.setAttribute('aOff', new THREE.BufferAttribute(off,3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end,1));
  const u={ uShift:{value:new THREE.Vector3()}, uDir:{value:new THREE.Vector3(0,0,1)}, uLen:{value:0}, uBox:{value:0.6}, uA:{value:0} };
  const l=new THREE.LineSegments(g,new THREE.ShaderMaterial({ vertexShader:STREAK_V, fragmentShader:STREAK_F, uniforms:u, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
  l.frustumCulled=false; l.renderOrder=30;
  return { lines:l, u };
}
