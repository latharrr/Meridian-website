import * as THREE from 'three';
import { launchPos, PAD_H } from './mission.js';
import { NOISE } from './glsl.js';

// Deterministic exhaust / steam: every particle is a pure function of mission time,
// so scrolling backwards replays it exactly.
const V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aT0; attribute vec3 aEmit; attribute vec3 aDir; attribute vec4 aSeed; attribute float aKind;
uniform float uT; uniform float uScale; uniform vec3 uFlame; uniform float uFlameI; uniform vec3 uWind;
varying float vA; varying vec3 vGlow; varying vec4 vSeed; varying float vKind;
void main(){
  float age = uT - aT0;
  vSeed = aSeed; vKind = aKind;
  vec3 p; float size; float a;
  if(aKind < 0.5){ // ground cloud from the flame trench
    float life = 95. + aSeed.x*40.;
    float s = 0.095*7.*(1.-exp(-age/7.));
    p = aEmit + aDir*s*(0.55+aSeed.y*0.9);
    p.y += 0.045*(1.-exp(-age/22.))*(0.4+aSeed.z) + 0.0006*age;
    p += uWind*age*0.6;
    size = 0.010 + 0.075*(1.-exp(-age/9.))*(0.6+aSeed.w*0.8);
    a = smoothstep(0.,1.2,age)*(1.-smoothstep(life*0.55,life,age))*0.42;
  } else if(aKind < 1.5){ // ascent trail
    float alt = aEmit.y;
    float life = 80. + aSeed.x*40.;
    p = aEmit + aDir*0.03*(1.-exp(-age/2.5)) + uWind*age*(1.+alt*0.25);
    p.x += sin(alt*0.7+aSeed.y*0.5)*0.0009*age;
    p.z += cos(alt*0.5)*0.0007*age;
    size = (0.008 + 0.034*(1.-exp(-age/10.)))*(1.+alt*0.14)*(0.7+aSeed.w*0.6);
    a = smoothstep(0.,0.8,age)*(1.-smoothstep(life*0.4,life,age))*0.3*(1.-smoothstep(18.,34.,alt));
  } else { // pre-launch venting from the upper stage
    float life = 9. + aSeed.x*6.;
    p = aEmit + aDir*0.004*age + vec3(0.,-0.0016,0.)*age + uWind*age*0.5;
    size = 0.0025 + 0.0035*age/life;
    a = (1.-smoothstep(0.,life,age))*0.35*smoothstep(0.,0.6,age);
    if(age>life) a=0.;
  }
  if(age<0.) a = 0.;
  vA = a;
  vec4 mv = modelViewMatrix*vec4(p,1.);
  float dl = length((modelMatrix*vec4(p,1.)).xyz - uFlame);
  vGlow = vec3(1.0,0.52,0.2)*uFlameI*2.6/(1.+pow(dl/0.03,2.));
  gl_Position = projectionMatrix*mv;
  gl_PointSize = a>0.001 ? min(size*uScale/max(-mv.z,1e-4), 1400.) : 0.;
  if(a<=0.001) gl_Position = vec4(2.,2.,2.,1.);
  #include <logdepthbuf_vertex>
}`;
const F = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunV; uniform vec3 uSunCol; uniform vec3 uAmb;
varying float vA; varying vec3 vGlow; varying vec4 vSeed; varying float vKind;
${NOISE}
void main(){
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord*2.-1.; c.y=-c.y;
  float r2 = dot(c,c);
  float n = vnoise2(c*2.2 + vSeed.xy*40.)*0.5 + vnoise2(c*5.+vSeed.zw*30.)*0.25;
  float m = smoothstep(1.0, 0.25, r2 + n*0.45);
  if(m<0.01) discard;
  vec3 nrm = normalize(vec3(c, sqrt(max(0.,1.-r2))));
  float diff = clamp(dot(nrm, uSunV)*0.6+0.45, 0., 1.);
  vec3 alb = vKind>1.5 ? vec3(0.95) : vec3(0.86,0.84,0.81);
  vec3 col = alb*(uSunCol*diff*1.7 + uAmb*1.2) + vGlow*(0.6+0.4*(1.-r2));
  gl_FragColor = vec4(col, m*vA);
}`;

export function createSmoke(){
  const N0 = 2600, N1 = 7000, N2 = 500, N = N0+N1+N2;
  const t0=new Float32Array(N), emit=new Float32Array(N*3), dir=new Float32Array(N*3), seed=new Float32Array(N*4), kind=new Float32Array(N);
  let s = 12345; const R=()=>((s=(s*16807)%2147483647)/2147483647);
  const P = new THREE.Vector3();
  let i=0;
  for(let k=0;k<N0;k++,i++){ // ground: mostly down the trench (north, -z) plus radial billow
    t0[i] = -2.6 + 9.5*Math.pow(R(),1.6); kind[i]=0;
    emit[i*3]= (R()-0.5)*0.008; emit[i*3+1]=0.002; emit[i*3+2]= -0.02 - R()*0.03;
    let a; if(R()<0.62){ a = -Math.PI/2 + (R()-0.5)*0.7; } else { a = R()*Math.PI*2; }
    dir[i*3]=Math.cos(a); dir[i*3+1]=0; dir[i*3+2]=Math.sin(a);
    seed[i*4]=R(); seed[i*4+1]=R(); seed[i*4+2]=R(); seed[i*4+3]=R();
  }
  for(let k=0;k<N1;k++,i++){ // trail emitted at the nozzle along the climb
    const T = 1 + 119*Math.pow(R(),1.25); t0[i]=T; kind[i]=1;
    launchPos(T, P); P.y -= 0.001;
    emit[i*3]=P.x+(R()-0.5)*0.004; emit[i*3+1]=P.y+(R()-0.5)*0.004; emit[i*3+2]=P.z+(R()-0.5)*0.004;
    dir[i*3]=(R()-0.5)*0.6; dir[i*3+1]=-1; dir[i*3+2]=(R()-0.5)*0.6;
    seed[i*4]=R(); seed[i*4+1]=R(); seed[i*4+2]=R(); seed[i*4+3]=R();
  }
  for(let k=0;k<N2;k++,i++){ // LOX venting before launch
    t0[i] = -60 + 60*R(); kind[i]=2;
    const h = R()<0.6 ? 0.049 : 0.038; const a=R()*Math.PI*2;
    emit[i*3]=Math.cos(a)*0.0019; emit[i*3+1]=PAD_H+h; emit[i*3+2]=Math.sin(a)*0.0019;
    dir[i*3]=Math.cos(a); dir[i*3+1]=-0.2; dir[i*3+2]=Math.sin(a);
    seed[i*4]=R(); seed[i*4+1]=R(); seed[i*4+2]=R(); seed[i*4+3]=R();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N*3),3));
  g.setAttribute('aT0', new THREE.BufferAttribute(t0,1));
  g.setAttribute('aEmit', new THREE.BufferAttribute(emit,3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir,3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed,4));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind,1));
  const u = { uT:{value:-60}, uScale:{value:800}, uFlame:{value:new THREE.Vector3()}, uFlameI:{value:0}, uWind:{value:new THREE.Vector3(0.0035,0,0.0012)},
    uSunV:{value:new THREE.Vector3(0,0,1)}, uSunCol:{value:new THREE.Color(1,0.8,0.6)}, uAmb:{value:new THREE.Color(0.2,0.25,0.35)} };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader:V, fragmentShader:F, uniforms:u, transparent:true, depthWrite:false }));
  pts.frustumCulled = false; pts.renderOrder = 10;
  return { points:pts, u };
}
