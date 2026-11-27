import * as THREE from 'three';
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const D2R = Math.PI/180;
export const RE = 6371, AU = 149597870.7, CKMS = 299792.458;
export const E = V(0,-RE,0);
export const UP = V(0,1,0), EAST = V(1,0,0), SOUTH = V(0,0,1);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const sstep=(a,b,x)=>{ const t=clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const lerp=(a,b,t)=>a+(b-a)*t;

export const BODY = {
  sun:{ R:695700, GM:1.32712440018e11 },
  earth:{ R:6371, GM:398600.44 },
  moon:{ R:1737.4, GM:4902.8 },
  mars:{ R:3389.5, GM:42828.37, f:0.0059, tilt:25.2 },
  jupiter:{ R:71492, GM:1.26686534e8, f:0.0649, tilt:3.1 },
  saturn:{ R:60268, GM:3.7931187e7, f:0.098, tilt:26.7 },
  uranus:{ R:25559, GM:5.793939e6, f:0.023, tilt:97.8 },
  neptune:{ R:24764, GM:6.836529e6, f:0.017, tilt:28.3 },
};

// ---------- ephemeris (mean elements, J2000; good to ~1 degree) ----------
export function ephemeris(ms){
  const d=(ms-Date.UTC(2000,0,1,12))/86400000, T=d/36525;
  const M=(357.529+0.98560028*d)*D2R, L=280.459+0.98564736*d;
  const lamSun = L+1.915*Math.sin(M)+0.020*Math.sin(2*M);
  const rE = 1.00014-0.01671*Math.cos(M)-0.00014*Math.cos(2*M);
  const el = { mars:[1.52371034,-4.55343205,19140.30268499,0.0933941,-23.94362959],
    jupiter:[5.202887,34.39644051,3034.74612775,0.04838624,14.72847983],
    saturn:[9.53667594,49.95424423,1222.49362201,0.05386179,92.59887831],
    uranus:[19.18916464,313.23810451,428.48202785,0.04725744,170.9542763],
    neptune:[30.06992276,-55.12002969,218.45945325,0.00859048,44.96476227] };
  const out = { lamE: lamSun-180, rE, d, planets:{} };
  for(const k in el){ const [a,L0,rate,e,w]=el[k]; const Lm=L0+rate*T; const Mm=(Lm-w)*D2R;
    out.planets[k] = { lam: Lm + (2*e*Math.sin(Mm)+1.25*e*e*Math.sin(2*Mm))/D2R, r: a*(1-e*Math.cos(Mm)) }; }
  const Mmoon=(134.963+13.064993*d)*D2R;
  out.moon = { lam: 218.316+13.176396*d+6.289*Math.sin(Mmoon), r: 385001-20905*Math.cos(Mmoon) };
  return out;
}

// ---------- launch profile ----------
// [T s, altitude km, downrange km, speed km/s]
const PROFILE = [[0,0,0,0],[5,0.03,0,0.012],[10,0.15,0,0.03],[20,0.75,0.02,0.09],[30,1.8,0.1,0.16],[45,4.2,0.6,0.28],[60,7.9,1.8,0.42],[72,11.5,3.2,0.52],[90,18,6.5,0.72],[110,28,13,1.05],[130,41,24,1.5],[155,62,45,2.15],[165,70,56,2.2],[200,104,110,2.6],[250,134,200,3.3],[300,155,310,4.0],[400,182,620,5.6],[480,195,980,7.0],[520,200,1250,7.8],[540,200,1406,7.8]];
function monotone(xs, ys){
  const n=xs.length, m=new Array(n), dl=[];
  for(let i=0;i<n-1;i++) dl.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));
  m[0]=dl[0]; m[n-1]=dl[n-2];
  for(let i=1;i<n-1;i++) m[i] = dl[i-1]*dl[i]<=0 ? 0 : (dl[i-1]+dl[i])/2;
  for(let i=0;i<n-1;i++){ if(dl[i]===0){m[i]=m[i+1]=0;continue;} const a=m[i]/dl[i], b=m[i+1]/dl[i]; const s=a*a+b*b; if(s>9){ const t=3/Math.sqrt(s); m[i]=t*a*dl[i]; m[i+1]=t*b*dl[i]; } }
  return x=>{ if(x<=xs[0]) return ys[0]; if(x>=xs[n-1]) return ys[n-1]+m[n-1]*(x-xs[n-1]);
    let i=0; while(x>xs[i+1]) i++; const h=xs[i+1]-xs[i], t=(x-xs[i])/h, t2=t*t, t3=t2*t;
    return (2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1]; };
}
const xs = PROFILE.map(p=>p[0]);
const fAlt = monotone(xs, PROFILE.map(p=>p[1])), fDr = monotone(xs, PROFILE.map(p=>p[2])), fV = monotone(xs, PROFILE.map(p=>p[3]));
export const PAD_H = 0.0072; // rocket base above ground
export function launchAlt(T){ return T<=0?0:(T<540?fAlt(T):200); }
export function launchSpeed(T){ return T<=0?0:(T<540?fV(T):7.79); }
function downrange(T){ if(T<=0) return 0; if(T<540) return fDr(T); return 1406 + 7.79*(T-540)*RE/(RE+200); }
export function launchPos(T, out=V()){
  const a = launchAlt(T), phi = downrange(T)/RE, r = RE + a + PAD_H;
  // computed relative to pad to keep precision: E + r*(sin phi*east + cos phi*up)
  out.set(r*Math.sin(phi), -RE + r*Math.cos(phi), 0);
  return out;
}
const _a=V(), _b=V();
export function launchDir(T, out=V()){
  if(T<4) return out.set(0,1,0);
  launchPos(T-0.6,_a); launchPos(T+0.6,_b); out.subVectors(_b,_a).normalize();
  if(T<14){ const k=sstep(4,14,T); out.lerp(UP,1-k).normalize(); }
  return out;
}

// ---------- world ----------
export function buildWorld(ms){
  const eph = ephemeris(ms);
  const sunDir = V(Math.cos(9*D2R)*Math.cos(28*D2R), Math.sin(9*D2R), Math.cos(9*D2R)*Math.sin(28*D2R)).normalize();
  const nE = UP.clone().addScaledVector(sunDir, -UP.dot(sunDir)).normalize();
  const u = sunDir.clone().negate(), v = V().crossVectors(nE,u);
  const dirLon = (lam)=>{ const a=(lam-eph.lamE)*D2R; return u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a)); };
  const SUN = E.clone().addScaledVector(sunDir, eph.rE*AU);
  const pos = { earth:E.clone(), sun:SUN };
  for(const k in eph.planets){ const p=eph.planets[k]; pos[k] = SUN.clone().addScaledVector(dirLon(p.lam), p.r*AU); }
  pos.moon = E.clone().addScaledVector(dirLon(eph.moon.lam), eph.moon.r);
  const axes = {};
  for(const k of ['mars','jupiter','saturn','uranus','neptune']){
    const t=BODY[k].tilt*D2R; axes[k] = nE.clone().multiplyScalar(Math.cos(t)).addScaledVector(dirLon(eph.planets[k].lam+70), Math.sin(t)).normalize();
  }
  axes.moon = nE.clone();
  const lamOf = (p)=>{ const h=p.clone().sub(SUN); const x=h.dot(u), y=h.dot(v); return ((Math.atan2(y,x)/D2R + eph.lamE)%360+360)%360; };
  return { eph, sunDir, nE, u, v, dirLon, SUN, pos, axes, lamOf };
}

// ---------- stations (where the ship holds near each body) ----------
function makeStation(W, key, prevPos, opt={}){
  const P = W.pos[key], R = BODY[key].R;
  const { k=3.3, phase=58, elev=10, aimOff=0.42, ringMin=0 } = opt;
  const L = W.SUN.clone().sub(P).normalize();
  let w = V().crossVectors(W.nE, L).normalize();
  if(w.dot(prevPos.clone().sub(P)) < 0) w.negate();
  const side = w.clone().multiplyScalar(Math.cos(elev*D2R)).addScaledVector(W.nE, Math.sin(elev*D2R));
  const c = L.clone().multiplyScalar(Math.cos(phase*D2R)).addScaledVector(side, Math.sin(phase*D2R)).normalize();
  if(ringMin>0){ const ax=W.axes[key]; let s=c.dot(ax); const want=Math.sin(ringMin*D2R);
    const sg = L.dot(ax)>=0?1:-1; if(s*sg<want){ c.addScaledVector(ax, sg*want - s).normalize(); } }
  const ship = P.clone().addScaledVector(c, k*R);
  const fwd = c.clone().negate();
  const upv = W.nE.clone().addScaledVector(fwd, -W.nE.dot(fwd)).normalize();
  const right = V().crossVectors(fwd, upv);
  const aimPt = P.clone().addScaledVector(right, -aimOff*R).addScaledVector(upv, -0.12*R);
  const aim = aimPt.sub(ship).normalize();
  const drift = 0.18*R;
  return { key, R, body:P, start:ship.clone().addScaledVector(aim,-drift), end:ship.clone().addScaledVector(aim,drift), aim };
}

export function buildStations(W){
  const S = [];
  S.push({ key:'earth', R:RE, special:true });
  const orbitEnd = launchPos(540+1260); // ship at end of orbit hold
  S.push(makeStation(W,'moon', orbitEnd, { k:3.0, phase:74, elev:8, aimOff:0.4 }));
  S.push(makeStation(W,'mars', S[1].end, { k:3.1, phase:76, elev:6 }));
  S.push(makeStation(W,'jupiter', S[2].end, { k:3.2, phase:70, elev:5 }));
  S.push(makeStation(W,'saturn', S[3].end, { k:4.2, phase:62, elev:14, ringMin:20, aimOff:0.55 }));
  S.push(makeStation(W,'uranus', S[4].end, { k:3.6, phase:72, elev:10, aimOff:0.5 }));
  S.push(makeStation(W,'neptune', S[5].end, { k:3.3, phase:74, elev:8 }));
  // look back from ~40 AU, out of the ecliptic
  const nd = W.pos.neptune.clone().sub(W.SUN).normalize();
  const dir = nd.clone().applyAxisAngle(W.nE, 0.35).multiplyScalar(Math.cos(0.42)).addScaledVector(W.nE, Math.sin(0.42)).normalize();
  const pbd = W.SUN.clone().addScaledVector(dir, 40*AU);
  const toSun = W.SUN.clone().sub(pbd).normalize();
  const upv = W.nE.clone().addScaledVector(toSun,-W.nE.dot(toSun)).normalize();
  const right = V().crossVectors(toSun, upv);
  const aim = toSun.clone().addScaledVector(right,0.03).addScaledVector(upv,-0.12).normalize();
  S.push({ key:'home', R:2e6, body:W.SUN.clone(), start:pbd.clone().addScaledVector(aim,-2e5), end:pbd.clone().addScaledVector(aim,2e5), aim });
  return S;
}

// MET in days at keyframes m=5..19, and modelled speeds km/s
const MET_KEYS = [[5,0.085],[6,3.0],[7,3.4],[8,212],[9,216],[10,640],[11,646],[12,1480],[13,1490],[14,3080],[15,3092],[16,4380],[17,4395],[18,5100],[19,5115]];
const SPD_KEYS = [[5,10.9],[5.5,3.2],[6,2.4],[7,2.6],[7.5,31],[8,24.1],[9,24.3],[9.5,16],[10,13.6],[11,26],[11.5,14],[12,10.6],[13,16.8],[13.5,9.2],[14,7.1],[15,15.4],[15.5,7.6],[16,6.5],[17,16.9],[18,16.2],[19,16.1]];
function keyed(keys, m){ if(m<=keys[0][0]) return keys[0][1]; for(let i=0;i<keys.length-1;i++){ if(m<=keys[i+1][0]){ const t=(m-keys[i][0])/(keys[i+1][0]-keys[i][0]); return lerp(keys[i][1],keys[i+1][1],t); } } return keys[keys.length-1][1]; }

export function missionTimeT(m){
  if(m<1) return -60+57*m;
  if(m<1.12) return -3+3*(m-1)/0.12;
  if(m<2) return 24*(m-1.12)/0.88;
  if(m<3) return 24+136*(m-2);
  if(m<4) return 160+380*(m-3);
  return 540+1260*(m-4);
}
export function missionMET(m){ return m<5 ? missionTimeT(m)/86400 : keyed(MET_KEYS,m); }
export function missionSpeed(m){
  if(m<4) return launchSpeed(missionTimeT(m));
  if(m<4.9) return 7.79;
  if(m<5) return lerp(7.79,10.9,sstep(4.9,5,m));
  return keyed(SPD_KEYS,m);
}

// helpers
const tmpM = new THREE.Matrix4();
export function quatLook(fwd, up, out=new THREE.Quaternion()){ // object +z along fwd
  tmpM.lookAt(V(0,0,0), fwd.clone().negate(), up); return out.setFromRotationMatrix(tmpM);
}
export function camQuat(pos, target, up, out=new THREE.Quaternion()){ tmpM.lookAt(pos, target, up); return out.setFromRotationMatrix(tmpM); }

// blend two relative offsets smoothly in log-length space
export function blendRel(a, b, t, out=V()){
  const la=a.length(), lb=b.length();
  if(la<1e-9||lb<1e-9) return out.copy(a).lerp(b,t);
  const L = Math.exp(lerp(Math.log(la),Math.log(lb),t));
  out.copy(a).multiplyScalar(1/la).lerp(_b.copy(b).multiplyScalar(1/lb), t);
  if(out.lengthSq()<1e-12) out.copy(b).normalize();
  return out.normalize().multiplyScalar(L);
}

// transit path parameter: log-space ease so far stretches go fast, approaches slow
export function transitS(u, L, dA, dB){
  const half=L/2;
  const f=(v,d0)=>{ const e=v*v*(2-v); return (Math.exp(lerp(Math.log(d0), Math.log(half), e)) - d0)/(half-d0)*0.5; };
  if(u<0.5) return f(u/0.5, Math.min(dA,half*0.5));
  return 1 - f((1-u)/0.5, Math.min(dB,half*0.5));
}
export function bezier(p0,p1,p2,t,out=V()){ const a=(1-t)*(1-t), b=2*(1-t)*t, c=t*t; return out.set(p0.x*a+p1.x*b+p2.x*c, p0.y*a+p1.y*b+p2.y*c, p0.z*a+p1.z*b+p2.z*c); }
export function controlPoint(p0,p2,SUN){
  const mid = p0.clone().add(p2).multiplyScalar(0.5);
  const h = mid.clone().sub(SUN); const r0=p0.distanceTo(SUN), r2=p2.distanceTo(SUN);
  const want = Math.max(r0,r2)*0.75;
  if(h.length() < want){ if(h.length()<1){ h.copy(p2).sub(p0).cross(UP).normalize(); } return SUN.clone().addScaledVector(h.normalize(), want); }
  return mid;
}
