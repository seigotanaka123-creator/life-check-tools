const duration = .19;

function makeCloudLanding(context) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1,Math.ceil(duration*rate),rate);
  const samples = buffer.getChannelData(0);
  const broad = 1-Math.exp(-2*Math.PI*470/rate);
  const bass = 1-Math.exp(-2*Math.PI*82/rate);
  let soft = 0, low = 0;
  for (let i=0;i<samples.length;i++) {
    const time = i/rate;
    const noise = Math.random()*2-1;
    soft += broad*(noise-soft);
    low += bass*(noise-low);
    const attack = Math.min(1,time/.009);
    const tail = Math.exp(-time/.05)*Math.min(1,(duration-time)/.025);
    const thump = Math.sin(2*Math.PI*(79*time+1.45*(1-Math.exp(-time/.038))));
    samples[i] = attack*tail*(2.05*(soft-low)+.23*thump*Math.exp(-time/.044));
  }
  return buffer;
}

function playCloud(context,output,buffer,strength,time){
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=buffer;source.playbackRate.value=1.03-.13*strength;
  gain.gain.value=.30+.25*strength;
  source.connect(gain).connect(output);source.start(time);
}
// A short rounded glide with a soft attack, shared by playback and video export.
function playPairContact(context,output,time){
  const tone=context.createOscillator(), amplitude=context.createGain();
  tone.type='sine';
  tone.frequency.setValueAtTime(285,time);
  tone.frequency.exponentialRampToValueAtTime(353,time+.065);
  tone.frequency.exponentialRampToValueAtTime(215,time+.30);
  amplitude.gain.setValueAtTime(.0001,time);
  amplitude.gain.exponentialRampToValueAtTime(.115,time+.034);
  amplitude.gain.exponentialRampToValueAtTime(.043,time+.14);
  amplitude.gain.exponentialRampToValueAtTime(.0001,time+.32);
  tone.connect(amplitude).connect(output);
  tone.start(time);
  tone.stop(time+.325);
  tone.onended=()=>{tone.disconnect();amplitude.disconnect();};
}

export function createSurfLandingSound() {
  let context, buffer, output, monitoring=true;
  return {
    get context(){return context;},
    tap(target){output.connect(target);},
    untap(target){output.disconnect(target);},
    activate(){this.unlock();},
    setMonitor(enabled){
      if(!output || monitoring===enabled)return;
      if(enabled)output.connect(context.destination);
      else output.disconnect(context.destination);
      monitoring=enabled;
    },
    unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        context ??= new Audio();
        if(!output){output=context.createGain();output.connect(context.destination);}
        buffer ??= makeCloudLanding(context);
        if (context.state!=='running') context.resume().catch(()=>{});
      } catch {
        // The sport remains playable on devices without an audio output.
      }
    },
    signal(kind) {
      if (context?.state !== 'running') return;
      const finish = kind === 'finish', go = kind === 'go';
      const notes = finish ? [659, 831, 988] : [go ? 880 : 494];
      notes.forEach((frequency, i) => {
        const oscillator = context.createOscillator(), gain = context.createGain();
        const start = context.currentTime + i * .095, end = start + (go || finish ? .16 : .09);
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(.085, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, end);
        oscillator.connect(gain).connect(output);
        oscillator.start(start);
        oscillator.stop(end);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      });
    },
    contact(){
      if(context?.state==='running')playPairContact(context,output,context.currentTime);
    },
    play(strength) {
      if(context?.state==='running' && buffer)playCloud(context,output,buffer,strength,context.currentTime);
    },
    async mix(landings,seconds,rate){
      const offline=new OfflineAudioContext(1,Math.ceil(seconds*rate),rate);
      const thump=buffer??makeCloudLanding(offline);
      for(const mark of landings){
        if(mark.kind==='contact')playPairContact(offline,offline.destination,mark.at);
        else playCloud(offline,offline.destination,thump,mark.strength,mark.at);
      }
      return (await offline.startRendering()).getChannelData(0);
    }
  };
}
