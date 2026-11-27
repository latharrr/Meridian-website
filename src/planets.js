import * as THREE from 'three';
import { NOISE } from './glsl.js';

const PV = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vO;
void main(){ vO = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
const HEAD = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uL; uniform vec3 uCam; uniform float uTime; uniform float uR; uniform sampler2D tMap; uniform float uTex;
varying vec3 vO;
${NOISE}
vec3 tb(vec3 n){ vec3 a = abs(n.y)<0.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.); return normalize(cross(n,a)); }
float wrapA(float a){ return mod(a+3.14159265,6.2831853)-3.14159265; }
`;

// ---------- Moon ----------
const MOON_F = HEAD + /* glsl */`
float crat(vec3 p){
  vec3 i=floor(p), f=fract(p); float h=0.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(float(x),float(y),float(z)); vec3 o=hash33(i+g);
    if(hash13(i+g+11.7)>0.6) continue;
    float r=mix(0.12,0.46,o.x*o.x);
    vec3 d=g+0.2+o*0.6-f; float l=length(d)/r;
    if(l<2.2){ float bowl = l<1. ? -0.55*(1.-l*l) : 0.; float rim = 0.2*exp(-pow((l-1.)/0.22,2.)); h += (bowl+rim)*r; }
  }
  return h;
}
float H(vec3 n){ if(uTex>0.5) return crat(n*27.+7.3)*0.3 + crat(n*64.+1.9)*0.16 + sfbm(n*30.,3)*0.02; return crat(n*4.5)*1.0 + crat(n*11.+3.1)*0.55 + crat(n*27.+7.3)*0.3 + crat(n*64.+1.9)*0.16 + sfbm(n*30.,3)*0.02; }
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vO);
  vec3 V = normalize(uCam - vO);
  vec3 t1=tb(n), t2=cross(n,t1); float e=0.0016;
  float h0=H(n), h1=H(normalize(n+t1*e)), h2=H(normalize(n+t2*e));
  vec3 N = normalize(n - (t1*(h1-h0)+t2*(h2-h0))/e*0.012);
  float maria = smoothstep(0.0,0.3, sfbm(n*1.5+vec3(4.,1.,2.),5)+0.08*sfbm(n*7.,3));
  float alb = mix(0.2, 0.085, maria)*(0.88+0.2*(sfbm(n*24.,4)*0.5+0.5));
  if(uTex>0.5){ vec3 tc = texEq(tMap, sphUV(n)).rgb; alb = dot(tc, vec3(0.3,0.59,0.11))*0.42*(0.94+0.12*(sfbm(n*40.,3)*0.5+0.5)); }
  alb += 0.06*smoothstep(0.03,0.09,h0-sfbm(n*2.,2)*0.0);
  float mu0 = max(dot(N,uL),0.), mu = max(dot(N,V),0.01);
  float ls = mu0/(mu0+mu);
  float brdf = mix(mu0, 2.*ls, 0.55);
  vec3 col = vec3(1.0,0.97,0.93)*alb*brdf*2.8;
  gl_FragColor = vec4(col,1.);
}`;

// ---------- Mars ----------
const MARS_F = HEAD + /* glsl */`
float crat(vec3 p){
  vec3 i=floor(p), f=fract(p); float h=0.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(float(x),float(y),float(z)); vec3 o=hash33(i+g);
    if(hash13(i+g+5.3)>0.45) continue;
    float r=mix(0.1,0.35,o.x*o.x); vec3 d=g+0.2+o*0.6-f; float l=length(d)/r;
    if(l<2.) h += ((l<1.? -0.4*(1.-l*l):0.) + 0.15*exp(-pow((l-1.)/0.25,2.)))*r;
  }
  return h;
}
float H(vec3 n){ if(uTex>0.5) return crat(n*23.+2.)*0.15 + sfbm(n*40.,3)*0.01; return sfbm(n*3.,5)*0.25 + ridged3(n*6.,4)*0.05 + crat(n*9.)*0.45 + crat(n*23.+2.)*0.22; }
void main(){
  #include <logdepthbuf_fragment>
  vec3 n0 = normalize(vO);
  vec3 n = rotY(n0, uTime*0.004);
  vec3 V = normalize(uCam - vO);
  vec3 t1=tb(n), t2=cross(n,t1); float e=0.002;
  float h0=H(n), h1=H(normalize(n+t1*e)), h2=H(normalize(n+t2*e));
  vec3 Nr = normalize(n - (t1*(h1-h0)+t2*(h2-h0))/e*0.018);
  vec3 N = rotY(Nr, -uTime*0.004);
  float lat = asin(clamp(n.y,-1.,1.)), lon = atan(n.z,n.x);
  float w = sfbm(n*1.8+vec3(1.,3.,2.),6);
  float dark = smoothstep(0.02,0.32, w + 0.25*sfbm(n*6.,4)) * smoothstep(1.2,0.5,abs(lat));
  vec3 bright = vec3(0.72,0.34,0.15);
  vec3 mid = vec3(0.52,0.23,0.1);
  vec3 drk = vec3(0.26,0.12,0.065);
  vec3 alb = mix(mix(bright, mid, smoothstep(-0.3,0.2,w)), drk, dark*0.85);
  alb *= 0.9+0.18*(sfbm(n*20.,4)*0.5+0.5);
  // Valles Marineris-like canyon
  float vl = wrapA(lon - 1.2);
  float canyon = smoothstep(0.012,0.0, abs(lat + 0.14 + 0.03*sin(vl*5.) + 0.01*sfbm(n*30.,2))) * smoothstep(0.75,0.6,abs(vl));
  alb = mix(alb, drk*0.8, canyon*0.8);
  // polar caps
  float cap = smoothstep(1.2,1.26, abs(lat) + 0.05*sfbm(n*12.,4));
  alb = mix(alb, vec3(0.92,0.9,0.88), cap);
  if(uTex>0.5){ alb = texEq(tMap, sphUV(n)).rgb*0.82*(0.95+0.1*(sfbm(n*60.,3)*0.5+0.5)); }
  float mu0 = dot(N,uL), mu = max(dot(N,V),0.);
  float d = max(mu0,0.);
  vec3 col = alb*d*2.15*vec3(1.,0.96,0.92);
  float rim = pow(1.-max(dot(n0,V),0.),4.)*smoothstep(-0.25,0.4,dot(n0,uL));
  col += vec3(0.9,0.55,0.38)*rim*0.2;
  gl_FragColor = vec4(col,1.);
}`;

// ---------- gas & ice giants ----------
const GIANT_F = HEAD + /* glsl */`
uniform sampler2D uBands; uniform float uTurb; uniform float uSpot; uniform vec3 uSpotC; uniform vec2 uSpotP; uniform vec2 uSpotS;
uniform vec3 uRim; uniform float uGain; uniform float uRingShadow; uniform sampler2D uRingTex; uniform vec2 uRingR; uniform float uHex; uniform float uOblate;
void main(){
  #include <logdepthbuf_fragment>
  vec3 p = vec3(vO.x, vO.y*uOblate, vO.z); vec3 n0 = normalize(vO);
  vec3 V = normalize(uCam - p);
  float lat = asin(clamp(n0.y,-1.,1.)); float lon = atan(n0.z,n0.x);
  float lonR = lon + uTime*0.002*(1.+0.7*sin(lat*6.)+0.4*cos(lat*11.));
  vec3 q = vec3(cos(lat)*cos(lonR), sin(lat), cos(lat)*sin(lonR));
  float w1 = sfbm(q*vec3(2.5,8.,2.5)+1.3,4);
  float t1 = sfbm(q*vec3(5.,20.,5.) + w1*1.6, 6);
  float t2 = sfbm(q*vec3(16.,64.,16.) + t1*2.2, 4);
  float y = lat + uTurb*(t1*0.045 + t2*0.014);
  vec3 alb = texture2D(uBands, vec2(0.5, clamp(y/3.14159+0.5,0.002,0.998))).rgb;
  alb *= 0.93 + uTurb*0.16*t2;
  if(uTex>0.5){ vec2 uv = sphUV(n0); uv.x += uTime*0.00035*(0.6*sin(lat*9.)+0.3*cos(lat*15.)) + uTime*0.0004; uv.y += uTurb*t2*0.0012; alb = texEq(tMap, uv).rgb*(0.97+0.06*t2); }
  // storm
  if(uSpot>0. && uTex<0.5){
    vec2 d = vec2(wrapA(lonR-uSpotP.x)*cos(lat)/uSpotS.x, (lat-uSpotP.y)/uSpotS.y);
    float r = length(d);
    if(r<2.){
      float ang = atan(d.y,d.x) + (2.-r)*2.4; vec2 sw = r*vec2(cos(ang),sin(ang));
      float s = sfbm(vec3(sw*2.6,3.), 5);
      vec3 sc = mix(uSpotC, uSpotC*1.25+0.05, smoothstep(0.,1.,r)+s*0.4);
      alb = mix(alb, sc, smoothstep(1.25,0.75,r+s*0.18)*uSpot);
      alb = mix(alb, alb*1.18+0.04, smoothstep(0.12,0.,abs(r-1.2+s*0.12))*0.5*uSpot);
    }
  }
  if(uHex>0. && uTex<0.5){
    float colat = 1.5708 - lat; float a = lon + uTime*0.001;
    float hx = cos(0.5236)/cos(mod(a,1.0472)-0.5236);
    float inside = smoothstep(0.012,0.,colat/0.26 - hx);
    alb = mix(alb, vec3(0.55,0.58,0.6)*alb.g*1.4, inside*0.55);
  }
  vec3 N = normalize(vec3(p.x, p.y/(uOblate*uOblate), p.z));
  float mu0 = dot(N,uL), mu = max(dot(N,V),0.);
  float d = smoothstep(-0.03, 1.0, mu0);
  d = pow(d, 0.85);
  float limb = pow(max(mu,0.), 0.28);
  vec3 col = alb*d*limb*uGain;
  // ring shadow on the planet
  if(uRingShadow>0. && abs(uL.y)>1e-3){
    float t = -p.y/uL.y;
    if(t>0.){ vec3 hp = p + uL*t; float r = length(hp.xz);
      float u = (r-uRingR.x)/(uRingR.y-uRingR.x);
      if(u>0. && u<1.){ float op = texture2D(uRingTex, vec2(u,0.5)).a; col *= 1.-op*0.9; } }
  }
  float rim = pow(1.-max(dot(n0,V),0.),3.5)*smoothstep(-0.2,0.5,mu0);
  col += uRim*rim*0.5;
  gl_FragColor = vec4(col,1.);
}`;

const RING_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vO;
void main(){ vO=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;
const RING_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform sampler2D uRingTex; uniform vec2 uRingR; uniform vec3 uL; uniform vec3 uCam; uniform float uR; uniform float uOblate; uniform float uGain;
varying vec3 vO;
void main(){
  #include <logdepthbuf_fragment>
  float r = length(vO.xz);
  float u = (r-uRingR.x)/(uRingR.y-uRingR.x);
  if(u<0.||u>1.) discard;
  vec4 t = texture2D(uRingTex, vec2(u,0.5));
  float op = t.a;
  if(op<0.003) discard;
  vec3 V = normalize(uCam - vO);
  bool lit = sign(V.y)==sign(uL.y);
  float mu0 = abs(uL.y);
  vec3 col = t.rgb * (lit ? (0.35+0.65*smoothstep(0.,0.4,mu0))*1.45 : (1.-op)*1.2*smoothstep(0.,0.3,mu0)+0.03);
  // planet shadow
  vec3 ro = vO; vec3 rd = uL; vec3 rs = vec3(ro.x, ro.y/uOblate, ro.z); vec3 ds = normalize(vec3(rd.x, rd.y/uOblate, rd.z));
  float b = dot(rs,ds), c = dot(rs,rs)-uR*uR, h = b*b-c;
  if(h>0. && -b-sqrt(h)>0.) col *= 0.03;
  float phase = 1. + 0.8*pow(max(dot(-V,uL),0.),6.);
  gl_FragColor = vec4(col*phase*uGain, op*0.9);
}`;

const HALO_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uL; uniform vec3 uCam; uniform vec3 uRim; uniform float uK;
varying vec3 vO;
void main(){
  #include <logdepthbuf_fragment>
  vec3 n=normalize(vO); vec3 V=normalize(uCam-vO);
  float ndv = dot(n,V);
  float g = pow(clamp(1.+ndv*uK,0.,1.), 3.) * smoothstep(-0.35,0.45,dot(n,uL));
  gl_FragColor = vec4(uRim*g, 1.);
}`;

// ---------- textures from colour stops ----------
function bandTexture(stops, seed, micro=0.06){
  const N=1024, data=new Uint8Array(N*4); let s=seed; const R=()=>((s=(s*16807)%2147483647)/2147483647);
  const ph=[R()*6,R()*6,R()*6];
  const col = (lat)=>{ let i=0; while(i<stops.length-2 && lat>stops[i+1][0]) i++; const [a,ca]=stops[i],[b,cb]=stops[i+1]; let t=Math.min(1,Math.max(0,(lat-a)/(b-a))); t=t*t*(3-2*t); return ca.map((c,k)=>c+(cb[k]-c)*t); };
  for(let j=0;j<N;j++){ const lat=-90+180*(j+0.5)/N; const c=col(lat);
    const m = 1 + micro*(Math.sin(lat*0.9+ph[0])*0.5 + Math.sin(lat*2.3+ph[1])*0.3 + Math.sin(lat*5.1+ph[2])*0.2);
    for(let k=0;k<3;k++) data[j*4+k]=Math.max(0,Math.min(255, Math.pow(c[k]*m,1/2.2)*255)); data[j*4+3]=255; }
  const t=new THREE.DataTexture(data,1,N); t.colorSpace=THREE.SRGBColorSpace; t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; return t;
}
function hex(h){ const c=new THREE.Color(h); return [c.r,c.g,c.b]; } // linear

function ringTexture(r0, r1, fn, seed){
  const N=4096, data=new Uint8Array(N*4); let s=seed; const R=()=>((s=(s*16807)%2147483647)/2147483647);
  const noise=new Float32Array(N); for(let i=0;i<N;i++) noise[i]=R();
  for(let i=1;i<N;i++) noise[i]=noise[i]*0.55+noise[i-1]*0.45;
  for(let i=0;i<N;i++){ const r=r0+(r1-r0)*(i+0.5)/N; const [c,a]=fn(r, noise[i], noise[(i*7)%N]);
    for(let k=0;k<3;k++) data[i*4+k]=Math.max(0,Math.min(255,Math.pow(c[k],1/2.2)*255)); data[i*4+3]=Math.max(0,Math.min(255,a*255)); }
  const t=new THREE.DataTexture(data,N,1); t.colorSpace=THREE.SRGBColorSpace; t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; return t;
}
const sat = (r, n1, n2)=>{
  const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t);};
  const band=(a,b,w=150)=>sm(a-w,a+w,r)*(1-sm(b-w,b+w,r));
  let a=0; let c=[0.72,0.66,0.56];
  a += band(66900,74510,300)*0.03;
  const C = band(74658,91975,200); a += C*(0.08+0.07*Math.sin(r/310)+0.05*n1); if(C>0.5) c=[0.5,0.47,0.43];
  const B = band(91975,117507,120); a += B*(0.62+0.3*Math.min(1,(r-92000)/9000)*(0.7+0.3*Math.sin(r/530))+0.12*(n1-0.5)); if(B>0.5) c=[0.88,0.76,0.58].map(v=>v*(0.9+0.15*n2));
  const Cas = band(117507,122340,60); a += Cas*(0.04+0.04*n1); if(Cas>0.5) c=[0.42,0.4,0.37];
  const A = band(122340,136780,60); a += A*(0.5+0.12*Math.sin(r/260)+0.08*(n1-0.5))*(1-band(133423,133745,15))*(1-band(136485,136530,8)); if(A>0.5) c=[0.8,0.71,0.58].map(v=>v*(0.92+0.12*n2));
  a += Math.exp(-Math.pow((r-140220)/45,2))*0.6; if(Math.abs(r-140220)<120) c=[0.8,0.76,0.7];
  return [c, Math.min(1,a)];
};
const ura = (r, n1)=>{
  const rings=[[41837,5,0.35],[42234,5,0.35],[42571,5,0.4],[44718,8,0.5],[45661,8,0.5],[47176,3,0.3],[47627,4,0.4],[48300,6,0.55],[51149,50,0.75]];
  let a=0.012+0.01*n1; for(const [rr,w,o] of rings) a+=o*Math.exp(-Math.pow((r-rr)/(w+12),2));
  return [[0.38,0.4,0.42], Math.min(1,a)];
};
const nep = (r, n1)=>{
  let a=0.01*n1; a+=0.22*Math.exp(-Math.pow((r-62932)/40,2)) + 0.12*Math.exp(-Math.pow((r-53200)/40,2)) + 0.04*Math.exp(-Math.pow((r-41900)/600,2));
  return [[0.5,0.48,0.46], Math.min(1,a)];
};

export function createPlanet(key, R, oblate=1){
  const group = new THREE.Group();
  const u = { uL:{value:new THREE.Vector3(1,0,0)}, uCam:{value:new THREE.Vector3()}, uTime:{value:0}, uR:{value:R}, uOblate:{value:oblate}, tMap:{value:null}, uTex:{value:0} };
  let frag, halo=null, ring=null, ringU=null, extra={};
  const giant = (o)=>Object.assign(u, { uBands:{value:o.bands}, uTurb:{value:o.turb}, uSpot:{value:o.spot||0}, uSpotC:{value:new THREE.Color(...(o.spotC||[0,0,0]))}, uSpotP:{value:new THREE.Vector2(...(o.spotP||[0,0]))}, uSpotS:{value:new THREE.Vector2(...(o.spotS||[0.1,0.1]))}, uRim:{value:new THREE.Color(...o.rim)}, uGain:{value:o.gain||2}, uRingShadow:{value:o.ringTex?1:0}, uRingTex:{value:o.ringTex||null}, uRingR:{value:new THREE.Vector2(...(o.ringR||[1,2]))}, uHex:{value:o.hex||0} });
  if(key==='moon') frag = MOON_F;
  else if(key==='mars') frag = MARS_F;
  else {
    frag = GIANT_F;
    if(key==='jupiter') giant({ gain:1.75, turb:1, spot:1, spotC:[0.62,0.27,0.13], spotP:[1.1,-0.39], spotS:[0.105,0.06], rim:[0.55,0.6,0.7],
      bands:bandTexture([[-90,hex(0x6d6a66)],[-68,hex(0x857a6c)],[-55,hex(0xa89474)],[-45,hex(0xc9b896)],[-38,hex(0x9a7b5c)],[-30,hex(0xd8c9ab)],[-24,hex(0xe2d6bd)],[-19,hex(0x9c6c4a)],[-10,hex(0xb08460)],[-6,hex(0xe6d5b8)],[2,hex(0xd9b892)],[7,hex(0xe9dcc2)],[10,hex(0x8c5a3c)],[17,hex(0xa27250)],[21,hex(0xe0d2b6)],[27,hex(0xd6c5a5)],[31,hex(0x9e7c5d)],[36,hex(0xcfbf9f)],[44,hex(0xb09a7b)],[54,hex(0x9a8b78)],[68,hex(0x7b7570)],[90,hex(0x67645f)]], 11, 0.08) });
    if(key==='saturn'){
      const rt = ringTexture(66900,140400,sat,5); extra.ringTex=rt;
      giant({ gain:1.3, turb:0.45, rim:[0.7,0.65,0.5], ringTex:rt, ringR:[66900,140400], hex:1,
        bands:bandTexture([[-90,hex(0x8d8a7c)],[-60,hex(0xb6a684)],[-40,hex(0xd7c49b)],[-25,hex(0xe6d4ab)],[-12,hex(0xd8bf8e)],[0,hex(0xeadbb4)],[10,hex(0xd4b984)],[20,hex(0xe3cfa2)],[32,hex(0xc8b088)],[45,hex(0xb9a67f)],[62,hex(0x9e9a86)],[78,hex(0x8a9396)],[90,hex(0x7f8a8f)]], 21, 0.07) });
      ring = { tex:rt, r0:66900, r1:140400, gain:1 };
    }
    if(key==='uranus'){
      const rt = ringTexture(38000,52000,ura,8);
      giant({ gain:1.2, turb:0.12, rim:[0.6,0.85,0.9], ringTex:rt, ringR:[38000,52000],
        bands:bandTexture([[-90,hex(0xc4e3e6)],[-60,hex(0xa9d6dc)],[-30,hex(0x9ccfd6)],[0,hex(0x94c9d2)],[30,hex(0x96cbd3)],[60,hex(0x9fd1d8)],[90,hex(0xa7d4da)]], 31, 0.04) });
      ring = { tex:rt, r0:38000, r1:52000, gain:0.6 };
    }
    if(key==='neptune'){
      const rt = ringTexture(40000,64000,nep,9);
      giant({ gain:1.7, turb:0.6, spot:1, spotC:[0.06,0.12,0.38], spotP:[-0.8,-0.36], spotS:[0.12,0.06], rim:[0.45,0.6,1.0], ringTex:rt, ringR:[40000,64000],
        bands:bandTexture([[-90,hex(0x30509a)],[-70,hex(0x3a5fb0)],[-50,hex(0x4a73c8)],[-35,hex(0x3c62b8)],[-20,hex(0x4877cf)],[0,hex(0x3d68c2)],[20,hex(0x4a78cf)],[40,hex(0x3f66ba)],[60,hex(0x5a83d0)],[90,hex(0x6a8fd0)]], 41, 0.1) });
      ring = { tex:rt, r0:40000, r1:64000, gain:0.5 };
    }
  }
  const segs = key==='moon'||key==='mars' ? [384,192] : [256,128];
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, segs[0], segs[1]), new THREE.ShaderMaterial({ vertexShader:PV, fragmentShader:frag, uniforms:u }));
  mesh.scale.y = oblate;
  group.add(mesh);
  if(key!=='moon'){
    const hu = { uL:u.uL, uCam:{value:new THREE.Vector3()}, uRim:{value:new THREE.Color(...({mars:[0.5,0.28,0.2],jupiter:[0.35,0.4,0.5],saturn:[0.45,0.42,0.32],uranus:[0.3,0.5,0.55],neptune:[0.25,0.35,0.75]}[key]))}, uK:{value: key==='mars'?7:5} };
    halo = new THREE.Mesh(new THREE.SphereGeometry(R*(key==='mars'?1.012:1.02), 128, 64), new THREE.ShaderMaterial({ vertexShader:PV, fragmentShader:HALO_F, uniforms:hu, side:THREE.BackSide, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }));
    halo.scale.y = oblate; group.add(halo); extra.haloU = hu;
  }
  if(ring){
    ringU = { uRingTex:{value:ring.tex}, uRingR:{value:new THREE.Vector2(ring.r0, ring.r1)}, uL:u.uL, uCam:{value:new THREE.Vector3()}, uR:{value:R}, uOblate:{value:oblate}, uGain:{value:ring.gain} };
    const g = new THREE.RingGeometry(ring.r0, ring.r1, 512, 1).rotateX(-Math.PI/2);
    const rm = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader:RING_V, fragmentShader:RING_F, uniforms:ringU, transparent:true, side:THREE.DoubleSide, depthWrite:false }));
    rm.renderOrder = 6; group.add(rm);
  }
  return { group, mesh, u, halo, ringU, extra };
}
