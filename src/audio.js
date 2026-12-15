// WebAudio: lazy-decoded buffers, distance-attenuated one-shots, crossfaded music & ambience.
const SFX = {
  step_grass: ['step_grass1', 'step_grass2', 'step_grass3'], step_stone: ['step_stone1', 'step_stone2', 'step_stone3'],
  step_snow: ['step_snow01', 'step_snow02', 'step_snow03'], step_wet: ['step_wet01', 'step_wet02', 'step_wet03'], step_wood: ['step_wood01', 'step_wood02', 'step_wood03', 'step_wood04'],
  punch: ['punch1', 'punch2', 'punch3', 'punch4'], woodhit: ['woodhit1', 'woodhit3', 'woodhit5', 'woodhit8'], crack: ['crack1', 'crack2', 'crack3'],
  woodfall: ['woodfall1', 'woodfall2'], woodbreak: ['woodbreak1', 'woodbreak2'], woodslam: ['woodslam'], squeak: ['squeak'],
  explosion: ['explosion'], shot: ['shot1', 'shot2'], splash: ['splash1', 'splash2'], boing: ['boing1', 'boing2'], boinglong: ['boinglong'],
  plop: ['plop1', 'plop2'], bell: ['bell'], belllong: ['belllong'], gong: ['gong'], weird: ['weird'], slam: ['slam1', 'slam2'], thud: ['thud1', 'thud2'],
  whoosh: ['whoosh1', 'whoosh2'], whooshlong: ['whooshlong'], stones: ['stones1', 'stones2'], thunder: ['thunder'], creak: ['creak1', 'creak2', 'creak3'],
  chop: ['chop'], cloth: ['cloth1', 'cloth2'], coins: ['coins'], paper: ['paper'],
};

export class Audio {
  constructor() {
    this.ctx = null; this.buf = {}; this.loading = {}; this.listener = { x: 0, y: 0, z: 0 };
    this.vol = { master: 0.8, music: 0.55, sfx: 0.9 };
    this.music = null; this.amb = null; this.musicName = null; this.ambName = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.vol.master; this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
    this.musBus = this.ctx.createGain(); this.musBus.gain.value = this.vol.music; this.musBus.connect(this.master);
    for (const k in SFX) for (const n of SFX[k]) this.get(n);
  }
  setVol(k, v) { this.vol[k] = v; if (!this.ctx) return; ({ master: this.master, music: this.musBus, sfx: this.sfxBus })[k].gain.value = v; }
  get(name) {
    if (this.buf[name]) return Promise.resolve(this.buf[name]);
    if (this.loading[name]) return this.loading[name];
    this.loading[name] = fetch('./assets/audio/' + name + '.mp3').then(r => r.arrayBuffer()).then(a => this.ctx.decodeAudioData(a)).then(b => (this.buf[name] = b)).catch(() => null);
    return this.loading[name];
  }
  play(kind, pos, opts = {}) {
    if (!this.ctx) return;
    const list = SFX[kind] || [kind];
    const name = list[Math.floor(Math.random() * list.length)];
    const b = this.buf[name]; if (!b) { this.get(name); return; }
    let vol = opts.vol ?? 1;
    let pan = 0;
    if (pos) {
      const dx = pos.x - this.listener.x, dy = pos.y - this.listener.y, dz = pos.z - this.listener.z;
      const d = Math.hypot(dx, dy, dz);
      const range = opts.range || 40;
      vol *= Math.max(0, 1 - d / range) ** 1.5;
      if (vol < 0.01) return;
      pan = Math.max(-0.8, Math.min(0.8, (dx * this.rx + dz * this.rz) / Math.max(4, d)));
    }
    const src = this.ctx.createBufferSource(); src.buffer = b;
    src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() - 0.5) * (opts.jitter ?? 0.12));
    const g = this.ctx.createGain(); g.gain.value = vol;
    let node = g;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    src.connect(g); node.connect(this.sfxBus); src.start();
    return src;
  }
  setListener(p, camYaw) { this.listener.x = p.x; this.listener.y = p.y; this.listener.z = p.z; this.rx = Math.cos(camYaw); this.rz = -Math.sin(camYaw); }
  async _loop(slot, name, vol, fade = 2.5) {
    if (!this.ctx) return;
    const cur = this[slot];
    if ((slot === 'music' ? this.musicName : this.ambName) === name) return;
    if (slot === 'music') this.musicName = name; else this.ambName = name;
    if (cur) { const t = this.ctx.currentTime; cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(cur.g.gain.value, t); cur.g.gain.linearRampToValueAtTime(0, t + fade); cur.src.stop(t + fade + 0.1); this[slot] = null; }
    if (!name) return;
    const b = await this.get(name); if (!b) return;
    if ((slot === 'music' ? this.musicName : this.ambName) !== name) return;
    const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(slot === 'music' ? this.musBus : this.sfxBus);
    src.start(); g.gain.linearRampToValueAtTime(vol, this.ctx.currentTime + fade);
    this[slot] = { src, g };
  }
  setMusic(name, vol = 0.8) { return this._loop('music', name, vol); }
  setAmb(name, vol = 0.35) { return this._loop('amb', name, vol, 3); }
  duck(on) { if (!this.ctx) return; const t = this.ctx.currentTime; this.musBus.gain.cancelScheduledValues(t); this.musBus.gain.linearRampToValueAtTime(on ? this.vol.music * 0.25 : this.vol.music, t + 0.4); }
}
