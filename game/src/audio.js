// Procedural WebAudio: engine hum tied to throttle, wind, ring chimes,
// parcel whistle, splash and thud, and a small success jingle.
// Nothing starts until a user gesture, and screenshots never need audio.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineSub = null;
  let engineFilter = null;
  let propLfo = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    // A gentle compressor keeps thud plus jingle from clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    master.connect(comp);
    comp.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, gain follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    engineSub = ctx.createOscillator();
    engineSub.type = 'triangle';
    engineSub.frequency.value = 31;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    // Propeller pulse: a three-blade amplitude wobble on the engine tone,
    // its rate tied to throttle in update(), so sound and disc agree.
    const amGain = ctx.createGain();
    amGain.gain.value = 0.78;
    propLfo = ctx.createOscillator();
    propLfo.type = 'sine';
    propLfo.frequency.value = 30;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.22;
    propLfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);
    engineOsc.connect(engineFilter);
    engineSub.connect(engineFilter);
    engineFilter.connect(amGain);
    amGain.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineSub.start();
    propLfo.start();

    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + 0.015);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.03);
      return muted;
    },
    // Continuous engine and wind, called each frame while flying.
    update(throttle, speed, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const engineLevel = flying ? 0.03 + throttle * 0.07 : 0;
      const fundamental = 46 + throttle * 66;
      engineGain.gain.setTargetAtTime(engineLevel, t, 0.12);
      engineOsc.frequency.setTargetAtTime(fundamental, t, 0.12);
      engineSub.frequency.setTargetAtTime(fundamental / 2, t, 0.12);
      engineFilter.frequency.setTargetAtTime(280 + throttle * 760, t, 0.15);
      propLfo.frequency.setTargetAtTime(14 + throttle * 40, t, 0.15);
      windFilter.frequency.setTargetAtTime(380 + speed * 9, t, 0.25);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.085, (speed / 900) ** 1.3) : 0, t, 0.2);
    },
    chime(combo = 1) {
      const base = 660 + Math.min(combo, 8) * 55;
      tone(base, 0.22, 'sine', 0.24);
      tone(base * 1.5, 0.3, 'sine', 0.18, null, 0.07);
    },
    whistle() { tone(1400, 0.7, 'sine', 0.1, 620); },
    splash() { noiseBurst(0.55, 0.3, 900); },
    thud() { noiseBurst(0.28, 0.42, 240); tone(58, 0.3, 'sine', 0.3, 38); },
    jingle() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, null, i * 0.11));
    },
  };
}
