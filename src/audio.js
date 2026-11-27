// Procedural sound: launch rumble + crackle, space drone, cruise whoosh.
export class Sound {
  constructor(){ this.on=false; this.ctx=null; }
  start(){
    if(this.ctx){ this.ctx.resume(); this.on=true; return; }
    const C = this.ctx = new (window.AudioContext||window.webkitAudioContext)();
    const len = C.sampleRate*4; const buf = C.createBuffer(1,len,C.sampleRate); const d=buf.getChannelData(0);
    let last=0; for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.5; }
    const white = C.createBuffer(1,len,C.sampleRate); const dw=white.getChannelData(0); for(let i=0;i<len;i++) dw[i]=Math.random()*2-1;
    const src=(b)=>{ const s=C.createBufferSource(); s.buffer=b; s.loop=true; s.start(); return s; };
    this.master = C.createGain(); this.master.gain.value=0.0; this.master.connect(C.destination);
    // rumble
    const r = src(buf); const lp=C.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=140; this.rumble=C.createGain(); this.rumble.gain.value=0;
    r.connect(lp).connect(this.rumble).connect(this.master);
    // crackle
    const c = src(white); const bp=C.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=900; bp.Q.value=0.7;
    this.crackleAM = C.createGain(); this.crackleAM.gain.value=0; this.crackle=C.createGain(); this.crackle.gain.value=0;
    c.connect(bp).connect(this.crackleAM).connect(this.crackle).connect(this.master);
    // drone
    this.drone=C.createGain(); this.drone.gain.value=0; const dl=C.createBiquadFilter(); dl.type='lowpass'; dl.frequency.value=600; this.droneF=dl;
    for(const [f,t,g] of [[55,'sine',0.5],[82.4,'sine',0.3],[110.3,'triangle',0.12],[164.9,'sine',0.06]]){ const o=C.createOscillator(); o.type=t; o.frequency.value=f; const og=C.createGain(); og.gain.value=g;
      const lfo=C.createOscillator(); lfo.frequency.value=0.05+Math.random()*0.08; const lg=C.createGain(); lg.gain.value=g*0.5; lfo.connect(lg).connect(og.gain); lfo.start(); o.connect(og).connect(dl); o.start(); }
    dl.connect(this.drone).connect(this.master);
    // whoosh
    const w = src(white); const wb=C.createBiquadFilter(); wb.type='bandpass'; wb.frequency.value=400; wb.Q.value=0.5; this.whooshF=wb; this.whoosh=C.createGain(); this.whoosh.gain.value=0;
    w.connect(wb).connect(this.whoosh).connect(this.master);
    this.on=true;
  }
  stop(){ if(this.ctx){ this.master.gain.setTargetAtTime(0,this.ctx.currentTime,0.2); setTimeout(()=>this.ctx&&!this.on&&this.ctx.suspend(),600);} this.on=false; }
  update(p){
    if(!this.on||!this.ctx) return;
    const t=this.ctx.currentTime, k=0.12;
    this.master.gain.setTargetAtTime(0.9,t,0.5);
    this.rumble.gain.setTargetAtTime(p.rumble*1.1,t,k);
    this.crackle.gain.setTargetAtTime(p.rumble*0.35,t,k);
    this.crackleAM.gain.setValueAtTime(Math.random()<0.5?Math.random():0.15, t);
    this.drone.gain.setTargetAtTime(p.space*0.09,t,0.8);
    this.droneF.frequency.setTargetAtTime(300+p.tone*900,t,1.5);
    this.whoosh.gain.setTargetAtTime(p.whoosh*0.12,t,0.2);
    this.whooshF.frequency.setTargetAtTime(250+p.whoosh*900,t,0.3);
  }
}
