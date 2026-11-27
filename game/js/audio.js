/* audio.js — all sound is synthesised with WebAudio: engine hum, wind,
   ring chime, touchdown thud, crash, thunder, drop whistle, fanfares.
   No audio files, no network. */
(function () {
  'use strict';

  const AudioSys = {
    ctx: null, master: null, engineOsc: null, engineGain: null, windSrc: null, windGain: null,
    muted: false, started: false,

    init() {
      if (this.started) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        // Engine: two detuned saws through a lowpass.
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        const osc2 = this.ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.value = 55.7;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 420;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.0;
        this.engineOsc.connect(lp); osc2.connect(lp);
        lp.connect(this.engineGain); this.engineGain.connect(this.master);
        this.engineOsc.start(); osc2.start();
        this.osc2 = osc2;
        // Wind: looped noise buffer through a bandpass.
        const len = this.ctx.sampleRate * 2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.windSrc = this.ctx.createBufferSource();
        this.windSrc.buffer = buf; this.windSrc.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.0;
        this.windSrc.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
        this.windSrc.start();
        this.started = true;
      } catch (e) { /* audio unavailable: game stays silent */ }
    },

    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

    setFlight(throttle, speed, airborne) {
      if (!this.started || this.muted) return;
      const t = this.ctx.currentTime;
      const rpm = 50 + throttle * 95 + speed * 0.25;
      this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.1);
      this.osc2.frequency.setTargetAtTime(rpm * 1.012, t, 0.1);
      this.engineGain.gain.setTargetAtTime(airborne ? 0.05 + throttle * 0.075 : 0.02 + throttle * 0.05, t, 0.15);
      this.windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016), t, 0.2);
    },

    blip(freq, dur, type, vol) {
      if (!this.started || this.muted) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol || 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur);
    },

    chime() { this.blip(880, 0.5, 'sine', 0.3); setTimeout(() => this.blip(1318, 0.6, 'sine', 0.28), 90); },
    thud() { this.blip(70, 0.35, 'triangle', 0.5); },
    crashSound() {
      this.blip(55, 0.9, 'sawtooth', 0.5);
      setTimeout(() => this.blip(38, 1.1, 'sawtooth', 0.45), 120);
    },
    winFanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.55, 'triangle', 0.3), i * 140)); },
    medalFanfare() { [784, 988, 1175].forEach((f, i) => setTimeout(() => this.blip(f, 0.4, 'triangle', 0.26), i * 110)); },

    thunder() {
      if (!this.started || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const len = this.ctx.sampleRate * 1.6;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 220;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
        src.connect(lp); lp.connect(g); g.connect(this.master);
        src.start(t);
      } catch (e) { /* silent */ }
    },

    dropWhistle() {
      if (!this.started || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(1400, t);
        o.frequency.exponentialRampToValueAtTime(500, t + 1.1);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
        o.connect(g); g.connect(this.master);
        o.start(t); o.stop(t + 1.2);
      } catch (e) { /* silent */ }
    },

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
      return this.muted;
    },
  };

  window.ARUNIKA.audio = AudioSys;
})();
