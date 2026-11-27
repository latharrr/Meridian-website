import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from './glsl.js';

// ---------- canvas textures ----------
function canvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return [c,c.getContext('2d')]; }
function tex(c, srgb=true, rep=false){ const t=new THREE.CanvasTexture(c); if(srgb) t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;} return t; }
function rand(seed){ let s=seed>>>0; return ()=>((s=Math.imul(s^(s>>>15),2246822507)^Math.imul(s^(s>>>13),3266489909),(s^=s>>>16)>>>0)/4294967296); }

function bodyTexture(kind){
  const [c,x]=canvas(1024,2048); const R=rand(kind==='s1'?7:11);
  x.fillStyle='#ecebe6'; x.fillRect(0,0,1024,2048);
  // subtle panel tone variation
  for(let i=0;i<14;i++){ const y=i*2048/14; x.fillStyle=`rgba(${200+R()*20|0},${200+R()*20|0},${195+R()*20|0},0.18)`; x.fillRect(0,y,1024,2048/14); }
  x.strokeStyle='rgba(120,120,115,0.35)'; x.lineWidth=2;
  for(let i=1;i<14;i++){ const y=i*2048/14; x.beginPath(); x.moveTo(0,y); x.lineTo(1024,y); x.stroke(); }
  x.beginPath(); x.moveTo(512,0); x.lineTo(512,2048); x.stroke();
  // rivet lines
  x.fillStyle='rgba(90,90,90,0.25)'; for(let i=1;i<14;i++){ for(let k=0;k<1024;k+=12) x.fillRect(k, i*2048/14-5, 2, 2); }
  if(kind==='s1'){
    // soot from engines and re-use streaks
    const gr=x.createLinearGradient(0,2048,0,1100); gr.addColorStop(0,'rgba(40,34,28,0.85)'); gr.addColorStop(0.35,'rgba(60,52,44,0.35)'); gr.addColorStop(1,'rgba(60,52,44,0)');
    x.fillStyle=gr; x.fillRect(0,1100,1024,948);
    for(let i=0;i<220;i++){ const px=R()*1024, len=150+R()*700; const g2=x.createLinearGradient(0,2048,0,2048-len); g2.addColorStop(0,`rgba(30,25,20,${0.15+R()*0.25})`); g2.addColorStop(1,'rgba(30,25,20,0)'); x.fillStyle=g2; x.fillRect(px,2048-len,2+R()*7,len); }
    // name, vertical
    x.save(); x.translate(300,1500); x.rotate(-Math.PI/2); x.fillStyle='#16171a'; x.font='600 118px Archivo, Helvetica, Arial, sans-serif'; x.fillText('MERIDIAN',0,0); x.restore();
    x.save(); x.translate(812,1500); x.rotate(-Math.PI/2); x.fillStyle='#16171a'; x.font='600 118px Archivo, Helvetica, Arial, sans-serif'; x.fillText('MERIDIAN',0,0); x.restore();
    // accent band near top
    x.fillStyle='#e8551e'; x.fillRect(0,120,1024,26);
    x.fillStyle='#16171a'; x.font='500 40px Archivo, Helvetica, Arial, sans-serif'; x.fillText('M-1  ·  MISSION 01', 40, 220); x.fillText('M-1  ·  MISSION 01', 552, 220);
  } else {
    x.fillStyle='#16171a'; x.font='500 46px Archivo, Helvetica, Arial, sans-serif'; x.fillText('STAGE 2', 60, 300); x.fillText('STAGE 2', 572, 300);
    x.fillStyle='#e8551e'; x.fillRect(0,1960,1024,22);
  }
  return tex(c);
}
function fairingTexture(){
  const [c,x]=canvas(1024,1024);
  x.fillStyle='#efeee9'; x.fillRect(0,0,1024,1024);
  x.strokeStyle='rgba(110,110,105,0.35)'; x.lineWidth=3; x.beginPath(); x.moveTo(0,1); x.lineTo(1024,1); x.moveTo(512,0); x.lineTo(512,1024); x.stroke();
  x.fillStyle='#e8551e'; x.fillRect(0,760,1024,30);
  x.fillStyle='#16171a'; x.font='600 64px Archivo, Helvetica, Arial, sans-serif';
  x.save(); x.translate(230,700); x.rotate(-Math.PI/2); x.fillText('MERIDIAN',0,0); x.restore();
  x.save(); x.translate(742,700); x.rotate(-Math.PI/2); x.fillText('MERIDIAN',0,0); x.restore();
  return tex(c);
}
function foilTextures(){
  const N=512; const [c,x]=canvas(N,N); const R=rand(3);
  const h=new Float32Array(N*N);
  // crinkled foil height: many random creases
  for(let k=0;k<900;k++){ const x0=R()*N,y0=R()*N,a=R()*Math.PI,l=20+R()*90, w=0.6+R()*1.8, s=(R()-0.5)*2;
    const dx=Math.cos(a), dy=Math.sin(a);
    for(let t=-l;t<l;t+=0.7){ const px=Math.round(x0+dx*t), py=Math.round(y0+dy*t);
      for(let o=-3;o<=3;o++){ const qx=(px+Math.round(-dy*o)+N)%N, qy=(py+Math.round(dx*o)+N)%N; h[qy*N+qx]+=s*Math.exp(-(o*o)/(w*w))*(1-Math.abs(t)/l); } } }
  const img=x.createImageData(N,N), alb=canvas(N,N);
  const aimg=alb[1].createImageData(N,N);
  for(let j=0;j<N;j++) for(let i=0;i<N;i++){
    const gx=h[j*N+(i+1)%N]-h[j*N+(i-1+N)%N], gy=h[((j+1)%N)*N+i]-h[((j-1+N)%N)*N+i];
    const nx=-gx*1.2, ny=-gy*1.2, nz=1, l=Math.hypot(nx,ny,nz);
    const o=(j*N+i)*4; img.data[o]=(nx/l*0.5+0.5)*255; img.data[o+1]=(ny/l*0.5+0.5)*255; img.data[o+2]=(nz/l*0.5+0.5)*255; img.data[o+3]=255;
    const v=0.85+0.15*Math.tanh(h[j*N+i]*0.6);
    aimg.data[o]=226*v; aimg.data[o+1]=172*v; aimg.data[o+2]=82*v; aimg.data[o+3]=255;
  }
  x.putImageData(img,0,0); alb[1].putImageData(aimg,0,0);
  const nt=tex(c,false,true), at=tex(alb[0],true,true);
  nt.repeat.set(2,2); at.repeat.set(2,2);
  return { normal:nt, albedo:at };
}
function solarTexture(){
  const [c,x]=canvas(512,512);
  x.fillStyle='#0b1430'; x.fillRect(0,0,512,512);
  const n=8;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){
    const g=x.createLinearGradient(i*64,j*64,i*64+64,j*64+64); g.addColorStop(0,'#16285a'); g.addColorStop(1,'#0d1a40');
    x.fillStyle=g; x.fillRect(i*64+3,j*64+3,58,58);
    x.strokeStyle='rgba(170,180,200,0.35)'; x.lineWidth=1; for(let k=1;k<4;k++){ x.beginPath(); x.moveTo(i*64+3,j*64+3+k*14.5); x.lineTo(i*64+61,j*64+3+k*14.5); x.stroke(); }
  }
  x.strokeStyle='#b9c0cc'; x.lineWidth=4; x.strokeRect(2,2,508,508);
  return tex(c);
}

// ---------- plume shader ----------
const PLUME_V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uExpand; uniform float uExpPow;
varying float vT; varying float vA; varying vec3 vNv; varying vec3 vVv;
void main(){
  vec3 p = position; float t = -p.y; // 0 at nozzle, 1 at tail
  float rad = mix(1., uExpand, pow(clamp(t,0.,1.), uExpPow));
  p.xz *= rad;
  vT = t; vA = atan(position.z, position.x);
  vec4 mv = modelViewMatrix*vec4(p,1.);
  vNv = normalize(normalMatrix*vec3(normal.x,0.,normal.z));
  vVv = normalize(-mv.xyz);
  gl_Position = projectionMatrix*mv;
  #include <logdepthbuf_vertex>
}`;
const PLUME_F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform float uI; uniform float uTime; uniform float uAtmo; uniform vec3 uCore; uniform vec3 uEdge; uniform float uDiamonds; uniform float uFall;
varying float vT; varying float vA; varying vec3 vNv; varying vec3 vVv;
${NOISE}
void main(){
  #include <logdepthbuf_fragment>
  float t = clamp(vT,0.,1.);
  float facing = abs(dot(vNv, vVv));
  float body = pow(facing, 1.6);
  float n = vnoise3(vec3(vA*2.5, t*7. - uTime*22., uTime*3.))*0.5+0.5;
  float n2 = vnoise3(vec3(vA*6., t*18. - uTime*40., 1.7))*0.5+0.5;
  float fall = pow(1.-t, uFall);
  float dia = 1. + uAtmo*1.6*pow(abs(sin(t*uDiamonds*3.14159)),10.)*(1.-t);
  float I = body*fall*dia*(0.55+0.45*n)*(0.8+0.2*n2)*smoothstep(0.,0.03,t);
  vec3 col = mix(uCore, uEdge, smoothstep(0.0,0.7,t + (1.-facing)*0.3));
  gl_FragColor = vec4(col*I*uI, 1.);
}`;
export function makePlume({ core, edge, expand=1.5, expPow=0.7, fall=1.4, diamonds=6 }){
  const g = new THREE.CylinderGeometry(1,1,1,48,48,true).translate(0,-0.5,0);
  const u = { uI:{value:0}, uTime:{value:0}, uAtmo:{value:1}, uExpand:{value:expand}, uExpPow:{value:expPow}, uCore:{value:new THREE.Color(...core)}, uEdge:{value:new THREE.Color(...edge)}, uDiamonds:{value:diamonds}, uFall:{value:fall} };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader:PLUME_V, fragmentShader:PLUME_F, uniforms:u, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  m.renderOrder = 20; m.frustumCulled=false;
  return { mesh:m, u };
}

function lathe(points, seg=64, phiStart=0, phiLen=Math.PI*2){ return new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)), seg, phiStart, phiLen); }
function bellProfile(r0, r1, h, n=14){ const pts=[]; for(let i=0;i<=n;i++){ const t=i/n; pts.push([r0+(r1-r0)*Math.pow(t,0.65), -h*t]); } return pts; }

// ---------- rocket (metres; y up from base) ----------
export function createRocket(){
  const root = new THREE.Group();          // whole stack frame (base origin)
  const white1 = new THREE.MeshStandardMaterial({ map:bodyTexture('s1'), roughness:0.5, metalness:0.05 });
  const white2 = new THREE.MeshStandardMaterial({ map:bodyTexture('s2'), roughness:0.45, metalness:0.05 });
  const carbon = new THREE.MeshStandardMaterial({ color:0x17181a, roughness:0.55, metalness:0.25 });
  const engineMat = new THREE.MeshStandardMaterial({ color:0x4a4038, roughness:0.38, metalness:0.85, side:THREE.DoubleSide });
  const nozzleIn = new THREE.MeshStandardMaterial({ color:0x1a120d, roughness:0.5, metalness:0.6, emissive:new THREE.Color(1,0.45,0.15), emissiveIntensity:0, side:THREE.DoubleSide });
  const fairMat = new THREE.MeshStandardMaterial({ map:fairingTexture(), roughness:0.42, metalness:0.05, side:THREE.DoubleSide });
  const R=1.85;

  // Stage 1
  const s1 = new THREE.Group(); root.add(s1);
  const tank1 = new THREE.Mesh(new THREE.CylinderGeometry(R,R,39.4,64,1,true).translate(0,2.6+19.7,0), white1); s1.add(tank1);
  const inter = new THREE.Mesh(new THREE.CylinderGeometry(R,R,5.5,64,1,true).translate(0,44.75,0), carbon); s1.add(inter);
  const octaweb = new THREE.Mesh(new THREE.CylinderGeometry(R,R*0.96,1.2,48).translate(0,2.6,0), carbon); s1.add(octaweb);
  const bells=[]; const bellsIn=[];
  const ePos=[[0,0]]; for(let i=0;i<8;i++){ const a=i/8*Math.PI*2; ePos.push([Math.cos(a)*1.25, Math.sin(a)*1.25]); }
  for(const [x,z] of ePos){
    bells.push(lathe(bellProfile(0.28,0.47,1.9),28).translate(x,2.1,z));
    bellsIn.push(lathe(bellProfile(0.27,0.46,1.88),28).translate(x,2.1,z));
  }
  const b1 = new THREE.Mesh(mergeGeometries(bells), engineMat); s1.add(b1);
  const b1i = new THREE.Mesh(mergeGeometries(bellsIn), nozzleIn); s1.add(b1i);
  // landing legs (stowed) and grid fins
  const legs=[], fins=[];
  for(let i=0;i<4;i++){ const a=i/4*Math.PI*2+Math.PI/4;
    legs.push(new THREE.BoxGeometry(0.9,11,0.35).translate(0,9,R+0.12).rotateY(-a));
    legs.push(new THREE.BoxGeometry(1.4,1.2,0.6).translate(0,3.4,R+0.2).rotateY(-a));
    fins.push(new THREE.BoxGeometry(1.5,1.2,0.12).translate(0,41.2,R+0.45).rotateY(-a));
  }
  const legM = new THREE.Mesh(mergeGeometries(legs), carbon); s1.add(legM);
  const finM = new THREE.Mesh(mergeGeometries(fins), engineMat); s1.add(finM);

  // Stage 2 (+ payload) moves as one after separation
  const upper = new THREE.Group(); upper.position.y = 42.5; root.add(upper); // local origin at S2 nozzle exit
  const tank2 = new THREE.Mesh(new THREE.CylinderGeometry(R,R,11.5,64,1,true).translate(0,5+5.75,0), white2); upper.add(tank2);
  const s2dome = new THREE.Mesh(new THREE.CylinderGeometry(R,R,0.3,64).translate(0,5,0), carbon); upper.add(s2dome);
  const mvac = new THREE.Mesh(lathe(bellProfile(0.45,1.25,4.6),48).translate(0,4.6,0), engineMat); upper.add(mvac);
  const mvacIn = new THREE.Mesh(lathe(bellProfile(0.44,1.24,4.58),48).translate(0,4.6,0), nozzleIn); upper.add(mvacIn);
  const adapter = new THREE.Mesh(new THREE.CylinderGeometry(1.2,R,0.8,48).translate(0,16.9,0), carbon); upper.add(adapter);
  // fairing halves (local to upper; base at y=16.5)
  const fp=[[R,0],[2.6,1.2],[2.6,7.2],[2.45,9.2],[2.0,11.2],[1.3,12.6],[0.55,13.4],[0.0,13.6]];
  const fairings=[];
  for(let k=0;k<2;k++){
    const hinge = new THREE.Group(); hinge.position.set(k?2.6:-2.6, 16.5, 0); upper.add(hinge);
    const geo = lathe(fp, 48, k?0:Math.PI, Math.PI).translate(k?-2.6:2.6,0,0);
    const m = new THREE.Mesh(geo, fairMat); m.castShadow=true; hinge.add(m);
    fairings.push(hinge);
  }
  root.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });

  // plumes (attached in metres)
  const p1 = makePlume({ core:[1.0,0.86,0.62], edge:[1.0,0.42,0.12], expand:1.4, expPow:0.6, fall:1.2, diamonds:7 });
  p1.mesh.position.y = 0.2; p1.mesh.scale.set(1.9, 40, 1.9); root.add(p1.mesh);
  const p1b = makePlume({ core:[1.0,0.55,0.2], edge:[0.9,0.25,0.06], expand:2.4, expPow:0.5, fall:1.8, diamonds:0 });
  p1b.mesh.position.y = 0.2; p1b.mesh.scale.set(2.4, 70, 2.4); root.add(p1b.mesh);
  const p2 = makePlume({ core:[1.0,0.78,0.55], edge:[0.55,0.35,0.75], expand:7, expPow:0.45, fall:1.6, diamonds:0 });
  p2.mesh.scale.set(1.2, 90, 1.2); upper.add(p2.mesh);
  const flameLight = new THREE.PointLight(0xff8a3a, 0, 0.4, 1.4); flameLight.position.y = -6; root.add(flameLight);

  root.scale.setScalar(0.001);
  // separate holders so separated parts can have their own transforms
  return { root, s1, upper, fairings, plumes:[p1,p1b,p2], nozzleIn, flameLight };
}

// ---------- spacecraft (metres; forward +z) ----------
export function createShip(){
  const root = new THREE.Group();
  const foil = foilTextures();
  const gold = new THREE.MeshStandardMaterial({ map:foil.albedo, normalMap:foil.normal, normalScale:new THREE.Vector2(0.9,0.9), metalness:1.0, roughness:0.28 });
  const silverFoil = new THREE.MeshStandardMaterial({ color:0xe4e2dc, normalMap:foil.normal, normalScale:new THREE.Vector2(0.5,0.5), metalness:0.0, roughness:0.72 });
  const white = new THREE.MeshStandardMaterial({ color:0xe9e8e3, roughness:0.5, metalness:0.05 });
  const dark = new THREE.MeshStandardMaterial({ color:0x23252a, roughness:0.5, metalness:0.5 });
  const metal = new THREE.MeshStandardMaterial({ color:0x8c8f95, roughness:0.35, metalness:0.9 });
  const panel = new THREE.MeshStandardMaterial({ map:solarTexture(), roughness:0.78, metalness:0.05, side:THREE.DoubleSide });
  const panelBack = new THREE.MeshStandardMaterial({ color:0x4a4e55, roughness:0.95, metalness:0.0 });
  const add=(geo,mat,parent=root)=>{ const m=new THREE.Mesh(geo,mat); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m; };
  const Z=(g)=>g.rotateX(Math.PI/2);

  add(Z(new THREE.CylinderGeometry(1.3,1.3,2.0,8)).translate(0,0,-3.2), gold);
  add(Z(new THREE.CylinderGeometry(1.5,1.5,4.6,8)).translate(0,0,0.1), silverFoil);
  // white radiator panels on hull sides
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/8; add(new THREE.BoxGeometry(1.0,0.04,3.4).translate(0,1.42,0.1).rotateZ(a), white); }
  add(Z(new THREE.CylinderGeometry(1.6,1.6,0.4,32)).translate(0,0,2.6), dark);
  add(Z(new THREE.CylinderGeometry(0.9,1.3,0.6,8)).translate(0,0,-4.5), dark);
  // engine
  add(lathe(bellProfile(0.22,0.85,1.9),36).rotateX(-Math.PI/2).translate(0,0,-4.8), metal);
  const engineGlow = add(new THREE.CircleGeometry(0.8,32).rotateY(Math.PI).translate(0,0,-6.65), new THREE.MeshBasicMaterial({ color:new THREE.Color(0.6,0.8,1).multiplyScalar(0), side:THREE.DoubleSide }));
  // high gain antenna (faces forward)
  const dishPts=[]; for(let i=0;i<=20;i++){ const r=i/20*2.1; dishPts.push(new THREE.Vector2(r, r*r*0.12)); }
  add(new THREE.LatheGeometry(dishPts,64).rotateX(Math.PI/2).translate(0,0,2.9), white).material = new THREE.MeshStandardMaterial({ color:0xf2f1ec, roughness:0.55, metalness:0.05, side:THREE.DoubleSide });
  add(Z(new THREE.CylinderGeometry(0.16,0.22,1.4,12)).translate(0,0,4.1), dark);
  for(let i=0;i<3;i++){ const a=i/3*Math.PI*2; const g=new THREE.CylinderGeometry(0.04,0.04,2.2,6); g.rotateX(Math.PI/2); g.rotateY(Math.atan2(2.1,1.6)*0); const s=new THREE.Mesh(g,metal); s.position.set(Math.cos(a)*1.0,Math.sin(a)*1.0,3.9); s.lookAt(0,0,4.8); root.add(s); }
  // RCS thruster blocks
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4; add(new THREE.BoxGeometry(0.35,0.35,0.5).translate(0,1.55,-2.6).rotateZ(a), dark); }

  // solar wings (deployable): pivot groups at hull
  const wings=[];
  for(const s of [-1,1]){
    const pivot = new THREE.Group(); pivot.position.set(1.5*s, 0, -0.6); root.add(pivot);
    const yoke = add(new THREE.BoxGeometry(2.0,0.14,0.14).translate(1.0*s,0,0), metal, pivot);
    const arr = new THREE.Group(); arr.position.x = 2.0*s; pivot.add(arr);
    const panels=[];
    for(let k=0;k<4;k++){
      const p = new THREE.Group(); p.position.x = (k*2.9+1.45)*s; arr.add(p);
      add(new THREE.BoxGeometry(2.8,0.05,2.4), panel, p);
      add(new THREE.BoxGeometry(2.8,0.02,2.4).translate(0,-0.04,0), panelBack, p);
      panels.push(p);
    }
    wings.push({ pivot, arr, panels, s });
  }
  // RTG + magnetometer booms (deployable)
  const rtgBoom = new THREE.Group(); rtgBoom.position.set(0,-1.4,-1.8); root.add(rtgBoom);
  add(new THREE.CylinderGeometry(0.06,0.06,4,6).translate(0,-2,0), metal, rtgBoom);
  const rtg = new THREE.Group(); rtg.position.y=-4.3; rtgBoom.add(rtg);
  add(new THREE.CylinderGeometry(0.3,0.3,1.2,16), dark, rtg);
  for(let i=0;i<8;i++){ const f=new THREE.BoxGeometry(0.02,1.1,0.32).translate(0,0,0.42); f.rotateY(i/8*Math.PI*2); add(f,dark,rtg); }
  rtgBoom.rotation.x = 0.5;
  const magBoom = new THREE.Group(); magBoom.position.set(0,1.4,-1.2); root.add(magBoom);
  add(new THREE.CylinderGeometry(0.03,0.03,8,5).translate(0,4,0), metal, magBoom);
  add(new THREE.BoxGeometry(0.25,0.25,0.25).translate(0,8,0), white, magBoom);
  magBoom.rotation.x = -0.6; magBoom.rotation.z = 0.3;
  // nav lights
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6), new THREE.MeshBasicMaterial({ color:new THREE.Color(9,0.4,0.3) }));
  const navG = new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6), new THREE.MeshBasicMaterial({ color:new THREE.Color(0.3,9,0.6) }));
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.06,8,6), new THREE.MeshBasicMaterial({ color:new THREE.Color(12,12,12) }));
  root.add(navR, navG, strobe);
  // engine plume (blue-white)
  const plume = makePlume({ core:[0.85,0.92,1.0], edge:[0.25,0.45,1.0], expand:3.2, expPow:0.5, fall:2.0, diamonds:0 });
  plume.mesh.rotation.x = Math.PI/2; plume.mesh.position.z = -6.6; plume.mesh.scale.set(0.8,26,0.8); root.add(plume.mesh);
  plume.u.uAtmo.value = 0;

  root.scale.setScalar(0.001);
  return { root, wings, rtgBoom, magBoom, navR, navG, strobe, plume, engineGlow };
}

// deploy helpers (0..1)
export function setShipDeploy(ship, wing, booms){
  const e = wing*wing*(3-2*wing);
  for(const w of ship.wings){
    // accordion: panels fold flat over the hull side when stowed
    w.pivot.rotation.z = (1-e)*(-Math.PI/2)*w.s*(-1);
    w.arr.scale.x = 0.04 + 0.96*e;
    w.arr.visible = true;
    w.panels.forEach((p,k)=>{ p.rotation.x = (1-e)*(k%2?0.9:-0.9); });
  }
  const b = booms*booms*(3-2*booms);
  ship.rtgBoom.scale.setScalar(Math.max(0.001,b)); ship.magBoom.scale.setScalar(Math.max(0.001,b));
  // nav light positions follow wing tips
  const tip = 2.0 + 11.6*(0.04+0.96*e);
  ship.navR.position.set(-1.5-tip*(e), 0.1, -0.6); ship.navG.position.set(1.5+tip*e, 0.1, -0.6);
  ship.strobe.position.set(0,1.62,1.2);
}
