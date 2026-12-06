const instruments = {
  piano:['钢琴','C3 G3 C4 G4 C5 G5 C6'],
  violin:['小提琴','G3 C4 G4 C5 G5 C6'],
  flute:['长笛','C4 E4 A4 C5 E5 A5 C6'],
  clarinet:['单簧管','D3 As3 D4 As4 D5 As5 D6'],
  cello:['大提琴','C3 G3 C4 G4 C5'],
  harp:['竖琴','C3 G3 D4 A4 C5 G5 D6'],
  'guitar-acoustic':['木吉他','C3 G3 C4 G4 C5 D5'],
  xylophone:['木琴','G4 C5 G5 C6 G6']
};

class SamplePlayer {
  cache = new Map();
  current = null;
  muted = false;

  samples(instrument) {
    if (!this.cache.has(instrument)) {
      const pitchClasses = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
      const loading = Promise.all(instruments[instrument][1].split(' ').map(async name => {
        const [,pitch,sharp,octave] = /^([A-G])(s?)(\d)$/.exec(name);
        const file = await fetch(`samples/${instrument}/${name}.mp3`);
        if (!file.ok) throw new Error('采样请求失败');
        return {
          midi:12*(Number(octave)+1)+pitchClasses[pitch]+Number(Boolean(sharp)),
          buffer:await this.audio.decodeAudioData(await file.arrayBuffer())
        };
      })).catch(error => {
        this.cache.delete(instrument);
        throw error;
      });
      this.cache.set(instrument,loading);
    }
    return this.cache.get(instrument);
  }

  note(samples, pitch, time, duration, velocity, bus) {
    const sample = samples.reduce((a,b)=>Math.abs(a.midi-pitch)<=Math.abs(b.midi-pitch)?a:b);
    const source = this.audio.createBufferSource();
    const gain = this.audio.createGain();
    source.buffer=sample.buffer;
    source.playbackRate.value=2**((pitch-sample.midi)/12);
    gain.gain.setValueAtTime(0,time);
    gain.gain.linearRampToValueAtTime(velocity,time+.016);
    gain.gain.setTargetAtTime(0,time+duration,.075);
    source.connect(gain).connect(bus);
    source.start(time);
    source.stop(time+duration+.35);
  }

  async start(track, settings, onPulse) {
    this.stop();
    const run={};
    this.current=run;
    try {
      this.audio ??= new AudioContext();
      await this.audio.resume();
      if (this.current!==run) return false;
      while (this.current===run && run.instrument!==settings.instrument) {
        run.instrument=settings.instrument;
        run.samples=await this.samples(run.instrument);
      }
      if (this.current!==run) return false;
      const master=this.audio.createGain();
      const bass=this.audio.createGain();
      bass.connect(master);
      master.connect(this.audio.destination);
      run.master=master;
      run.bass=bass;
      this.setMuted(this.muted);
      this.updateBass(settings.bass);
      const steps=track.bars.flatMap(([root,pitches])=>pitches.map((pitch,index)=>{
        const next=pitches.findIndex((n,i)=>i>index && n!==null);
        return {notes:pitch===null?[]:[pitch].flat(),root:index===0?root:null,
          hold:(next<0?pitches.length:next)-index,bar:pitches.length};
      }));
      let index=0;
      let next=this.audio.currentTime+.035;
      const schedule=()=>{
        const now=this.audio.currentTime;
        if(next<now-.15)next=now+.015;
        while(next<now+.055){
          const step=steps[index%steps.length];
          const duration=track.stepBeats*60/settings.bpm;
          const beat=index*track.stepBeats/settings.meter;
          const strong=Math.abs(beat-Math.round(beat))<.0001;
          if(step.root!==null)this.note(run.samples,step.root,next,step.bar*duration*.78,.37,bass);
          const velocity=.31*(track.dynamics??1)*(1+(strong?settings.accent/100:0))/Math.sqrt(step.notes.length||1);
          for(const midi of step.notes)this.note(run.samples,midi,next,step.hold*duration*.7,velocity,master);
          if(step.notes.length)onPulse(strong);
          next+=duration;
          index++;
        }
      };
      schedule();
      run.timer=setInterval(schedule,20);
      return true;
    } catch(error) {
      if(this.current!==run)return false;
      this.stop();
      throw error;
    }
  }

  async updateInstrument(instrument) {
    const run=this.current;
    if(!run?.master)return;
    const request=Symbol();
    run.request=request;
    try{
      const samples=await this.samples(instrument);
      if(this.current===run && run.request===request){
        run.samples=samples;
        run.instrument=instrument;
      }
    }catch(error){
      if(this.current===run && run.request===request)throw error;
    }
  }

  updateBass(value) {
    this.current?.bass?.gain.setTargetAtTime(value/100,this.audio.currentTime,.04);
  }

  setMuted(muted) {
    this.muted=muted;
    this.current?.master?.gain.setTargetAtTime(muted?0:.62,this.audio.currentTime,.025);
  }

  stop() {
    const run=this.current;
    if(!run)return;
    this.current=null;
    clearInterval(run.timer);
    if(run.master){
      run.master.gain.setTargetAtTime(0,this.audio.currentTime,.012);
      setTimeout(()=>run.master.disconnect(),100);
    }
  }
}
