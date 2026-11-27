import * as THREE from 'three';
import { createEarth, createPad } from './earth.js';
import { createRocket, createShip, setShipDeploy } from './rocket.js';
import { createSmoke } from './smoke.js';
import { createSky, createSun, createDots, createStreaks } from './sky.js';
import { createPlanet } from './planets.js';
import { Pipeline } from './post.js';
import { Sound } from './audio.js';
import { RE, AU, CKMS, E, UP, SOUTH, BODY, sstep, buildWorld, buildStations, launchPos, launchDir, launchAlt,
  missionTimeT, missionMET, missionSpeed, quatLook, camQuat, blendRel, transitS, bezier, controlPoint } from './mission.js';

const POOL=[]; let poolI=0, pooling=false;
const V=(x=0,y=0,z=0)=>{ if(!pooling) return new THREE.Vector3(x,y,z); let v=POOL[poolI]; if(!v) v=POOL[poolI]=new THREE.Vector3(); poolI++; return v.set(x,y,z); };
const Q=()=>new THREE.Quaternion();
const _eul=new THREE.Euler(), _dawnA=new THREE.Color(1.0,0.72,0.5), _dawnB=new THREE.Color(1,0.97,0.93), _vZero=new THREE.Vector3();
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
const $=(id)=>document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- chapters ----------------
const CH = [
  { id:'top', kind:'hero', m:[0,1], h:135, nav:'Launch', eyebrow:'Mission 01 · Launch window open', title:'From the launch pad to the edge of the Solar System.', body:'One rocket, seven worlds, six billion kilometres. Scroll to fly. Every planet is placed where it is in the sky today.', ctas:true },
  { id:'liftoff', kind:'hold', m:[1,2], h:170, eyebrow:'T−3 s to T+24 s', title:'Ignition. Liftoff.', body:'Nine engines light in sequence and push 7,600 kN against the pad. The clamps let go only when all nine are running clean.' },
  { id:'maxq', kind:'hold', m:[2,2.55], h:125, eyebrow:'T+72 s · 11.5 km', title:'Max Q', body:'The moment the air pushes hardest on the rocket. The engines throttle down to get through it, then come back up.' },
  { id:'staging', kind:'hold', m:[2.55,3], h:125, eyebrow:'T+155 s · 62 km', title:'Stage separation', body:'The first stage shuts down and falls away. One engine, built for vacuum, carries the rest of the rocket onward.' },
  { id:'fairing', kind:'hold', m:[3,4], h:170, eyebrow:'T+200 s · 104 km', title:'The nose opens', body:'Above the thick air, the fairing splits in two and drops away. The spacecraft sees the sky for the first time.' },
  { id:'orbit', kind:'hold', m:[4,5], h:200, nav:'Orbit', eyebrow:'T+9 min · 200 km', title:'In orbit', body:'7.8 km/s, sideways: fast enough to fall around the planet instead of back onto it, once every 88 minutes. Solar wings out, then the spacecraft leaves the rocket behind.' },
  { id:'c-moon', kind:'cruise', m:[5,6], h:110, cap:'Leaving Earth · 3 days to the Moon' },
  { id:'moon', kind:'hold', m:[6,7], h:165, nav:'Moon', eyebrow:'Stop 1', title:'The Moon', body:'About 384,400 km from Earth. Light from here gets home in 1.3 seconds. The dark patches are old lava plains; the rest is crater on crater.', facts:[['3,474 km','across'],['29.5 days','one day'],['1.62 m/s²','gravity']] },
  { id:'c-mars', kind:'cruise', m:[7,8], h:110, cap:'Seven months across the inner Solar System' },
  { id:'mars', kind:'hold', m:[8,9], h:165, nav:'Mars', eyebrow:'Stop 2', title:'Mars', body:'Half as wide as Earth and red with iron-rich dust, with caps of water ice and frozen carbon dioxide. Its great canyon would reach most of the way across the United States.', facts:[['6,779 km','across'],['24 h 37 min','one day'],['3.71 m/s²','gravity']] },
  { id:'c-jup', kind:'cruise', m:[9,10], h:110, cap:'Through the asteroid belt · 14 months' },
  { id:'jupiter', kind:'hold', m:[10,11], h:165, nav:'Jupiter', eyebrow:'Stop 3', title:'Jupiter', body:'More than 1,300 Earths would fit inside. The Great Red Spot is a storm wider than our whole planet, watched for well over 150 years.', facts:[['139,820 km','across'],['9 h 56 min','one day'],['24.79 m/s²','gravity']] },
  { id:'c-sat', kind:'cruise', m:[11,12], h:110, cap:"Jupiter's gravity flings us onward · 2.3 years" },
  { id:'saturn', kind:'hold', m:[12,13], h:165, nav:'Saturn', eyebrow:'Stop 4', title:'Saturn', body:'Its rings span about 270,000 km, yet most of them are only around ten metres thick: ice, from dust grains to blocks the size of houses.', facts:[['116,460 km','across'],['10 h 33 min','one day'],['10.44 m/s²','gravity']] },
  { id:'c-ura', kind:'cruise', m:[13,14], h:110, cap:'4.4 years of quiet' },
  { id:'uranus', kind:'hold', m:[14,15], h:165, nav:'Uranus', eyebrow:'Stop 5', title:'Uranus', body:'Tipped over at 98°, it rolls around the Sun on its side. Each pole gets about 42 years of daylight, then 42 years of night.', facts:[['50,724 km','across'],['17 h 14 min','one day'],['8.87 m/s²','gravity']] },
  { id:'c-nep', kind:'cruise', m:[15,16], h:110, cap:'Another 3.5 years, out to 4.5 billion km from the Sun' },
  { id:'neptune', kind:'hold', m:[16,17], h:165, nav:'Neptune', eyebrow:'Stop 6', title:'Neptune', body:'The windiest place we know of, with gusts up to about 2,100 km/h. Sunlight here is roughly 900 times dimmer than at Earth.', facts:[['49,244 km','across'],['16 h 6 min','one day'],['11.15 m/s²','gravity']] },
  { id:'c-home', kind:'cruise', m:[17,18], h:110, cap:'Climbing out of the plane of the planets' },
  { id:'home', kind:'hold', m:[18,19], h:170, nav:'Home', eyebrow:'40 times farther from the Sun than Earth', title:'Look back', body:'From out here the Sun is just the brightest star. Earth is a single pale point of light beside it, smaller than a pixel.' },
  { id:'end', kind:'end', m:[19,19], h:110, title:'Fly it again', body:'Every distance, size and planet position on this flight is real, and the planets sit where they are today. The rocket, the spacecraft and the timeline are invented; speeds and mission times are modelled.' },
];
const page = $('page');
page.innerHTML = CH.map((c,i)=>{
  if(c.kind==='cruise') return `<section class="ch cruise" id="${c.id}" style="height:${c.h}vh"><div class="copy"><div><span class="cap">${c.cap}</span></div></div></section>`;
  const facts = c.facts ? `<div class="facts">${c.facts.map(f=>`<div><b>${f[0]}</b><span>${f[1]}</span></div>`).join('')}</div>` : '';
  const ctas = c.ctas ? `<div class="ctas"><button class="btn solid" id="go">Start the launch</button><button class="btn" id="ov-open2">See the whole system</button></div>`
    : c.kind==='end' ? `<div class="ctas"><button class="btn solid" id="again">Back to the pad</button><button class="btn" id="ov-open3">See the whole system</button></div><p class="notes">Planet positions use mean orbital elements for today's date. Sizes and distances are to scale; the scroll timeline is not. Speed, gravity and temperature readouts are modelled from simple physics, not flight data. Planet, Moon, Earth day, night and cloud maps and the Milky Way panorama: <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>, CC BY 4.0. Earth normal and ocean maps: three.js examples.</p>` : '';
  const Hd = i===0?'h1':'h2';
  return `<section class="ch ${c.kind}" id="${c.id}" style="height:${c.h}vh"><div class="copy"><div><p class="eyebrow">${c.eyebrow?`<i></i>${c.eyebrow}`:''}</p><${Hd}>${c.title}</${Hd}><p class="body">${c.body}</p>${facts}${ctas}</div></div></section>`;
}).join('');
$('chapters').innerHTML = CH.filter(c=>c.nav).map(c=>`<a href="#${c.id}" data-id="${c.id}">${c.nav}</a>`).join('');
const rail = $('rail');
rail.insertAdjacentHTML('beforeend', CH.filter(c=>c.nav).map(c=>`<button data-id="${c.id}" aria-label="Go to ${c.nav}"><span>${c.nav}</span></button>`).join(''));
const secEls = CH.map(c=>document.getElementById(c.id));
const copyEls = secEls.map(s=>s.querySelector('.copy>div'));
let layout = [];
function measure(){ layout = secEls.map(el=>({ top:el.offsetTop, h:el.offsetHeight })); placeRail(); }
const M_MAX = 19;
function mFromScroll(y){
  for(let i=0;i<CH.length;i++){ const L=layout[i]; if(y < L.top+L.h || i===CH.length-1){ const t=clamp((y-L.top)/L.h); return lerp(CH[i].m[0], CH[i].m[1], t); } }
  return M_MAX;
}
function scrollForM(mt){
  for(let i=0;i<CH.length;i++){ const [a,b]=CH[i].m; if(mt<=b && b>a){ return layout[i].top + layout[i].h*clamp((mt-a)/(b-a)); } }
  return document.documentElement.scrollHeight;
}
function goTo(id){ const i=CH.findIndex(c=>c.id===id); if(i<0) return; const c=CH[i]; const y = c.kind==='hero' ? 0 : layout[i].top + layout[i].h*(c.kind==='hold'?0.32:0.5); stopAuto(); window.scrollTo({top:y, behavior:'instant'}); }
function placeRail(){
  const total = M_MAX;
  rail.querySelectorAll('button').forEach(b=>{ const c=CH.find(x=>x.id===b.dataset.id); b.style.left = (c.m[0]/total*100)+'%'; b.dataset.m = c.m[0]; });
}
document.addEventListener('click', e=>{
  const a = e.target.closest('[data-id]');
  if(a && (a.closest('#chapters')||a.closest('#rail'))){ e.preventDefault(); goTo(a.dataset.id); }
});

// ---------------- renderer ----------------
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias:false, logarithmicDepthBuffer:true, powerPreference:'high-performance', alpha:false });
  if(!renderer.capabilities.isWebGL2) throw new Error('webgl2');
} catch(err){ $('nogl').style.display='flex'; $('loader').classList.add('gone'); throw err; }
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000,1);
const mobileNarrow = ()=>innerWidth<700 || innerHeight>innerWidth;
const mobile = matchMedia('(max-width: 700px)').matches || /Mobi|Android/i.test(navigator.userAgent);
let dpr = Math.min(window.devicePixelRatio||1, mobile?1.25:1.5);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth/innerHeight, 0.0004, 1e11);
scene.add(camera);
const pipe = new Pipeline(renderer);

// ---------------- world ----------------
const now = Date.now();
const W = buildWorld(now);
const ST = buildStations(W);
$('t-date').textContent = `Planets placed where they are on ${new Date(now).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}.`;

// galactic frame: tilted ~60 deg from the ecliptic
const gN = W.nE.clone().applyAxisAngle(W.u, 1.05).normalize();
const gC = W.v.clone().addScaledVector(gN, -W.v.dot(gN)).normalize().applyAxisAngle(gN, 0.6);
const sky = createSky(gN, gC); scene.add(sky.group);
const sun = createSun(); scene.add(sun.disc, sun.glow);
const earth = createEarth(); scene.add(earth.group, earth.cap);
const pad = createPad(); scene.add(pad.group);
const rocket = createRocket(); scene.add(rocket.root);
const ship = createShip(); scene.add(ship.root);
const smoke = createSmoke(); scene.add(smoke.points);
const streaks = createStreaks(); scene.add(streaks.lines);
const P = {};
for(const k of ['moon','mars','jupiter','saturn','uranus','neptune']){
  const b = BODY[k]; const pl = createPlanet(k, b.R, k==='moon'||k==='mars'?1:1-b.f);
  pl.group.quaternion.setFromUnitVectors(UP, W.axes[k]); pl.inv = pl.group.quaternion.clone().invert();
  scene.add(pl.group); P[k]=pl;
}
const DOTS = ['earth','moon','mars','jupiter','saturn','uranus','neptune'];
const dots = createDots([
  {color:[0.45,0.65,1.0],R:RE,b:1.5},{color:[0.85,0.85,0.85],R:1737,b:0.5},{color:[1,0.55,0.35],R:3390,b:0.9},{color:[1,0.92,0.8],R:71492,b:1.5},
  {color:[1,0.9,0.7],R:60268,b:1.2},{color:[0.7,0.9,1],R:25559,b:0.8},{color:[0.5,0.65,1],R:24764,b:0.8}]);
scene.add(dots.points);

// lights
const sunLight = new THREE.DirectionalLight(0xffffff, 2.6);
sunLight.castShadow = true; sunLight.shadow.mapSize.set(mobile?1024:2048, mobile?1024:2048);
sunLight.shadow.bias = -0.00015; sunLight.shadow.normalBias = 0.0004;
Object.assign(sunLight.shadow.camera, { near:0.005, far:1.5 });
scene.add(sunLight, sunLight.target);
const fill = new THREE.DirectionalLight(0xffffff, 0); scene.add(fill, fill.target);
const hemi = new THREE.HemisphereLight(0x9fb6d8, 0x5b4a3a, 0.8); scene.add(hemi);

// environment maps for metals
const pmrem = new THREE.PMREMGenerator(renderer);
function envFrom(top, horizon, bottom, sunCol){
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ side:THREE.BackSide, uniforms:{ a:{value:new THREE.Color(top)}, b:{value:new THREE.Color(horizon)}, c:{value:new THREE.Color(bottom)}, sd:{value:W.sunDir.clone()}, sc:{value:new THREE.Color(...sunCol)} },
    vertexShader:'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'uniform vec3 a,b,c,sc,sd; varying vec3 d; void main(){ float y=d.y; vec3 col = y>0. ? mix(b,a,pow(y,0.5)) : mix(b,c,pow(-y,0.4)); col += sc*pow(max(dot(normalize(d),sd),0.),400.)*40. + sc*pow(max(dot(normalize(d),sd),0.),8.)*0.4; gl_FragColor=vec4(col,1.); }' });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16), m));
  return pmrem.fromScene(s, 0, 0.1, 100).texture;
}
const envPad = envFrom(0x3c5f9a, 0xb7a89a, 0x2b2720, [1,0.75,0.5]);
const envSpace = envFrom(0x000000, 0x05070a, 0x030303, [0,0,0]);
const envEarth = envFrom(0x000000, 0x223349, 0x183a66, [0,0,0]);
scene.environment = envPad;

// ---------------- mission state ----------------
const S = {
  T:0, cam:V(), tgt:V(), up:V(0,1,0), fov:40, shakeA:0,
  stackPos:V(), stackQ:Q(), f:V(), b:V(), showStack:true,
  s1Sep:false, s1Rel:V(), s1Ang:0, fairOpen:0, fairDt:0,
  shipPos:V(), shipQ:Q(), wings:0, booms:0, engine:0, shipAttached:true,
  plume1:0, plume2:0, subject:V(), phase:'launch', station:null, transit:null, u:0, cruiseV:0, flight:V(), alt:0,
};
const _v1=V(), _v2=V(), _v3=V(), _q1=Q(), _q2=Q();
const RX = new THREE.Quaternion().setFromAxisAngle(V(1,0,0), -Math.PI/2);
const SHIP_ATTACH = 0.0425+0.02365;

function groundCam(m, out){
  const a = (135 - 7*clamp(m,0,1.12))*Math.PI/180, R = 0.158;
  return out.set(R*Math.cos(a), 0.0046 + 0.003*(1-clamp(m,0,1)), R*Math.sin(a));
}
function launchState(m, s){
  const T = missionTimeT(m); s.T=T;
  launchPos(T, s.stackPos); launchDir(T, s.f);
  s.stackQ.setFromUnitVectors(UP, s.f);
  s.b.set(-s.f.y, s.f.x, 0).normalize();
  s.alt = launchAlt(T);
  // stage 1
  const d1 = T-158; s.s1Sep = d1>0;
  if(s.s1Sep){ s.s1Rel.copy(s.f).multiplyScalar(-0.0058*d1*d1).addScaledVector(s.b, -0.0005*d1); s.s1Ang = d1*0.035; }
  // fairing
  s.fairDt = T-200; s.fairOpen = clamp(s.fairDt/14);
  // engines
  s.plume1 = T<-3 ? 0 : T<0 ? 0.25+0.75*sstep(-3,0,T) : T<152 ? 1 : T<155 ? 1-sstep(152,155,T) : 0;
  if(T>58 && T<82) s.plume1 *= 0.78 + 0.22*Math.abs((T-70)/12); // throttle bucket for max Q
  s.plume2 = T<162 ? 0 : T<520 ? sstep(162,164,T)*(1-sstep(517,520,T)) : 0;
  // payload
  s.wings = sstep(4.12, 4.45, m); s.booms = sstep(4.45, 4.62, m);
  s.shipPos.copy(s.stackPos).addScaledVector(s.f, SHIP_ATTACH);
  s.shipQ.copy(s.stackQ).multiply(RX);
  s.shipAttached = m<4.85;
  s.engine = 0;
  if(!s.shipAttached){
    const dt = (m-4.85)/0.15*25;
    s.shipPos.addScaledVector(s.f, 0.0004*dt*dt);
    s.stackPos.addScaledVector(s.f, -0.00012*dt*dt).addScaledVector(s.b, -0.00025*dt);
    s.engine = sstep(4.93, 4.97, m);
  }
  s.showStack = true;
  // camera
  const G = groundCam(m, _v1);
  const rel = _v2.copy(G).sub(s.stackPos);
  const tgt = _v3;
  const center = V().copy(s.stackPos).addScaledVector(s.f, 0.034);
  // hero target: rocket offset right of centre
  const right = V().crossVectors(V().subVectors(center,G).normalize(), UP).normalize();
  const heroT = V(0,0.034+PAD,0).addScaledVector(right, -0.03);
  tgt.copy(heroT).lerp(center, sstep(1.12, 1.4, m));
  let fov = lerp(40, 13, sstep(0.05, 1.7, s.alt));
  const r = SOUTH;
  const keys = [
    { s:2.38, bl:0.38, rel:V().addScaledVector(s.f,-0.08).addScaledVector(s.b,0.045).addScaledVector(r,0.05), t:V().copy(s.stackPos).addScaledVector(s.f,0.03).addScaledVector(s.b,-0.028), fov:48 },
    { s:2.98, bl:0.16, rel:V().addScaledVector(s.f,-0.035).addScaledVector(s.b,0.024).addScaledVector(r,0.078), t:V().copy(s.stackPos).addScaledVector(s.f,0.012), fov:44 },
    { s:3.12, bl:0.14, rel:V().addScaledVector(s.f,0.012).addScaledVector(s.b,0.03).addScaledVector(r,0.072), t:V().copy(s.stackPos).addScaledVector(s.f,0.058), fov:42 },
    { s:3.95, bl:0.22, rel:V().addScaledVector(s.f,-0.055).addScaledVector(s.b,0.022).addScaledVector(r,0.032), t:V().copy(s.stackPos).addScaledVector(s.f,0.052), fov:48 },
    { s:4.16, bl:0.16, rel:V().copy(s.shipPos).sub(s.stackPos).addScaledVector(s.f,-0.05).addScaledVector(s.b,0.015).addScaledVector(r,0.034), t:V().copy(s.shipPos).addScaledVector(s.b,-0.0025), fov:50 },
  ];
  for(const k of keys){ const t = sstep(k.s-k.bl, k.s, m); if(t<=0) continue; blendRel(rel, k.rel, t, rel); tgt.lerp(k.t, t); fov = lerp(fov, k.fov, t); }
  s.cam.copy(s.stackPos).add(rel);
  s.tgt.copy(tgt); s.fov = fov;
  s.up.copy(UP).lerp(s.b, sstep(2.0,2.5,m)).normalize();
  // shake
  s.shakeA = 0.006*sstep(0.98,1.12,m)*(1-sstep(1.5,2.1,m)) + 0.0025*sstep(2.2,2.32,m)*(1-sstep(2.4,2.55,m));
  s.subject.copy(m<4.1 ? center : s.shipPos);
  s.frameX = 0.13*sstep(1.12,1.5,m)*(1-sstep(2.6,2.9,m)) + 0.05*sstep(2.6,2.9,m);
  s.phase='launch';
}
const PAD = 0.0072;

// station helpers
function basis(f){ const b=V().copy(W.nE).addScaledVector(f, -W.nE.dot(f)).normalize(); const r=V().crossVectors(f,b); return {b,r}; }
function holdRel(st, u, out){
  const {b,r} = basis(st.aim);
  out.copy(st.aim).multiplyScalar(-0.034).addScaledVector(b,0.0085).addScaledVector(r,0.0075);
  return out.applyAxisAngle(b, (u-0.5)*0.36);
}
// earth departure station from the launch state at m=5
{ const s={...S, cam:V(), tgt:V(), up:V(), stackPos:V(), stackQ:Q(), f:V(), b:V(), s1Rel:V(), shipPos:V(), shipQ:Q(), subject:V()}; launchState(5, s);
  ST[0].end = s.shipPos.clone(); ST[0].aim = s.f.clone(); ST[0].relEnd = s.cam.clone().sub(s.shipPos); ST[0].shipQ = s.shipQ.clone(); ST[0].body = E.clone();
  ST[0].up = s.up.clone(); ST[0].tgtRel = s.tgt.clone().sub(s.shipPos); ST[0].fov = s.fov; }
for(let i=1;i<ST.length;i++){ const st=ST[i]; st.relStart = holdRel(st,0,V()); st.relEnd = holdRel(st,1,V()); st.q = quatLook(st.aim, W.nE);
  st.up = basis(st.aim).b; st.tgtRel = st.aim.clone().multiplyScalar(0.03); st.fov = 42; }
ST[0].q = quatLook(ST[0].aim, W.nE);
const TR = [];
for(let i=0;i<ST.length-1;i++){
  const A=ST[i], B=ST[i+1];
  const p0=A.end, p2=B.start, p1 = i===0 ? p0.clone().addScaledVector(A.aim, p0.distanceTo(p2)*0.45) : controlPoint(p0,p2,W.SUN);
  const L = p0.distanceTo(p1)+p1.distanceTo(p2);
  const mid = bezier(p0,p1,p2,0.5);
  const dirMid = bezier(p0,p1,p2,0.52).sub(bezier(p0,p1,p2,0.48)).normalize();
  TR.push({ A, B, p0, p1, p2, L, qMid:quatLook(dirMid, W.nE), dA: i===0?40:A.R*0.25, dB:B.R*0.25, mid });
}

function spaceState(m, s){
  const k = m-5; const seg = Math.min(Math.floor(k), 13); const u = clamp(k-seg);
  s.T = missionTimeT(4.99); s.showStack=false; s.shipAttached=false; s.wings=1; s.booms=1; s.plume1=0; s.plume2=0; s.s1Sep=true; s.fairOpen=1; s.fairDt=99;
  s.u = u;
  if(seg%2===0){ // transit
    const tr = TR[seg/2]; s.phase='transit'; s.transit=tr; s.station=tr.B;
    const sp = transitS(u, tr.L, tr.dA, tr.dB);
    bezier(tr.p0,tr.p1,tr.p2,sp,s.shipPos);
    // orientation
    if(u<0.25) s.shipQ.slerpQuaternions(tr.A.q, tr.qMid, sstep(0.02,0.25,u));
    else if(u>0.72) s.shipQ.slerpQuaternions(tr.qMid, tr.B.q, sstep(0.72,0.98,u));
    else s.shipQ.copy(tr.qMid);
    const f = _v1.set(0,0,1).applyQuaternion(s.shipQ);
    const {b,r} = basis(f);
    const cruise = V().addScaledVector(f,-0.042).addScaledVector(b,0.01).addScaledVector(r,0.009);
    const bump = sstep(0.02,0.2,u)*(1-sstep(0.34,0.6,u));
    const away = V().copy(s.shipPos).sub(tr.A.body).normalize();
    const back = V().addScaledVector(away,0.05).addScaledVector(b,0.012).addScaledVector(r,0.014);
    blendRel(cruise, back, bump, cruise);
    const rel = V();
    if(seg===0){ // leaving Earth: look back past the ship at the planet
      const rd = V().copy(s.shipPos).sub(E).normalize();
      const dep = V().addScaledVector(rd,0.03).addScaledVector(f,-0.014).addScaledVector(r,0.012);
      const ea=sstep(0.0,0.12,u), eb=sstep(0.42,0.62,u);
      blendRel(tr.A.relEnd, dep, ea, rel); blendRel(rel, cruise, eb, rel);
      if(u>0.84) blendRel(rel, tr.B.relStart, sstep(0.84,1,u), rel);
      s.cam.copy(s.shipPos).add(rel);
      s.tgt.copy(s.shipPos).add(_v2.copy(tr.A.tgtRel).lerp(V(), ea).lerp(V().copy(f).multiplyScalar(0.03), eb).lerp(tr.B.tgtRel, sstep(0.84,1,u)));
      s.up.copy(tr.A.up).lerp(f, ea).lerp(b, eb).lerp(tr.B.up, sstep(0.84,1,u)).normalize();
      s.fov = lerp(tr.A.fov, 46, ea) + 8*Math.sin(Math.PI*u);
    } else {
    if(u<0.16) blendRel(tr.A.relEnd, cruise, sstep(0,0.16,u), rel);
    else if(u>0.84) blendRel(cruise, tr.B.relStart, sstep(0.84,1,u), rel);
    else rel.copy(cruise);
    s.cam.copy(s.shipPos).add(rel);
    const e0 = sstep(0,0.16,u), e1 = sstep(0.84,1,u);
    const tr0 = _v2.copy(f).multiplyScalar(0.03*(1-bump));
    tr0.lerp(tr.A.tgtRel, 1-e0).lerp(tr.B.tgtRel, e1);
    s.tgt.copy(s.shipPos).add(tr0);
    s.up.copy(b).lerp(tr.A.up, 1-e0).lerp(tr.B.up, e1).normalize();
    s.fov = lerp(tr.A.fov, 42, sstep(0,0.3,u)) + 12*Math.sin(Math.PI*u);
    }
    s.engine = seg===0 ? 1-sstep(0.12,0.3,u) : sstep(0.02,0.06,u)*(1-sstep(0.22,0.32,u));
    s.cruiseV = Math.pow(Math.sin(Math.PI*u), 0.7); s.frameX = lerp(0.08, 0.04, Math.sin(Math.PI*u));
    s.flight.copy(bezier(tr.p0,tr.p1,tr.p2,Math.min(1,sp+0.001))).sub(bezier(tr.p0,tr.p1,tr.p2,Math.max(0,sp-0.001))).normalize();
  } else { // hold
    const st = ST[(seg+1)/2]; s.phase='hold'; s.station=st; s.transit=null;
    s.shipPos.copy(st.start).lerp(st.end, u);
    s.shipQ.copy(st.q);
    const {b} = basis(st.aim);
    holdRel(st, u, _v2);
    s.cam.copy(s.shipPos).add(_v2);
    s.tgt.copy(s.shipPos).addScaledVector(st.aim, 0.03);
    s.up.copy(b);
    s.fov = 42; s.engine = 0; s.cruiseV = 0; s.flight.copy(st.aim); s.frameX = 0.08;
  }
  s.subject.copy(s.shipPos);
  s.shakeA = 0;
  s.alt = s.shipPos.distanceTo(E)-RE;
}
function evaluate(m, s){ if(m<5) launchState(m,s); else spaceState(Math.min(m,M_MAX-1e-6), s); }

// ---------------- input ----------------
let mT=0, mC=0, lastM=0, mVel=0, mSpd=0, frameEma=1/60, resTimer=0, resScale=1;
let drag={on:false,x:0,y:0,yaw:0,pitch:0,vy:0,vp:0};
canvas.addEventListener('pointerdown', e=>{ if(e.pointerType==='touch') return; drag.on=true; drag.x=e.clientX; drag.y=e.clientY; canvas.setPointerCapture(e.pointerId); drag.used=true; });
canvas.addEventListener('pointermove', e=>{ if(!drag.on) return; drag.yaw -= (e.clientX-drag.x)*0.005; drag.pitch -= (e.clientY-drag.y)*0.004; drag.pitch=clamp(drag.pitch,-1.1,1.1); drag.x=e.clientX; drag.y=e.clientY; });
const endDrag=()=>{ drag.on=false; };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
// overview drag shares state
let auto=false;
function startAuto(){ auto=true; $('pill').classList.add('on'); }
function stopAuto(){ auto=false; $('pill').classList.remove('on'); }
$('go').addEventListener('click', ()=>{ startAuto(); if(!sound.on && sndWanted===null){} });
$('pill-stop').addEventListener('click', stopAuto);
$('again').addEventListener('click', ()=>{ stopAuto(); window.scrollTo({top:0,behavior:'instant'}); });
for(const ev of ['wheel','touchstart','keydown']) addEventListener(ev, e=>{ if(auto && (ev!=='keydown' || ['ArrowUp','ArrowDown','PageUp','PageDown','Space',' ','Escape','Home','End'].includes(e.key))) stopAuto(); }, {passive:true});
const sound = new Sound(); let sndWanted=null;
$('snd').addEventListener('click', ()=>{ if(sound.on){ sound.stop(); $('snd').setAttribute('aria-pressed','false'); } else { try{ sound.start(); $('snd').setAttribute('aria-pressed','true'); }catch(e){} } });
$('t-fold').addEventListener('click', ()=>{ const t=$('tele'); t.classList.toggle('folded'); $('t-fold').textContent = t.classList.contains('folded')?'+':'−'; $('t-fold').setAttribute('aria-label', t.classList.contains('folded')?'Show telemetry':'Fold telemetry'); });

// ---------------- overview ----------------
const ov = { on:false, scene:new THREE.Scene(), cam:new THREE.PerspectiveCamera(36,1,0.1,5000), az:0.6, el:0.95, labels:[] };
const K=10;
function ovMap(p, out=V()){ const h=_v3.copy(p).sub(W.SUN); const r=h.length(); if(r<1) return out.set(0,0,0); const s=Math.sqrt(r/AU)*K/r; return out.set(h.dot(W.u)*s, h.dot(W.nE)*s, -h.dot(W.v)*s); }
{
  const sc=ov.scene;
  const ring=(a)=>{ const pts=[]; for(let i=0;i<=256;i++){ const t=i/256*Math.PI*2; pts.push(new THREE.Vector3(Math.cos(t)*Math.sqrt(a)*K,0,Math.sin(t)*Math.sqrt(a)*K)); } return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:0x5c6470, transparent:true, opacity:0.55})); };
  for(const a of [1,1.524,5.203,9.537,19.19,30.07]) sc.add(ring(a));
  const belt=[]; for(let i=0;i<1600;i++){ const a=2.1+Math.random()*1.2, t=Math.random()*Math.PI*2; belt.push(Math.cos(t)*Math.sqrt(a)*K,(Math.random()-0.5)*0.4,Math.sin(t)*Math.sqrt(a)*K); }
  const bg=new THREE.BufferGeometry(); bg.setAttribute('position',new THREE.Float32BufferAttribute(belt,3));
  sc.add(new THREE.Points(bg,new THREE.PointsMaterial({color:0x8a8578,size:1.5,sizeAttenuation:false})));
  const sunM=new THREE.Mesh(new THREE.SphereGeometry(1.4,32,16), new THREE.MeshBasicMaterial({color:new THREE.Color(8,5.5,3)})); sc.add(sunM);
  const cols={earth:0x6fa0ff,mars:0xff8a5c,jupiter:0xe8d6b8,saturn:0xe6cf98,uranus:0xa6dbe4,neptune:0x6f8fe8,moon:0xcccccc};
  const sizes={earth:0.55,mars:0.45,jupiter:1.15,saturn:1.0,uranus:0.75,neptune:0.75};
  for(const k of ['earth','mars','jupiter','saturn','uranus','neptune']){
    const m=new THREE.Mesh(new THREE.SphereGeometry(sizes[k],24,12), new THREE.MeshBasicMaterial({color:new THREE.Color(cols[k]).multiplyScalar(1.6)}));
    ovMap(W.pos[k], m.position); sc.add(m);
    if(k==='saturn'){ const r=new THREE.Mesh(new THREE.RingGeometry(1.4,2.1,48).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0xcbb88f,side:THREE.DoubleSide,transparent:true,opacity:0.7})); r.position.copy(m.position); sc.add(r); }
    ov.labels.push({ k, name:k[0].toUpperCase()+k.slice(1), pos:m.position.clone(), id: k==='earth'?'top':k });
  }
  ov.labels.push({ k:'sun', name:'Sun', pos:V(0,0,0), id:null });
  // route
  const pts=[]; const s={...S, cam:V(), tgt:V(), up:V(), stackPos:V(), stackQ:Q(), f:V(), b:V(), s1Rel:V(), shipPos:V(), shipQ:Q(), subject:V(), flight:V()};
  for(let m=5;m<=19;m+=0.01){ evaluate(m,s); pts.push(ovMap(s.shipPos)); }
  sc.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:new THREE.Color(2.2,0.7,0.25)})));
  ov.ship = new THREE.Mesh(new THREE.SphereGeometry(0.35,16,8), new THREE.MeshBasicMaterial({color:new THREE.Color(6,2,0.8)})); sc.add(ov.ship);
  ov.labels.push({ k:'you', name:'You', pos:V(), id:null, live:true });
  $('ov-labels').innerHTML = ov.labels.map((l,i)=>`<span class="lbl${l.k==='you'?' you':''}" data-i="${i}">${l.name}${l.k==='you'?'<small>now</small>':''}</span>`).join('');
  ov.els = [...$('ov-labels').children];
  ov.els.forEach((el,i)=>el.addEventListener('click', ()=>{ const l=ov.labels[i]; if(l.id){ closeOv(); goTo(l.id); } }));
}
function openOv(){ ov.on=true; document.body.classList.add('ov-mode'); $('ov').classList.add('on'); $('ov').setAttribute('aria-hidden','false'); stopAuto(); }
function closeOv(){ ov.on=false; document.body.classList.remove('ov-mode'); $('ov').classList.remove('on'); $('ov').setAttribute('aria-hidden','true'); }
for(const id of ['ov-open','ov-open2','ov-open3']) $(id).addEventListener('click', openOv);
$('ov-close').addEventListener('click', closeOv);
addEventListener('keydown', e=>{ if(e.key==='Escape' && ov.on) closeOv(); });
let ovDrag=null;
$('ov').addEventListener('pointerdown', e=>{ if(e.target.closest('.lbl,.btn')) return; ovDrag={x:e.clientX,y:e.clientY}; });
addEventListener('pointermove', e=>{ if(!ovDrag) return; ov.az -= (e.clientX-ovDrag.x)*0.005; ov.el = clamp(ov.el + (e.clientY-ovDrag.y)*0.004, 0.15, 1.45); ovDrag={x:e.clientX,y:e.clientY}; });
addEventListener('pointerup', ()=>{ ovDrag=null; });

// ---------------- telemetry ----------------
const el = { met:$('v-met'), kmet:$('k-met'), alt:$('v-alt'), kalt:$('k-alt'), spd:$('v-spd'), sig:$('v-sig'), g:$('v-g'), sun:$('v-sun'), ksun:$('k-sun'), temp:$('v-temp'), ktemp:$('k-temp'), place:$('t-place'), coord:$('t-coord') };
const fmt = (x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pad2 = n=>String(Math.floor(n)).padStart(2,'0');
function fmtMET(days){
  if(days<0){ const s=-days*86400; return `T−${pad2(s/3600)}:${pad2(s%3600/60)}:${pad2(s%60)}`; }
  const s=days*86400;
  if(days<1) return `T+${pad2(s/3600)}:${pad2(s%3600/60)}:${pad2(s%60)}`;
  const y=Math.floor(days/365.25), d=Math.floor(days-y*365.25), h=(days%1)*24;
  return y>0 ? `T+${y} y ${d} d` : `T+${d} d ${pad2(h)} h`;
}
function fmtDelay(sec){ if(sec<0.001) return '—'; if(sec<10) return sec.toFixed(sec<1?3:2)+'<u>s</u>'; if(sec<3600) return `${Math.floor(sec/60)}<u>min</u> ${pad2(sec%60)}<u>s</u>`; return `${Math.floor(sec/3600)}<u>h</u> ${pad2(sec%3600/60)}<u>min</u>`; }
function airTemp(h){ if(h<11) return 24-6.5*h; if(h<20) return -47.5; if(h<47) return -47.5+2.8*(h-20)*0.62; if(h<51) return -2.5; if(h<86) return -2.5-2.4*(h-51); return -86+ (h-86)*3.2; }
const NAMES = { moon:'The Moon', mars:'Mars', jupiter:'Jupiter', saturn:'Saturn', uranus:'Uranus', neptune:'Neptune', home:'Deep space, 40 AU' };
function updateTele(m){
  const met = missionMET(m);
  el.met.textContent = fmtMET(met);
  el.kmet.textContent = met<0?'countdown': m<5?'since liftoff':'since liftoff, modelled';
  el.met.classList.toggle('live', m<2);
  const dE = S.shipPos.distanceTo(E);
  const altKm = m<5 ? S.alt : dE-RE;
  if(dE-RE < 2e5){ el.kalt.firstChild.textContent='Altitude'; el.kalt.querySelector('small').textContent='above sea level'; el.alt.innerHTML = fmt(Math.max(0,altKm), altKm<100?(altKm<10?2:1):0)+'<u>km</u>'; }
  else if(dE < 0.05*AU){ el.kalt.firstChild.textContent='From Earth'; el.kalt.querySelector('small').textContent='straight line'; el.alt.innerHTML = fmt(dE)+'<u>km</u>'; }
  else { el.kalt.firstChild.textContent='From Earth'; el.kalt.querySelector('small').textContent=fmt(dE/1e6)+' million km'; el.alt.innerHTML = fmt(dE/AU,2)+'<u>AU</u>'; }
  const v = missionSpeed(m);
  el.spd.innerHTML = fmt(v, v<1?3:2)+'<u>km/s</u>';
  el.sig.innerHTML = fmtDelay(Math.max(0,altKm)/CKMS);
  // gravity from all bodies
  const acc=_v3.set(0,0,0);
  const add=(p,GM)=>{ const d=_v1.copy(p).sub(S.shipPos); const r2=Math.max(d.lengthSq(), 1); acc.addScaledVector(d.normalize(), GM/r2); };
  add(E, BODY.earth.GM); add(W.SUN, BODY.sun.GM); for(const k in P) add(W.pos[k], BODY[k].GM);
  const g=acc.length()*1000;
  el.g.innerHTML = (g>=1?fmt(g,2):g>=0.001?g.toPrecision(3):g.toExponential(2))+'<u>m/s²</u>';
  const rS = S.shipPos.distanceTo(W.SUN)/AU;
  el.ksun.textContent = `${fmt(rS,2)} AU from the Sun`;
  el.sun.innerHTML = fmt(1361/(rS*rS), rS>4?1:0)+'<u>W/m²</u>';
  const alt = altKm;
  if(alt<100){ el.ktemp.textContent='outside air, modelled'; el.temp.innerHTML = fmt(airTemp(alt))+'<u>°C</u>'; }
  else { el.ktemp.textContent='in sunlight, equilibrium'; el.temp.innerHTML = fmt(278.6/Math.sqrt(rS)-273.15)+'<u>°C</u>'; }
  // header
  if(m<4){ el.place.textContent = m<1.12?'Launch Complex M-1':'Ascent'; const lon=-80.6+ (S.shipPos.x/RE)*180/Math.PI; el.coord.textContent=`28.5° N ${fmt(Math.abs(lon),1)}° W`; }
  else if(m<5.15){ el.place.textContent='Low Earth orbit'; const lon=-80.6+ Math.atan2(S.shipPos.x, S.shipPos.y+RE)*180/Math.PI; el.coord.textContent=`${fmt(Math.abs(lon),1)}° ${lon<0?'W':'E'}`; }
  else { const st=S.station; const near = S.phase==='hold' ? NAMES[st.key] : `To ${NAMES[st.key].replace('The ','the ').replace('Deep space, 40 AU','deep space')}`; el.place.textContent = near;
    const lam=W.lamOf(S.shipPos); const h=_v1.copy(S.shipPos).sub(W.SUN); const beta=Math.asin(clamp(h.dot(W.nE)/h.length(),-1,1))*180/Math.PI; el.coord.textContent=`λ ${fmt(lam,1)}° β ${fmt(beta,1)}°`; }
}

// ---------------- frame ----------------
const C = V(); // camera world position (double)
const rel=(p,out)=>out.copy(p).sub(C);
let tPrev=performance.now(), time=0, frame=0, perfAcc=0, perfN=0, ready=false;
const tagEl=$('tag'); const railFill=$('rail-fill'); const railBtns=[...rail.querySelectorAll('button')];
const navLinks=[...$('chapters').querySelectorAll('a')];
const proj=V();
function resize(){
  const w=innerWidth, h=innerHeight;
  renderer.setPixelRatio(dpr); renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix();
  ov.cam.aspect=w/h; ov.cam.updateProjectionMatrix();
  sizePipe();
  measure();
}
function sizePipe(){ pipe.setSize(Math.max(2,Math.floor(innerWidth*dpr*resScale)), Math.max(2,Math.floor(innerHeight*dpr*resScale))); }
addEventListener('resize', resize);

function tick(){
  requestAnimationFrame(tick);
  const now=performance.now(); let dt=Math.min(0.1,(now-tPrev)/1000); tPrev=now; time+=dt; frame++;
  if(auto){ const step = innerHeight*0.34*dt*(S.phase==='transit'?1.35:1); window.scrollBy(0, step); if(scrollY+innerHeight>=document.documentElement.scrollHeight-2) stopAuto(); }
  pooling=true; poolI=0;
  mT = mFromScroll(scrollY);
  { const w = reduced?9:5.2; let h=dt; while(h>0){ const st=Math.min(h,1/240); const a=w*w*(mT-mC)-2*w*mSpd; mSpd+=a*st; mC+=mSpd*st; h-=st; }
    if(Math.abs(mT-mC)<1e-5 && Math.abs(mSpd)<1e-4){ mC=mT; mSpd=0; } }
  mVel = lerp(mVel, Math.abs(mSpd), 0.25); lastM=mC;
  if(ready){ frameEma = lerp(frameEma, dt, 0.06); resTimer += dt;
    if(resTimer>1.2){ let ns=resScale; if(frameEma>0.0205 && resScale>0.5) ns=Math.max(0.5,resScale*0.84); else if(frameEma<0.0135 && resScale<1) ns=Math.min(1,resScale*1.12);
      if(Math.abs(ns-resScale)>0.01){ resScale=ns; sizePipe(); } resTimer=0; } }
  const m = mC;
  evaluate(m, S);

  // drag spring
  if(!drag.on){ drag.yaw*=Math.exp(-dt*2.2); drag.pitch*=Math.exp(-dt*2.2); }
  // camera
  const relC = _v1.copy(S.cam).sub(S.subject);
  if(Math.abs(drag.yaw)>1e-4 || Math.abs(drag.pitch)>1e-4){
    const up = S.up; relC.applyAxisAngle(up, drag.yaw);
    const side = _v2.crossVectors(relC, up).normalize(); relC.applyAxisAngle(side, drag.pitch);
  }
  C.copy(S.subject).add(relC);
  camera.position.set(0,0,0);
  const tgtRel = _v2.copy(S.tgt).sub(C);
  if(Math.abs(drag.yaw)>1e-4 || Math.abs(drag.pitch)>1e-4){ tgtRel.lerp(_v3.copy(S.subject).sub(C), clamp(Math.abs(drag.yaw)+Math.abs(drag.pitch))); }
  camQuat(_vZero, tgtRel, S.up, camera.quaternion);
  const fx = mobileNarrow() ? 0 : (S.frameX||0);
  if(fx){ const hf=Math.atan(Math.tan(S.fov*Math.PI/360)*camera.aspect); _q1.setFromAxisAngle(_v3.set(0,1,0), Math.atan(fx*Math.tan(hf))); camera.quaternion.multiply(_q1); }
  if(S.shakeA>0 && !reduced){ const a=S.shakeA; _q1.setFromEuler(_eul.set(Math.sin(time*37)*a*0.6+Math.sin(time*71)*a*0.4, Math.sin(time*29+1)*a*0.6+Math.sin(time*83)*a*0.3, 0)); camera.quaternion.multiply(_q1); }
  camera.fov = S.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();

  // ----- place everything relative to the camera -----
  sky.group.position.set(0,0,0);
  rel(W.SUN, sun.disc.position);
  const dSun = sun.disc.position.length();
  sun.glow.position.copy(sun.disc.position).multiplyScalar(0.98);
  sun.glow.quaternion.copy(camera.quaternion); sun.glow.scale.setScalar(dSun*0.17);
  const rAU = dSun/AU; sun.gu.uI.value = 2.4*Math.pow(1/Math.max(rAU,0.3),0.55);
  sun.su.uTime.value = time;
  rel(E, earth.group.position);
  rel(_vZero, earth.cap.position);
  pad.group.position.copy(earth.cap.position);
  smoke.points.position.copy(earth.cap.position);
  const sunAtShip = _v3.copy(W.SUN).sub(S.subject).normalize();
  earth.globeU.uSun.value.copy(W.sunDir); earth.capU.uSun.value.copy(W.sunDir);
  earth.cloudU.uTime.value = time; earth.texU.uCloudRot.value = time*0.00002;
  // rocket stack
  rocket.root.visible = S.showStack && m<5;
  if(rocket.root.visible){
    rel(S.stackPos, rocket.root.position); rocket.root.quaternion.copy(S.stackQ);
    // stage 1 relative motion (local metres)
    const inv = _q2.copy(S.stackQ).invert();
    if(S.s1Sep){ const l=_v1.copy(S.s1Rel).applyQuaternion(inv).multiplyScalar(1000); rocket.s1.position.copy(l); rocket.s1.rotation.set(0,0,S.s1Ang); rocket.s1.visible = S.T-158 < 70; }
    else { rocket.s1.position.set(0,0,0); rocket.s1.rotation.set(0,0,0); rocket.s1.visible=true; }
    rocket.fairings.forEach((h,i)=>{ const sg=i?1:-1; const o=S.fairOpen; const d=Math.max(0,S.fairDt);
      h.rotation.z = -sg*o*1.25; h.position.set(sg*(2.6+d*3.2), 16.5 - 0.5*14*Math.max(0,S.fairDt)**2*0.02*10, 0); h.visible = S.fairDt<26; });
    const p1=rocket.plumes[0], p1b=rocket.plumes[1], p2=rocket.plumes[2];
    const atmo = Math.exp(-S.alt/12);
    const flick = 0.85+0.15*Math.sin(time*53)*Math.sin(time*31);
    p1.u.uI.value = S.plume1*1.9*flick; p1b.u.uI.value = S.plume1*0.7*flick*lerp(0.25,1,atmo);
    const exp = 1+ (1-atmo)*5;
    p1.mesh.scale.set(1.9*lerp(1,1.25,1-atmo), 40*lerp(1,1.5,1-atmo), 1.9*lerp(1,1.25,1-atmo)); p1.u.uExpand.value = lerp(1.25, 2.6, 1-atmo); p1.u.uAtmo.value = atmo; p1.u.uI.value *= lerp(0.45,1,atmo);
    p1b.mesh.scale.set(2.4, 70*lerp(1,1.8,1-atmo), 2.4); p1b.u.uExpand.value = lerp(2.4,9,1-atmo);
    p1.mesh.visible = p1b.mesh.visible = S.plume1>0.001 && rocket.s1.visible;
    p2.u.uI.value = S.plume2*1.4*flick; p2.mesh.visible = S.plume2>0.001; p2.u.uAtmo.value=0;
    for(const p of rocket.plumes) p.u.uTime.value = time;
    rocket.nozzleIn.emissiveIntensity = Math.max(S.plume1, S.plume2)*3;
    rocket.flameLight.intensity = S.plume1*0.05*atmo*flick;
    pad.armPivot.rotation.y = -1.35*sstep(0.45,0.92,m);
  }
  // spacecraft
  rel(S.shipPos, ship.root.position); ship.root.quaternion.copy(S.shipQ);
  setShipDeploy(ship, S.wings, S.booms);
  ship.plume.u.uI.value = S.engine*0.55; ship.plume.mesh.visible = S.engine>0.001; ship.plume.u.uTime.value=time;
  ship.engineGlow.material.color.setRGB(0.6,0.8,1).multiplyScalar(S.engine*3);
  const blink = (time%1.6)<0.08 ? 1 : 0; ship.strobe.visible = !!blink && m>4.5; ship.navR.visible = ship.navG.visible = m>4.4;
  ship.root.visible = m>3.05;
  pad.lightMat.color.setRGB(14*((time%1.4)<0.7?1:0.08),0.6,0.25);
  // planets
  for(const k in P){ const pl=P[k]; rel(W.pos[k], pl.group.position);
    pl.u.uL.value.copy(W.SUN).sub(W.pos[k]).normalize().applyQuaternion(pl.inv);
    pl.u.uCam.value.copy(C).sub(W.pos[k]).applyQuaternion(pl.inv);
    pl.u.uTime.value = time*6;
    if(pl.extra.haloU) pl.extra.haloU.uCam.value.copy(pl.u.uCam.value);
    if(pl.ringU) pl.ringU.uCam.value.copy(pl.u.uCam.value);
  }
  // dots
  const dp = dots.points.geometry.attributes.position;
  DOTS.forEach((k,i)=>{ rel(W.pos[k], _v1); dp.setXYZ(i,_v1.x,_v1.y,_v1.z); }); dp.needsUpdate=true;
  const rdpr = dpr*resScale;
  const pxScale = (innerHeight*rdpr)/(2*Math.tan(camera.fov*Math.PI/360));
  dots.u.uScale.value = pxScale; dots.u.uDpr.value = rdpr; sky.su.uDpr.value = rdpr;
  // smoke
  smoke.points.visible = m<3.3;
  smoke.u.uT.value = S.T; smoke.u.uScale.value = pxScale;
  const flamePos = _v1.copy(S.stackPos).addScaledVector(S.f,-0.006).sub(C);
  smoke.u.uFlame.value.copy(flamePos); smoke.u.uFlameI.value = S.plume1*Math.exp(-S.alt/3);
  earth.capU.uFlame.value.copy(flamePos); earth.capU.uFlameI.value = S.plume1*Math.exp(-S.alt/1.2)*3;
  smoke.u.uSunV.value.copy(W.sunDir).transformDirection(camera.matrixWorldInverse);
  // streaks
  const sv = reduced?0:clamp(S.cruiseV*mVel*3.5);
  streaks.u.uA.value = sv*0.55; streaks.u.uLen.value = 0.02+sv*0.22;
  streaks.u.uDir.value.copy(S.flight);
  streaks.u.uShift.value.addScaledVector(S.flight, sv*dt*1.6);
  streaks.lines.visible = sv>0.01;

  // lights
  const alt = Math.max(0, C.distanceTo(E)-RE);
  const inAir = Math.exp(-alt/9);
  sunLight.color.copy(_dawnA).lerp(_dawnB, 1-inAir); sunLight.intensity = 2.6;
  rel(S.subject, sunLight.target.position);
  sunLight.position.copy(sunLight.target.position).addScaledVector(sunAtShip, 0.6);
  const sh = m<1.9 ? 0.13 : 0.025; const sc=sunLight.shadow.camera;
  if(sc.right!==sh){ sc.left=-sh; sc.right=sh; sc.top=sh; sc.bottom=-sh; sc.updateProjectionMatrix(); }
  if(m<1.9){ sunLight.target.position.copy(earth.cap.position).add(_v2.set(-0.01,0.03,0)); sunLight.position.copy(sunLight.target.position).addScaledVector(W.sunDir,0.6); }
  hemi.intensity = 0.05 + 0.85*inAir;
  sky.su.uI.value = lerp(0.0, 1.3, sstep(12, 70, alt)); sky.mu.uI.value = lerp(0.0, 0.035, sstep(20, 90, alt));
  hemi.color.setRGB(0.62,0.71,0.85); hemi.groundColor.setRGB(0.36,0.29,0.23);
  // planetshine fill near a body
  let nearK=null, nearD=Infinity; for(const k in P){ const d=C.distanceTo(W.pos[k])/BODY[k].R; if(d<nearD){nearD=d;nearK=k;} }
  const dEr = C.distanceTo(E)/RE; if(dEr<nearD){ nearD=dEr; nearK='earth'; }
  const fillCol = {earth:[0.35,0.5,0.8],moon:[0.6,0.6,0.6],mars:[0.8,0.45,0.3],jupiter:[0.8,0.7,0.55],saturn:[0.8,0.72,0.55],uranus:[0.5,0.75,0.8],neptune:[0.3,0.45,0.9]}[nearK];
  const fpos = nearK==='earth'?E:W.pos[nearK];
  fill.color.setRGB(...fillCol); fill.intensity = alt>60 ? 0.35*clamp(3/nearD) : 0;
  rel(S.subject, fill.target.position); fill.position.copy(fill.target.position).add(_v2.copy(fpos).sub(S.subject).normalize());
  scene.environment = alt<40 ? envPad : (dEr<20 ? envEarth : envSpace);

  // post uniforms
  const U = pipe.atmoU;
  U.uEarthC.value.copy(E).sub(C); U.uSun.value.copy(W.sunDir);
  U.uAtmoOn.value = (dEr < 60 && !ov.on) ? 1 : 0;
  U.uFrame.value = frame%64;
  // sun flare
  proj.copy(sun.disc.position).applyMatrix4(camera.matrixWorldInverse);
  let flare=0;
  if(proj.z<0){ proj.applyMatrix4(camera.projectionMatrix); if(Math.abs(proj.x)<1.15 && Math.abs(proj.y)<1.15){ U.uSunUV.value.set(proj.x*0.5+0.5, proj.y*0.5+0.5); flare = 1-sstep(0.85,1.15,Math.max(Math.abs(proj.x),Math.abs(proj.y))); } }
  U.uFlare.value = ov.on?0:flare*0.9*Math.pow(1/Math.max(rAU,0.5),0.35);
  // sun transmittance through the air from the camera
  if(alt<120){ const ro=_v1.copy(C).sub(E); let od=[0,0,0]; const N=16; const tl=(()=>{ const b=ro.dot(W.sunDir), c=ro.lengthSq()-6471*6471; return -b+Math.sqrt(Math.max(0,b*b-c)); })();
    for(let i=0;i<N;i++){ const p=_v2.copy(ro).addScaledVector(W.sunDir, tl*(i+0.5)/N); const h=p.length()-RE; od[0]+=Math.exp(-h/8)*tl/N; od[1]+=Math.exp(-h/1.2)*tl/N; od[2]+=Math.max(0,1-Math.abs(h-25)/15)*tl/N; }
    U.uSunTrans.value.set(Math.exp(-(5.802e-3*od[0]+4.44e-3*od[1]+0.65e-3*od[2])), Math.exp(-(13.558e-3*od[0]+4.44e-3*od[1]+1.881e-3*od[2])), Math.exp(-(33.1e-3*od[0]+4.44e-3*od[1]+0.085e-3*od[2])));
  } else U.uSunTrans.value.set(1,1,1);
  pipe.finalU.uTime.value = time;

  // overview or flight
  if(ov.on){
    const R = 175*(ov.cam.aspect<1?1.9:1); ov.cam.position.set(Math.cos(ov.az)*Math.cos(ov.el)*R, Math.sin(ov.el)*R, Math.sin(ov.az)*Math.cos(ov.el)*R); ov.cam.lookAt(0,0,0);
    ov.cam.updateMatrixWorld();
    ovMap(S.shipPos, ov.ship.position); ov.labels.find(l=>l.k==='you').pos.copy(ov.ship.position);
    ov.labels.forEach((l,i)=>{ const p=_v1.copy(l.pos).project(ov.cam); const e=ov.els[i]; e.style.left=((p.x*0.5+0.5)*innerWidth)+'px'; e.style.top=((-p.y*0.5+0.5)*innerHeight)+'px'; e.style.display = p.z<1?'block':'none'; });
    pipe.atmoU.uAtmoOn.value=0;
    pipe.render(ov.scene, ov.cam);
  } else pipe.render(scene, camera);

  // ----- DOM -----
  if(frame%3===0){
    if(frame%6===0) updateTele(m);
    // copy fades
    for(let i=0;i<CH.length;i++){ const L=layout[i]; const c=CH[i]; const p = c.m[1]>c.m[0] ? (m-c.m[0])/(c.m[1]-c.m[0]) : (scrollY-L.top)/L.h; let o;
      if(c.kind==='hero') o = 1-sstep(0.3,0.7,p);
      else if(c.kind==='end') o = sstep(-0.7,-0.05,p);
      else if(c.kind==='cruise') o = sstep(0.1,0.3,p)*(1-sstep(0.7,0.9,p));
      else o = sstep(0.06,0.22,p)*(1-sstep(0.8,0.95,p));
      const e=copyEls[i]; if(e){ const q=Math.round(o*200)/200; if(e._o!==q){ e._o=q; e.style.opacity=q; e.style.transform=`translate3d(0,${((1-q)*18).toFixed(1)}px,0)`; e.style.visibility = q<0.01?'hidden':'visible'; } } }
    $('hint').style.opacity = (m>0.6 && m<5 && !drag.used) ? 1 : 0;
    railFill.style.transform = `scaleX(${(m/M_MAX).toFixed(4)})`;
    railBtns.forEach(b=>b.classList.toggle('past', +b.dataset.m <= m+0.01));
    let cur=null; for(const c of CH){ if(c.nav && m>=c.m[0]-0.6) cur=c.id; }
    navLinks.forEach(a=>a.classList.toggle('on', a.dataset.id===cur));
    // destination tag
    let show=false;
    if(!ov.on && S.phase==='transit' && S.station){ const st=S.station; const bp = st.key==='home'?E:st.body;
      const pv=_v1.copy(bp).sub(C).applyMatrix4(camera.matrixWorldInverse); const dist=pv.length();
      if(pv.z<0){ pv.applyMatrix4(camera.projectionMatrix); const R=(st.key==='home'?RE:st.R)/dist*pxScale/(dpr*resScale);
        if(Math.abs(pv.x)<0.92 && Math.abs(pv.y)<0.85 && R<50){ show=true; tagEl.style.left=((pv.x*0.5+0.5)*innerWidth+R)+'px'; tagEl.style.top=((-pv.y*0.5+0.5)*innerHeight)+'px';
          const nm = st.key==='home'?'Earth':NAMES[st.key].replace('The ','');
          const dd = S.shipPos.distanceTo(bp); tagEl.innerHTML = `${nm}<small>${dd>1e7?fmt(dd/AU,2)+' AU':fmt(dd/1e6,dd<1e6?2:1)+' million km'}</small>`; } } }
    if(!ov.on && S.phase==='hold' && S.station && S.station.key==='home'){ const pv=_v1.copy(E).sub(C).applyMatrix4(camera.matrixWorldInverse); if(pv.z<0){ pv.applyMatrix4(camera.projectionMatrix); show=true; tagEl.style.left=((pv.x*0.5+0.5)*innerWidth+4)+'px'; tagEl.style.top=((-pv.y*0.5+0.5)*innerHeight)+'px'; tagEl.innerHTML='Earth<small>you are here</small>'; } }
    tagEl.style.opacity = show?1:0;
  }
  sound.update({ rumble: S.plume1*Math.exp(-S.alt/25)*(m<5?1:0) + S.plume2*0.15*(alt<150?1:0), space: clamp((alt-60)/80), whoosh: streaks.u.uA.value, tone: S.station? ({moon:0.1,mars:0.25,jupiter:0.5,saturn:0.65,uranus:0.8,neptune:0.9,home:1}[S.station.key]||0):0 });

  pooling=false;
}

// ---------------- textures ----------------
const texLoader = new THREE.TextureLoader();
const bmpLoader = typeof createImageBitmap!=='undefined' ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation:'flipY', premultiplyAlpha:'none' }) : null;
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const big = !mobile && renderer.capabilities.maxTextureSize >= 8192;
function loadTex(url, srgb=true){
  const fin=(t)=>{ t.colorSpace = srgb?THREE.SRGBColorSpace:THREE.NoColorSpace; t.anisotropy=Math.min(8,maxAniso); t.wrapS=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.needsUpdate=true; renderer.initTexture(t); return t; };
  return new Promise(res=>{
    if(bmpLoader){ bmpLoader.load(url, bmp=>{ const t=new THREE.Texture(bmp); t.flipY=false; res(fin(t)); }, undefined, ()=>texLoader.load(url, t=>res(fin(t)), undefined, ()=>res(null))); }
    else texLoader.load(url, t=>res(fin(t)), undefined, ()=>res(null)); });
}
async function loadEssential(onP){
  const T = earth.texU; let done=0; const tick=()=>onP(++done/6);
  const [day,night,spec,norm,clouds,mw] = await Promise.all([
    loadTex(big?'tex/earth_day_8k.jpg':'tex/earth_day_4k.jpg').then(t=>(tick(),t)), loadTex('tex/earth_night_2k.jpg').then(t=>(tick(),t)),
    loadTex('tex/earth_spec_2k.jpg',false).then(t=>(tick(),t)), loadTex('tex/earth_normal_2k.jpg',false).then(t=>(tick(),t)),
    loadTex('tex/earth_clouds_4k.jpg',false).then(t=>(tick(),t)), loadTex('tex/milkyway_4k.jpg').then(t=>(tick(),t)) ]);
  if(day&&night&&spec&&norm&&clouds){ T.tDay.value=day; T.tNight.value=night; T.tSpec.value=spec; T.tNorm.value=norm; T.tClouds.value=clouds; T.uTex.value=1; }
  if(mw){ sky.mu.tMap.value=mw; sky.mu.uTex.value=1; }
}
function loadPlanets(onP){
  const files = { moon:'tex/moon_2k.jpg', mars:'tex/mars_4k.jpg', jupiter:'tex/jupiter_4k.jpg', saturn:'tex/saturn_4k.jpg', uranus:'tex/uranus_2k.jpg', neptune:'tex/neptune_2k.jpg' };
  let n=0; return Promise.all(Object.keys(files).map(k=>loadTex(files[k]).then(t=>{ if(t){ P[k].u.tMap.value=t; P[k].u.uTex.value=1; } onP&&onP(++n/6); })));
}

// ---------------- boot ----------------
async function boot(){
  const setL=(p,t)=>{ $('load-i').style.width=p+'%'; $('load-t').textContent=t; };
  setL(20,'Building the launch site');
  await document.fonts?.ready?.catch?.(()=>{});
  resize();
  setL(30,'Loading Earth and sky maps');
  const pl = loadPlanets();
  await Promise.race([ Promise.all([loadEssential(p=>setL(30+30*p,'Loading Earth and sky maps')), pl.then(()=>setL(66,'Loading planet maps'))]), new Promise(r=>setTimeout(r,18000)) ]);
  setL(70,'Compiling shaders');
  evaluate(0,S);
  try{ await renderer.compileAsync(scene, camera); }catch(e){}
  setL(80,'Placing the planets');
  await new Promise(r=>setTimeout(r,60));
  mC = mT = mFromScroll(scrollY); lastM=mC;
  requestAnimationFrame(tick);
  setTimeout(()=>{ setL(100,'Ready'); $('loader').classList.add('gone'); ready=true;
    const t0=performance.now(); const fade=()=>{ const k=clamp((performance.now()-t0)/1400); pipe.finalU.uFade.value=k*k*(3-2*k); if(k<1) requestAnimationFrame(fade); }; fade(); }, 350);
}
boot();
window.__M = { S, W, ST, get m(){return mC;} };
window.__jump = ()=>{ mT = mFromScroll(scrollY); mC = mT; mSpd = 0; lastM = mC; };
