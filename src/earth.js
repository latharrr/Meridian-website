import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, EARTH_COMMON } from './glsl.js';

const RE = 6371;

const GLOBE_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vW;
void main(){
  vN = normalize(position);
  vec4 w = modelMatrix*vec4(position,1.);
  vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
  #include <logdepthbuf_vertex>
}`;

const SURFACE_FN = /* glsl */`
vec3 tbasis1(vec3 n){ vec3 a = abs(n.y)<0.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.); return normalize(cross(n,a)); }
vec3 sunTint(float ndl){ return mix(vec3(1.0,0.42,0.18), vec3(1.0,0.95,0.88), smoothstep(0.0,0.32,ndl)); }
vec3 shadeEarthTex(vec3 n, vec3 V, vec3 L){
  vec2 uv = geoUV(n);
  float ndl = dot(n,L);
  vec3 sc = sunTint(ndl);
  float day = smoothstep(-0.10,0.06,ndl);
  vec3 alb = texEq(tDay, uv).rgb;
  float ocean = smoothstep(0.35,0.75, texEq(tSpec, uv).r);
  vec3 nm = texEq(tNorm, uv).xyz*2.-1.;
  vec3 T = normalize(cross(E_AXIS, n)); vec3 B = cross(n, T);
  vec3 N = normalize(T*nm.x*0.9 + B*nm.y*0.9 + n*max(nm.z,0.2));
  N = normalize(mix(N, n, ocean));
  // cloud shadows
  vec3 lt = L - n*ndl; vec3 ps = normalize(n + lt/max(ndl,0.12)*(9./6371.));
  vec2 cuv = geoUV(ps); cuv.x += uCloudRot;
  float cs = texEq(tClouds, cuv).r;
  float shadow = 1. - 0.55*smoothstep(0.15,0.8,cs)*(1.-smoothstep(0.99994,0.999985,n.y));
  float d = max(dot(N,L),0.);
  alb = mix(alb, alb*vec3(0.55,0.75,1.05), ocean*0.6);
  vec3 col = alb*sc*d*1.9*shadow + alb*vec3(0.02,0.03,0.05)*day;
  vec3 R = reflect(-L,n); float rv = max(dot(R,V),0.);
  float fres = 0.02+0.98*pow(1.-max(dot(n,V),0.),5.);
  col += ocean*sc*(pow(rv,260.)*5. + pow(rv,26.)*0.16)*day*(0.35+fres)*shadow;
  float night = 1.-smoothstep(-0.18,0.02,ndl);
  vec3 lights = texEq(tNight, uv).rgb;
  col += lights*lights*vec3(1.0,0.78,0.5)*night*1.4*(1.-ocean);
  return col;
}
vec3 shadeEarth(vec3 n, vec3 V, vec3 L, float h, float detail){
  if(uTex>0.5) return shadeEarthTex(n,V,L);
  float ndl = dot(n,L);
  vec3 sc = sunTint(ndl);
  float day = smoothstep(-0.10,0.06,ndl);
  vec3 col;
  if(h>0.){
    vec3 c = earthLandColor(n,h);
    vec3 t1 = tbasis1(n), t2 = cross(n,t1);
    float e = 0.0012;
    float h0 = sfbm(n*34.,4), h1 = sfbm(normalize(n+t1*e)*34.,4), h2 = sfbm(normalize(n+t2*e)*34.,4);
    vec3 nb = normalize(n - (t1*(h1-h0)+t2*(h2-h0))*0.9*smoothstep(0.,0.08,h));
    float d = max(dot(nb,L),0.);
    col = c*sc*d*2.4 + c*vec3(0.03,0.04,0.06)*day;
  } else {
    vec3 c = earthOceanColor(n,h);
    float d = max(ndl,0.);
    vec3 R = reflect(-L,n);
    float rv = max(dot(R,V),0.);
    float fres = 0.02+0.98*pow(1.-max(dot(n,V),0.),5.);
    col = c*sc*d*2.4 + sc*(pow(rv,220.)*5. + pow(rv,24.)*0.18)*day*(0.35+fres) + vec3(0.004,0.01,0.02)*day;
  }
  float night = 1.-smoothstep(-0.16,0.0,ndl);
  if(h>0.03 && night>0.){
    float city = smoothstep(0.62,0.95, vnoise3(n*520.)*0.5+0.5) * smoothstep(-0.1,0.5, sfbm(n*11.,3));
    col += vec3(1.0,0.6,0.28)*city*night*0.35;
  }
  return col;
}`;

const GLOBE_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; uniform float uCapCos;
varying vec3 vN; varying vec3 vW;
${NOISE}
${EARTH_COMMON}
${SURFACE_FN}
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  if(n.y > uCapCos) discard;
  vec3 V = normalize(-vW);
  float h = uTex>0.5 ? 0. : earthLand(n);
  gl_FragColor = vec4(shadeEarth(n,V,uSun,h,1.),1.);
}`;

const CLOUD_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; uniform float uTime;
varying vec3 vN; varying vec3 vW;
${NOISE}
${EARTH_COMMON}
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  vec3 q = rotY(n, uTime*0.0015);
  if(uTex>0.5){
    vec2 uv = geoUV(n); uv.x += uCloudRot;
    float c = texEq(tClouds, uv).r;
    float det = vfbm(n*1400.,3)*0.5+0.5;
    float dd = smoothstep(0.12, 0.85, c*(0.8+0.4*det));
    dd *= 1. - smoothstep(0.99994, 0.999985, n.y);
    if(dd<0.01) discard;
    float ndl = dot(n,uSun);
    vec3 sc = mix(vec3(1.0,0.5,0.25), vec3(1.0,0.97,0.93), smoothstep(0.0,0.3,ndl));
    float lit = smoothstep(-0.12,0.25,ndl);
    vec3 col = sc*(0.2+0.8*max(ndl,0.))*2.3*lit*mix(1.,0.78,smoothstep(0.5,1.,c)) + vec3(0.02,0.03,0.05)*lit;
    gl_FragColor = vec4(col, dd*0.95); return;
  }
  vec3 w = vec3(sfbm(q*2.1,3), sfbm(q*2.1+5.2,3), sfbm(q*2.1+9.7,3));
  float lat = abs(q.y);
  float cov = sfbm(q*5.2 + w*0.9, 7) + 0.18*sin(lat*9.)*0.5 - 0.02;
  float d = smoothstep(0.02, 0.42, cov);
  d *= 0.35 + 0.65*smoothstep(0.0,0.35, sfbm(q*1.3+2.,3)+0.15);
  d *= 1. - smoothstep(0.99994, 0.999985, n.y); // keep the launch site clear
  if(d<0.01) discard;
  float ndl = dot(n,uSun);
  vec3 sc = mix(vec3(1.0,0.5,0.25), vec3(1.0,0.97,0.93), smoothstep(0.0,0.3,ndl));
  float lit = smoothstep(-0.12,0.25,ndl);
  vec3 col = sc*(0.25+0.75*max(ndl,0.))*2.5*lit*mix(1.,0.72,smoothstep(0.35,0.9,cov)) + vec3(0.02,0.03,0.05)*lit;
  gl_FragColor = vec4(col, d*0.92);
}`;

// Ground cap around the pad (receives shadows)
const CAP_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec2 vL; varying vec3 vW;
void main(){
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <logdepthbuf_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vN = normalize(position - vec3(0.,-6371.,0.));
  vL = position.xz;
  vW = (modelMatrix*vec4(position,1.)).xyz;
}`;

const CAP_F = /* glsl */`
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; uniform vec3 uFlame; uniform float uFlameI; uniform vec3 uAmb;
varying vec3 vN; varying vec2 vL; varying vec3 vW;
${NOISE}
${EARTH_COMMON}
${SURFACE_FN}
float octa(vec2 p, float r){ p=abs(p); return max(max(p.x,p.y), (p.x+p.y)*0.7071) - r; }
void main(){
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN);
  vec2 x = vL; // km, x east, y(z) south
  float r = length(x);
  vec3 V = normalize(-vW);
  float ndl = max(dot(n,uSun),0.);
  float sh = getShadowMask();
  float far = smoothstep(18., 70., r);
  vec3 farCol = vec3(0.);
  if(far>0.){ float h = uTex>0.5 ? 0. : earthLand(n); farCol = shadeEarth(n,V,uSun,h,1.); }
  vec3 col = farCol;
  if(far<1.){
    // local land/sea
    float coast = x.x - 3.2 + 0.7*fbm2(vec2(x.y*0.22, 1.3),5) + 0.18*fbm2(x*1.4,4);
    float lagoon = abs(x.x + 6.8 + 1.4*fbm2(vec2(x.y*0.12,7.1),4)) - 1.1 - 0.5*fbm2(x*0.5,4);
    float river = abs(x.x - 0.9*sin(x.y*0.35) + 13.5) - 0.6;
    bool water = coast>0. || lagoon<0. || river<0.;
    vec3 c;
    float g1 = fbm2(x*3.0,6), g2 = fbm2(x*28.,4), g3 = fbm2(x*160.,3);
    vec3 scrub = mix(vec3(0.085,0.10,0.05), vec3(0.17,0.17,0.09), smoothstep(-0.3,0.4,g1+g2*0.3));
    scrub = mix(scrub, vec3(0.06,0.085,0.04), smoothstep(0.1,0.5,g2)*0.6);
    scrub *= 0.85+0.3*g3;
    vec3 sand = vec3(0.62,0.57,0.46)*(0.9+0.15*g3);
    if(water){
      float depth = max(coast, -lagoon);
      vec3 wc = mix(vec3(0.03,0.09,0.10), vec3(0.006,0.03,0.055), smoothstep(0.,2.5,depth));
      if(lagoon<0. && coast<=0.) wc = vec3(0.03,0.06,0.05);
      // waves
      vec2 wp = x*vec2(60.,35.);
      vec3 wn = normalize(n + 0.04*vec3(fbm2(wp,4),0.,fbm2(wp+7.3,4)));
      vec3 R = reflect(-uSun, wn); float rv = max(dot(R,V),0.);
      float fres = 0.02+0.98*pow(1.-max(dot(wn,V),0.),5.);
      vec3 sc = sunTint(dot(n,uSun));
      c = wc*sc*ndl*2.4*sh + sc*(pow(rv,300.)*9.+pow(rv,30.)*0.25)*(0.3+fres)*sh + wc*uAmb*0.6;
      float surf = smoothstep(0.08,0.0,coast) * step(0.,coast) * (0.6+0.4*fbm2(x*90.,3));
      c = mix(c, vec3(0.8)*sc*ndl*2.4*sh+uAmb*0.6, surf*0.7);
    } else {
      float beach = smoothstep(-0.12,-0.02,coast);
      vec3 alb = mix(scrub, sand, beach);
      // launch complex
      float pad = octa(x, 0.19);
      float apron = octa(x, 0.26);
      if(apron<0.) alb = mix(vec3(0.33,0.31,0.27), vec3(0.24,0.23,0.21), smoothstep(-0.05,0.,apron));
      if(pad<0.){
        vec3 conc = vec3(0.47,0.46,0.43)*(0.9+0.1*g3+0.06*fbm2(x*600.,2)) * (0.88+0.16*smoothstep(-0.4,0.6,fbm2(x*70.,4)));
        vec2 sl = abs(fract(x/0.0075)-0.5);
        conc *= 1. - 0.18*smoothstep(0.46,0.5,max(sl.x,sl.y));
        // flame trench exhaust scorch to the north
        float tr = smoothstep(0.008,0.004,abs(x.x)) * step(x.y,0.) * step(-0.17,x.y);
        float scorch = exp(-pow(x.x/0.03,2.))*smoothstep(0.02,-0.16,x.y)*step(x.y,0.03);
        conc = mix(conc, vec3(0.12,0.11,0.1), clamp(scorch*0.75+tr,0.,1.));
        float ringRoad = smoothstep(0.004,0.002,abs(length(x)-0.15));
        conc = mix(conc, vec3(0.16), ringRoad*0.8);
        alb = conc;
      }
      // crawlerway to the west, perimeter road
      float crawl = smoothstep(0.022,0.018,abs(x.y)) * step(x.x,-0.2);
      float crawlMid = smoothstep(0.004,0.002,abs(x.y)) * step(x.x,-0.2);
      alb = mix(alb, vec3(0.55,0.52,0.47), crawl);
      alb = mix(alb, vec3(0.3,0.29,0.26), crawlMid);
      float road = smoothstep(0.005,0.003,abs(length(x)-0.45)) + smoothstep(0.005,0.003,abs(x.x-2.2+0.2*sin(x.y*0.9)))*step(abs(x.y),9.);
      alb = mix(alb, vec3(0.12), clamp(road,0.,1.)*0.85);
      vec3 sc = sunTint(dot(n,uSun));
      c = alb*(sc*ndl*2.4*sh + uAmb);
    }
    // engine glow
    vec3 lp = uFlame - vW; float ld = length(lp);
    c += (water?0.3:1.)*vec3(1.0,0.5,0.18)*uFlameI/(1.+pow(ld/0.06,2.))*max(dot(n,lp/ld),0.)*0.6;
    col = mix(c, farCol, far);
  }
  gl_FragColor = vec4(col,1.);
}`;

function capGeometry(){
  const NR = 150, NS = 192, rMin = 0.004, rMax = 330;
  const pos = [], idx = [];
  pos.push(0,0,0);
  for(let i=0;i<NR;i++){
    const r = rMin*Math.pow(rMax/rMin, i/(NR-1));
    const a = r/RE;
    const y = -2*RE*Math.sin(a/2)**2;
    const s = RE*Math.sin(a);
    for(let j=0;j<NS;j++){ const t=j/NS*Math.PI*2; pos.push(s*Math.cos(t), y, s*Math.sin(t)); }
  }
  for(let j=0;j<NS;j++){ idx.push(0, 1+((j+1)%NS), 1+j); }
  for(let i=0;i<NR-1;i++) for(let j=0;j<NS;j++){
    const a=1+i*NS+j, b=1+i*NS+(j+1)%NS, c=1+(i+1)*NS+j, d=1+(i+1)*NS+(j+1)%NS;
    idx.push(a,b,d, a,d,c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // exact sphere normals
  const p=g.attributes.position, nn=g.attributes.normal, v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){ v.set(p.getX(i), p.getY(i)+RE, p.getZ(i)).normalize(); nn.setXYZ(i,v.x,v.y,v.z); }
  return g;
}

export function createEarth(){
  const group = new THREE.Group(); // positioned at Earth centre
  const capAngle = 300/RE;
  const texU = { tDay:{value:null}, tNight:{value:null}, tSpec:{value:null}, tNorm:{value:null}, tClouds:{value:null}, uTex:{value:0}, uCloudRot:{value:0} };
  const globeU = { uSun:{value:new THREE.Vector3(0,1,0)}, uCapCos:{value:Math.cos(capAngle)}, ...texU };
  const globe = new THREE.Mesh(new THREE.SphereGeometry(RE, 512, 256), new THREE.ShaderMaterial({ vertexShader:GLOBE_V, fragmentShader:GLOBE_F, uniforms:globeU }));
  group.add(globe);
  const cloudU = { uSun:globeU.uSun, uTime:{value:0}, ...texU };
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(RE+9, 384, 192), new THREE.ShaderMaterial({ vertexShader:GLOBE_V, fragmentShader:CLOUD_F, uniforms:cloudU, transparent:true, depthWrite:false, side:THREE.DoubleSide }));
  clouds.renderOrder = 5;
  group.add(clouds);

  const capU = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {
    uSun:{value:new THREE.Vector3(0,1,0)}, uFlame:{value:new THREE.Vector3()}, uFlameI:{value:0}, uAmb:{value:new THREE.Color(0.1,0.12,0.16)} }]);
  Object.assign(capU, texU);
  const cap = new THREE.Mesh(capGeometry(), new THREE.ShaderMaterial({ vertexShader:CAP_V, fragmentShader:CAP_F, uniforms:capU, lights:true }));
  cap.receiveShadow = true;
  return { group, globe, clouds, cap, globeU, cloudU, capU, texU };
}

// ---------- Launch complex (built in metres, scaled to km) ----------
function beam(a, b, t){
  const d = new THREE.Vector3().subVectors(b,a); const len = d.length();
  const g = new THREE.BoxGeometry(t, t, len);
  const m = new THREE.Matrix4().lookAt(a, b, Math.abs(d.y/len)>0.99 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0));
  m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  g.applyMatrix4(m);
  return g;
}
function lattice(cx, cz, w, h, y0, step, t){
  const gs = []; const V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const c = [[-w/2,-w/2],[w/2,-w/2],[w/2,w/2],[-w/2,w/2]];
  for(const [x,z] of c) gs.push(beam(V(cx+x,y0,cz+z), V(cx+x,y0+h,cz+z), t*1.6));
  for(let y=y0; y<y0+h-0.1; y+=step){
    for(let k=0;k<4;k++){
      const [x1,z1]=c[k],[x2,z2]=c[(k+1)%4];
      gs.push(beam(V(cx+x1,y,cz+z1), V(cx+x2,y,cz+z2), t));
      gs.push(beam(V(cx+x1,y,cz+z1), V(cx+x2,y+step,cz+z2), t*0.7));
      gs.push(beam(V(cx+x2,y,cz+z2), V(cx+x1,y+step,cz+z1), t*0.7));
    }
  }
  return gs;
}

export function createPad(){
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color:0x8d9196, metalness:0.55, roughness:0.55 });
  const darkSteel = new THREE.MeshStandardMaterial({ color:0x3b3e42, metalness:0.5, roughness:0.6 });
  const concrete = new THREE.MeshStandardMaterial({ color:0x8a8780, roughness:0.92, metalness:0 });
  const red = new THREE.MeshStandardMaterial({ color:0x9a2c1d, metalness:0.3, roughness:0.6 });
  const add = (geo, mat, cast=true)=>{ const m=new THREE.Mesh(geo,mat); m.castShadow=cast; m.receiveShadow=true; g.add(m); return m; };

  // Pad deck with a flame trench running north (-z)
  const deck = [];
  deck.push(new THREE.BoxGeometry(34,6,70).translate(-22,3,0));
  deck.push(new THREE.BoxGeometry(34,6,70).translate(22,3,0));
  deck.push(new THREE.BoxGeometry(10,6,30).translate(0,3,20));
  // sloped ramp edges
  deck.push(new THREE.BoxGeometry(12,3,70).translate(-43,1.2,0));
  deck.push(new THREE.BoxGeometry(12,3,70).translate(43,1.2,0));
  add(mergeGeometries(deck), concrete);
  add(new THREE.BoxGeometry(10,1,40).translate(0,0.4,-15), new THREE.MeshStandardMaterial({color:0x1d1c1b, roughness:1}), false);
  // flame deflector
  add(new THREE.BoxGeometry(9.6,3,6).rotateX(-0.6).translate(0,2,-2), darkSteel);
  // launch mount
  const mount = [];
  mount.push(new THREE.BoxGeometry(9,1.2,9).translate(0,6.6,0));
  for(const [x,z] of [[-4,-4],[4,-4],[4,4],[-4,4]]) mount.push(new THREE.BoxGeometry(1.2,5,1.2).translate(x,3.5,z));
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4; mount.push(new THREE.BoxGeometry(0.8,1.4,0.8).translate(Math.cos(a)*2.2,7.8,Math.sin(a)*2.2)); }
  add(mergeGeometries(mount), darkSteel);

  // Tower west of the rocket
  const TX=-13.5, TW=8.5, TH=92;
  add(mergeGeometries(lattice(TX,0,TW,TH,7.2,5.5,0.42)), steel);
  // tower decks
  const decks=[]; for(let y=13; y<TH; y+=11) decks.push(new THREE.BoxGeometry(TW+1.6,0.5,TW+1.6).translate(TX,7.2+y,0));
  add(mergeGeometries(decks), darkSteel);
  // lightning mast on top
  add(new THREE.CylinderGeometry(0.25,0.6,28,8).translate(TX,7.2+TH+14,0), steel);
  // crew access arm (pivots at tower edge)
  const armPivot = new THREE.Group(); armPivot.position.set(TX+TW/2, 7.2+64, 0); g.add(armPivot);
  const arm = new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(6.2,2.6,2.6).translate(3.1,0,0),
    new THREE.BoxGeometry(0.4,3.6,3.6).translate(6.1,0,0)]), new THREE.MeshStandardMaterial({color:0xd8d8d4, roughness:0.6, metalness:0.2}));
  arm.castShadow=true; armPivot.add(arm);
  // strongback / umbilical frame
  add(mergeGeometries(lattice(-4.6,0,2.2,52,7.2,4,0.28)), red);

  // water tower
  const wt=[];
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+0.4; wt.push(beam(new THREE.Vector3(-210+Math.cos(a)*7,0,150+Math.sin(a)*7), new THREE.Vector3(-210+Math.cos(a)*4,72,150+Math.sin(a)*4),1)); }
  wt.push(new THREE.CylinderGeometry(9,9,14,24).translate(-210,79,150));
  wt.push(new THREE.SphereGeometry(9,24,10,0,Math.PI*2,0,Math.PI/2).translate(-210,86,150));
  add(mergeGeometries(wt), new THREE.MeshStandardMaterial({color:0xcfcfca, roughness:0.7, metalness:0.1}));
  // lightning protection masts + wires
  const mastPos = [[-95,-80],[95,-70],[20,115]];
  const masts=[]; const wirePts=[];
  for(const [x,z] of mastPos){
    masts.push(new THREE.CylinderGeometry(0.5,1.6,128,8).translate(x,64,z));
    masts.push(new THREE.CylinderGeometry(2.4,2.4,1.4,10).translate(x,128,z));
    const a=new THREE.Vector3(x,128,z), b=new THREE.Vector3(TX,7.2+TH+28,0);
    for(let i=0;i<24;i++){ const t0=i/24, t1=(i+1)/24; const sag=(t)=>-14*4*t*(1-t);
      const p0=a.clone().lerp(b,t0); p0.y+=sag(t0); const p1=a.clone().lerp(b,t1); p1.y+=sag(t1); wirePts.push(p0,p1); }
  }
  add(mergeGeometries(masts), steel);
  const wires = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wirePts), new THREE.LineBasicMaterial({color:0x2a2c2e, transparent:true, opacity:0.6}));
  g.add(wires);
  // tanks (LOX / RP-1 spheres)
  const tanks=[];
  tanks.push(new THREE.SphereGeometry(10,24,16).translate(-120,10,-150));
  tanks.push(new THREE.SphereGeometry(8,24,16).translate(150,8,90));
  tanks.push(new THREE.CylinderGeometry(3,3,30,16).rotateZ(Math.PI/2).translate(-150,3.2,-60));
  tanks.push(new THREE.CylinderGeometry(3,3,30,16).rotateZ(Math.PI/2).translate(-150,3.2,-52));
  add(mergeGeometries(tanks), new THREE.MeshStandardMaterial({color:0xe6e5e0, roughness:0.45, metalness:0.2}));
  // small buildings
  const bld=[];
  bld.push(new THREE.BoxGeometry(30,9,18).translate(-130,4.5,40));
  bld.push(new THREE.BoxGeometry(16,6,12).translate(110,3,-120));
  bld.push(new THREE.BoxGeometry(60,14,34).translate(-380,7,-30));
  add(mergeGeometries(bld), new THREE.MeshStandardMaterial({color:0xb9b5aa, roughness:0.85}));

  // aviation lights
  const lightMat = new THREE.MeshBasicMaterial({ color:new THREE.Color(14,0.6,0.25) });
  const lights=[];
  lights.push(new THREE.SphereGeometry(0.45,8,6).translate(TX,7.2+TH+28.4,0));
  for(const [x,z] of mastPos) lights.push(new THREE.SphereGeometry(0.6,8,6).translate(x,129.2,z));
  const beacon = new THREE.Mesh(mergeGeometries(lights), lightMat); g.add(beacon);

  g.scale.setScalar(0.001);
  return { group:g, armPivot, beacon, lightMat };
}
