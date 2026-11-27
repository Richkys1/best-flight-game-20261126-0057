// Meridian Ridge Run — sound. One file, one job: every noise the game makes,
// synthesised live with WebAudio. No audio files, no network.
export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineOsc2 = null, engineGain = null;
  let windSrc = null, windGain = null, windFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    // Engine: a sawtooth and a sub square through a low-pass.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    // Wind: looped noise through a band-pass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    started = true;
    return true;
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ctx || !started) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx || !started) return;
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    ensure,
    get started() { return started; },
    setMuted(b) {
      muted = b;
      if (master) master.gain.value = b ? 0 : 0.5;
    },
    get muted() { return muted; },
    setFlight(rpm, speed01, onGround) {
      if (!ctx || !started) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(48 + rpm * 90, t, 0.1);
      engineOsc2.frequency.setTargetAtTime(24 + rpm * 46, t, 0.1);
      engineGain.gain.setTargetAtTime(0.05 + rpm * 0.11, t, 0.1);
      windFilter.frequency.setTargetAtTime(300 + speed01 * 900, t, 0.1);
      windGain.gain.setTargetAtTime(onGround ? speed01 * 0.05 : speed01 * 0.16, t, 0.15);
    },
    chime() { tone(880, 0.35, 'sine', 0.25); tone(1318, 0.5, 'sine', 0.2, 0.09); },
    thud() { noiseBurst(0.25, 0.5, 300); tone(90, 0.3, 'sine', 0.4); },
    bump() { noiseBurst(0.12, 0.25, 500); },
    crash() { noiseBurst(0.8, 0.7, 900); tone(60, 0.9, 'sawtooth', 0.3); },
    click() { tone(1200, 0.06, 'square', 0.08); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.22, i * 0.12)); },
  };
}
