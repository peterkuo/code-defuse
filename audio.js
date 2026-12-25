'use strict';

// Procedural WebAudio synthesizer. Zero external audio files.
const DefuseAudio = (() => {
  const MUTE_KEY = 'code-defuse.muted';
  let ctx = null;
  let noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch {}

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getNoiseBuffer(ac) {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ac.sampleRate * 1.2);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function unlock() {
    ensureContext();
  }

  function tick(urgent = false) {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(urgent ? 1320 : 880, t);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 640 : 420, t + 0.032);
    gain.gain.setValueAtTime(urgent ? 0.11 : 0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  function cut() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    // Crisp metallic snip noise burst
    const noiseNode = ac.createBufferSource();
    noiseNode.buffer = getNoiseBuffer(ac);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, t);
    filter.Q.setValueAtTime(2.6, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    noiseNode.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    noiseNode.start(t);
    noiseNode.stop(t + 0.085);

    // Snip body snap
    const osc = ac.createOscillator();
    const og = ac.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.055);
    og.gain.setValueAtTime(0.11, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(og);
    og.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  function keyPress() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.03);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  function dialClick() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1020, t);
    osc.frequency.exponentialRampToValueAtTime(310, t + 0.022);
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  function moduleSolved() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
    notes.forEach((freq, i) => {
      const start = t + i * 0.07;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.34);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  function strike() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [0, 0.14].forEach(offset => {
      const start = t + offset;
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, start);
      osc.frequency.linearRampToValueAtTime(132, start + 0.11);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, start);
      g.gain.setValueAtTime(0.17, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.115);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  function defused() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const start = t + i * 0.085;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.12, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.65);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.68);
    });
  }

  function explode() {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    // Sub-bass impact drop
    const sub = ac.createOscillator();
    const sg = ac.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    sg.gain.setValueAtTime(0.36, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    sub.connect(sg);
    sg.connect(ac.destination);
    sub.start(t);
    sub.stop(t + 1.1);

    // Filtered noise boom
    const noiseNode = ac.createBufferSource();
    noiseNode.buffer = getNoiseBuffer(ac);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.95);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.32, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    noiseNode.connect(lp);
    lp.connect(ng);
    ng.connect(ac.destination);
    noiseNode.start(t);
    noiseNode.stop(t + 1.15);
  }

  return {
    isMuted,
    setMuted,
    unlock,
    tick,
    cut,
    keyPress,
    dialClick,
    moduleSolved,
    strike,
    defused,
    explode
  };
})();
