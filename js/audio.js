/* Маленький синтезатор на WebAudio: без внешних файлов и без сети. */
(function () {
  'use strict';

  let ac = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); } catch (e) { return null; }
    master = ac.createGain();
    master.gain.value = 0.16;
    master.connect(ac.destination);
    return ac;
  }

  function tone(freq, dur, type, delay, vol, slideTo) {
    if (!enabled) return;
    const a = ensure();
    if (!a) return;
    if (a.state === 'suspended') a.resume();
    const t0 = a.currentTime + (delay || 0);
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol == null ? 0.4 : vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, delay, vol, cutoff) {
    if (!enabled) return;
    const a = ensure();
    if (!a) return;
    const t0 = a.currentTime + (delay || 0);
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff || 1100;
    const g = a.createGain();
    g.gain.value = vol == null ? 0.5 : vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  const SOUNDS = {
    rotate() {
      tone(520, 0.07, 'square', 0, 0.18);
      tone(760, 0.05, 'square', 0.045, 0.1);
    },
    drop() {
      tone(340, 0.16, 'sine', 0, 0.26, 190);
    },
    patch() {
      tone(523, 0.09, 'triangle', 0, 0.34);
      tone(784, 0.16, 'triangle', 0.07, 0.3);
    },
    wrong() {
      tone(220, 0.2, 'sawtooth', 0, 0.2, 120);
      tone(160, 0.24, 'square', 0.08, 0.12, 90);
    },
    fall() {
      tone(300, 0.55, 'sawtooth', 0, 0.2, 55);
      noise(0.25, 0.1, 0.18, 500);
    },
    level() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, 'triangle', i * 0.075, 0.26));
    },
    finish() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', i * 0.12, 0.26));
      noise(0.6, 0.6, 0.2, 1400);
    },
    boom() {
      noise(0.55, 0, 0.26, 900);
      tone(90, 0.4, 'sine', 0, 0.18, 45);
    }
  };

  LB.Audio = {
    play(name) {
      const fn = SOUNDS[name];
      if (!fn || !enabled) return;
      try { fn(); } catch (e) { /* звук не критичен */ }
    },
    init() {
      const a = ensure();
      if (a && a.state === 'suspended') a.resume();
    },
    get enabled() { return enabled; },
    setEnabled(v) {
      enabled = !!v;
      if (enabled) this.init();
    }
  };
})();
