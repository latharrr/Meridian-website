// Shared GLSL chunks
export const NOISE = /* glsl */`
float hash13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec3 hash33(vec3 p3){ p3=fract(p3*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yxz+33.33); return fract((p3.xxy+p3.yxx)*p3.zyx); }
vec2 hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }

vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+10.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m;
  return 105.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float vnoise3(vec3 p){ vec3 i=floor(p); vec3 f=fract(p); vec3 u=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),u.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),u.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),u.x),u.y),u.z)*2.-1.; }
float vnoise2(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x),u.y)*2.-1.; }
float sfbm(vec3 p, int oct){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*snoise(p); p=p*2.02+vec3(1.7,9.2,3.1); a*=.5;} return s; }
float vfbm(vec3 p, int oct){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*vnoise3(p); p=p*2.03+vec3(4.1,1.3,7.7); a*=.5;} return s; }
float fbm2(vec2 p, int oct){ float a=.5,s=0.; mat2 M=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*vnoise2(p); p=M*p; a*=.5;} return s; }
float ridged3(vec3 p, int oct){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=oct) break; float n=1.-abs(snoise(p)); s+=a*n*n; p=p*2.02+vec3(3.1,1.7,5.3); a*=.5;} return s; }
vec4 texEq(sampler2D t, vec2 uv){ vec2 dx=dFdx(uv), dy=dFdy(uv); dx.x-=floor(dx.x+0.5); dy.x-=floor(dy.x+0.5); return textureGrad(t, vec2(fract(uv.x),uv.y), dx, dy); }
vec2 sphUV(vec3 n){ return vec2(atan(n.z,-n.x)/6.2831853, asin(clamp(n.y,-1.,1.))/3.14159265+0.5); }
vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
`;

export const LOGDEPTH_V_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
export const LOGDEPTH_F_PARS = '#include <logdepthbuf_pars_fragment>\n';

// Earth surface shared: object space normal n, pad at +Y, east +X, south +Z
export const EARTH_COMMON = /* glsl */`
const vec3 E_AXIS = vec3(0., 0.4772, -0.8788); // spin axis -> pad latitude 28.5N
const vec3 E_P0 = vec3(0., 0.8788, 0.4772);
uniform sampler2D tDay; uniform sampler2D tNight; uniform sampler2D tSpec; uniform sampler2D tNorm; uniform sampler2D tClouds; uniform float uTex; uniform float uCloudRot;
vec2 geoUV(vec3 n){ float lat = asin(clamp(dot(n,E_AXIS),-1.,1.)); float lon = -1.40674 + atan(n.x, dot(n,E_P0)); return vec2(lon/6.2831853+0.5, lat/3.14159265+0.5); }
float earthLand(vec3 n){
  float base = sfbm(n*1.9 + vec3(3.1,0.2,7.4), 6) + 0.6*sfbm(n*0.7+vec3(9.,1.,2.),3) - 0.02;
  float a = n.y; // cos angle from pad
  float w = smoothstep(0.9703, 0.99863, a); // 14deg -> 3deg
  float coastKm = n.x*6371. - 3.2;
  float local = -coastKm/60. + 0.35*sfbm(n*40.,4) + 0.1;
  return mix(base, local, w);
}
vec3 earthLandColor(vec3 n, float h){
  float lat = asin(clamp(dot(n,E_AXIS),-1.,1.));
  float alat = abs(lat);
  float m = sfbm(n*7.+vec3(2.,5.,1.),5);
  float arid = smoothstep(0.05,0.45, 0.5*cos(alat*3.6)+0.25 + m*0.5);
  vec3 forest = vec3(0.045,0.075,0.03);
  vec3 grass = vec3(0.11,0.13,0.055);
  vec3 desert = vec3(0.42,0.32,0.19);
  vec3 rock = vec3(0.25,0.22,0.18);
  vec3 c = mix(mix(forest, grass, smoothstep(-0.2,0.3,m)), desert, arid*smoothstep(0.1,0.35,alat+m*0.2)*smoothstep(1.0,0.6,alat));
  c = mix(c, rock, smoothstep(0.35,0.7,h)*0.6);
  float ice = smoothstep(1.13, 1.2, alat + m*0.12);
  c = mix(c, vec3(0.8,0.83,0.86), ice);
  return c;
}
vec3 earthOceanColor(vec3 n, float h){
  float lat = abs(asin(clamp(dot(n,E_AXIS),-1.,1.)));
  vec3 deep = vec3(0.004,0.018,0.045);
  vec3 shallow = vec3(0.02,0.075,0.10);
  vec3 c = mix(deep, shallow, smoothstep(-0.12,0.0,h));
  c = mix(c, vec3(0.75,0.8,0.85), smoothstep(1.2,1.3,lat));
  return c;
}
`;
