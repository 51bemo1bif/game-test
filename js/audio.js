// audio.js — fully procedural WebAudio horror soundscape. No samples: drones,
// floorboard creaks, distant weeping and discordant piano are all synthesized.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.started = false;
    this._ambientTimer = null;
  }

  // Must be called from a user gesture.
  init() {
    if (this.started) return;
    this.started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this._makeNoiseBuffer();
    this._startDrone();
    this._scheduleAmbient();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _makeNoiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // pinkish noise via leaky integrator
      const white = Math.random() * 2 - 1;
      last = last * 0.96 + white * 0.04;
      data[i] = last * 6 + white * 0.12;
    }
  }

  // Update the listener from the camera each frame (main.js passes vectors).
  setListener(pos, fwd, up) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.05);
      l.positionY.setTargetAtTime(pos.y, t, 0.05);
      l.positionZ.setTargetAtTime(pos.z, t, 0.05);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.05);
      l.forwardY.setTargetAtTime(fwd.y, t, 0.05);
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.05);
      l.upX.setTargetAtTime(up.x, t, 0.05);
      l.upY.setTargetAtTime(up.y, t, 0.05);
      l.upZ.setTargetAtTime(up.z, t, 0.05);
    } else if (l.setPosition) {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  _panner(pos) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'exponential';
    p.refDistance = 1.5;
    p.rolloffFactor = 1.6;
    if (pos) p.setPosition(pos.x, pos.y, pos.z);
    p.connect(this.master);
    return p;
  }

  _out(pos) {
    return pos ? this._panner(pos) : this.master;
  }

  // ------------------------------------------------------------ drone bed

  _startDrone() {
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.055, t, 4);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 130;
    g.connect(lp).connect(this.master);

    for (const f of [47, 47.7, 94.4]) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const og = this.ctx.createGain();
      og.gain.value = f > 60 ? 0.3 : 1.0;
      o.connect(og).connect(g);
      o.start();
    }

    // slow breathing LFO on the drone level
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = this.ctx.createGain();
    lfoG.gain.value = 0.02;
    lfo.connect(lfoG).connect(g.gain);
    lfo.start();

    // faint wind: noise through a wandering lowpass
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const wf = this.ctx.createBiquadFilter();
    wf.type = 'lowpass';
    wf.frequency.value = 240;
    const wg = this.ctx.createGain();
    wg.gain.value = 0.012;
    const wLfo = this.ctx.createOscillator();
    wLfo.frequency.value = 0.05;
    const wLfoG = this.ctx.createGain();
    wLfoG.gain.value = 140;
    wLfo.connect(wLfoG).connect(wf.frequency);
    wind.connect(wf).connect(wg).connect(this.master);
    wind.start();
    wLfo.start();
  }

  // ------------------------------------------------------- one-shot events

  footstep(strength = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.7 + Math.random() * 0.25;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260 + Math.random() * 120;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5, 0.2);

    // occasional creak layered on a step
    if (Math.random() < 0.16) this.creak(null, 0.5);
  }

  creak(pos = null, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 14;
    const f0 = 380 + Math.random() * 240;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f0 * 0.4, t + 0.5 + Math.random() * 0.4);
    const g = this.ctx.createGain();
    const dur = 0.5 + Math.random() * 0.6;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.08);
    g.gain.setTargetAtTime(0, t + dur * 0.5, dur * 0.25);
    src.connect(bp).connect(g).connect(this._out(pos));
    src.start(t, Math.random());
    src.stop(t + dur + 0.5);
  }

  doorCreak(pos) {
    if (!this.ctx) return;
    // longer, two-stage creak
    this.creak(pos, 1.4);
    setTimeout(() => this.creak(pos, 0.9), 350);
  }

  weep(pos = null, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pos);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.connect(out);

    // three or four falling sobs
    const sobs = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < sobs; i++) {
      const st = t + i * (0.55 + Math.random() * 0.2);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      const f0 = 620 + Math.random() * 220;
      o.frequency.setValueAtTime(f0, st);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.62, st + 0.5);
      // vibrato
      const vib = this.ctx.createOscillator();
      vib.frequency.value = 5.5 + Math.random() * 1.5;
      const vibG = this.ctx.createGain();
      vibG.gain.value = 22;
      vib.connect(vibG).connect(o.frequency);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.05 * vol, st + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
      o.connect(g).connect(lp);
      o.start(st); o.stop(st + 0.7);
      vib.start(st); vib.stop(st + 0.7);
    }
  }

  pianoNote(freq, when = 0, vol = 0.14, pos = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const out = this._out(pos);
    for (const [mult, amp] of [[1, 1], [2.01, 0.35], [3.03, 0.14]]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq * mult * (1 + (Math.random() - 0.5) * 0.004);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 2.8);
    }
  }

  // Discordant cluster — the signature sting when the house shifts.
  shiftSting(pos = null) {
    if (!this.ctx) return;
    const base = 196 * Math.pow(2, Math.floor(Math.random() * 5) / 12);
    const intervals = [0, 1, 6, 13]; // minor second + tritone = wrongness
    intervals.forEach((semi, i) => {
      this.pianoNote(base * Math.pow(2, semi / 12), i * 0.045, 0.12, pos);
    });
    this.boom(0.9);
  }

  boom(vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(52, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 1.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.34 * vol, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 2.4);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 140;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.2 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    src.connect(f).connect(ng).connect(this.master);
    src.start(t);
    src.stop(t + 1.3);
  }

  pickup() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // reversed-feeling shimmer: rising sine + soft chime
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 1.2);
    this.pianoNote(523.25, 0.15, 0.06);
    this.pianoNote(554.36, 0.22, 0.06); // a semitone off — never comforting
  }

  whisper(pos = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(1800, t);
    const g = this.ctx.createGain();
    g.gain.value = 0;
    // syllable-like amplitude pattern
    let tt = t;
    for (let i = 0; i < 7; i++) {
      const dur = 0.06 + Math.random() * 0.12;
      g.gain.setTargetAtTime(0.02 + Math.random() * 0.02, tt, 0.02);
      tt += dur;
      g.gain.setTargetAtTime(0.002, tt, 0.02);
      tt += 0.03 + Math.random() * 0.05;
      bp.frequency.setTargetAtTime(1200 + Math.random() * 1600, tt, 0.05);
    }
    src.connect(bp).connect(g).connect(this._out(pos));
    src.start(t, Math.random());
    src.stop(tt + 0.4);
  }

  heartbeat(count = 4) {
    if (!this.ctx) return;
    for (let i = 0; i < count; i++) {
      const when = i * 0.9;
      setTimeout(() => this.boom(0.35), when * 1000);
      setTimeout(() => this.boom(0.22), when * 1000 + 180);
    }
  }

  endCrescendo() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // rising shepard-ish swarm
    for (let i = 0; i < 10; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      const f0 = 60 + i * 45;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f0 * 3.2, t + 6);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.028, t + 4.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 7);
      o.connect(f).connect(g).connect(this.master);
      o.start(t); o.stop(t + 7.2);
    }
    this.heartbeat(6);
    setTimeout(() => this.shiftSting(), 5200);
  }

  // ------------------------------------------------- random ambient events

  _scheduleAmbient() {
    const next = () => {
      const delay = 9000 + Math.random() * 14000;
      this._ambientTimer = setTimeout(() => {
        const roll = Math.random();
        const pos = this.randomNearListener();
        if (roll < 0.4) this.creak(pos, 0.9);
        else if (roll < 0.62) this.weep(pos, 0.8);
        else if (roll < 0.8) this.whisper(pos);
        else this.pianoNote(196 * Math.pow(2, Math.floor(Math.random() * 13) / 12), 0, 0.05, pos);
        next();
      }, delay);
    };
    next();
  }

  randomNearListener() {
    if (!this.ctx) return null;
    const l = this.ctx.listener;
    const lx = l.positionX ? l.positionX.value : 0;
    const ly = l.positionY ? l.positionY.value : 1.6;
    const lz = l.positionZ ? l.positionZ.value : 0;
    const a = Math.random() * Math.PI * 2;
    const d = 4 + Math.random() * 7;
    return { x: lx + Math.cos(a) * d, y: ly + (Math.random() - 0.5) * 2, z: lz + Math.sin(a) * d };
  }
}
