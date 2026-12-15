import { MODELS, MUSIC, SOUND } from './credits.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmt = t => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };

export class UI {
  constructor(root) {
    this.root = root; this.keys = new Set(); this.pressed = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0; this.drag = false;
    this.touch = { id: null, ox: 0, oy: 0, x: 0, y: 0, camId: null, cx: 0, cy: 0, jump: false };
    this.build();
    this.bind();
  }
  setGame(g) { this.g = g; }

  build() {
    const r = this.root;
    r.innerHTML = `
    <div id="loading" class="screen"><div class="logo">Grudgewood</div><div class="bar"><i></i></div><div class="sub" id="loadtxt">loading</div></div>
    <div id="title" class="screen hidden">
      <div class="logo">Grudgewood</div>
      <div class="tag">After the picnic, walk home.</div>
      <div class="menu" id="mainmenu">
        <button id="b-cont" class="hidden">Continue</button>
        <button id="b-new">New walk</button>
        <button id="b-set">Settings</button>
        <button id="b-cred">Credits</button>
      </div>
      <div class="best" id="best"></div>
      <div class="keys">WASD / arrows move · Shift run · Space jump · mouse look · H hats · Esc pause</div>
    </div>
    <div id="hud" class="hidden">
      <div class="tl"><div id="zname"></div><div class="prog"><i id="pbar"></i></div></div>
      <div class="tr"><div id="deaths"></div><div id="clock"></div></div>
      <div id="lost"></div>
    </div>
    <div id="toast"></div>
    <div id="card"><div class="n" id="cardn"></div><div class="t" id="cardt"></div></div>
    <div id="death" class="hidden"><div class="cause" id="cause"></div><div class="dn" id="dn"></div></div>
    <div id="pause" class="screen dim hidden">
      <div class="h">Paused</div>
      <div class="menu"><button id="p-res">Resume</button><button id="p-cp">Back to checkpoint</button><button id="p-set">Settings</button><button id="p-quit">Quit to title</button></div>
    </div>
    <div id="settings" class="screen dim hidden">
      <div class="h">Settings</div>
      <div class="form">
        <label>Volume <input type="range" id="s-master" min="0" max="1" step="0.05"></label>
        <label>Music <input type="range" id="s-music" min="0" max="1" step="0.05"></label>
        <label>Effects <input type="range" id="s-sfx" min="0" max="1" step="0.05"></label>
        <label>Mouse speed <input type="range" id="s-sens" min="0.3" max="2.5" step="0.1"></label>
        <label class="ck"><input type="checkbox" id="s-inv"> Invert vertical look</label>
        <label class="ck"><input type="checkbox" id="s-shadow"> Shadows</label>
        <label class="ck"><input type="checkbox" id="s-q"> Sharp rendering</label>
      </div>
      <div class="menu"><button id="s-back">Back</button></div>
    </div>
    <div id="credits" class="screen dim hidden"><div class="roll" id="roll"></div><div class="menu foot"><button id="c-back">Back</button></div></div>
    <div id="ending" class="screen dim hidden"></div>
    <div id="touch" class="hidden"><div id="stick"><i></i></div><button id="tjump">Jump</button><button id="tpause">II</button></div>`;
    this.creditsHTML = this.makeCredits();
  }

  makeCredits() {
    const sec = (h, list) => `<h3>${h}</h3>` + list.map(([a, b]) => `<p>${a} <span>— ${b}</span></p>`).join('');
    return `<h2>Grudgewood</h2><p class="small">A walk home through a forest that has opinions.</p>` +
      sec('3D models (CC BY 4.0, Sketchfab)', MODELS) + sec('Music (CC0, OpenGameArt)', MUSIC) + sec('Sound (CC0, OpenGameArt)', SOUND) +
      `<h3>Built with</h3><p>three.js · Vite</p><p class="small">Inspired by the trap-platformer genre and Foddian climbing games.</p>`;
  }

  bind() {
    const on = (id, f) => $(id).addEventListener('click', e => { e.stopPropagation(); this.g && this.g.audio.init(); this.g && this.g.sfx('plop', null, { vol: 0.4, rate: 1.4 }); f(); });
    on('#b-cont', () => { this.title(false); this.g.start(true); this.lock(); });
    let confirmNew = 0;
    on('#b-new', () => {
      if (this.g.save.started && !confirmNew) { confirmNew = 1; $('#b-new').textContent = 'Erase progress?'; setTimeout(() => { confirmNew = 0; $('#b-new').textContent = 'New walk'; }, 3000); return; }
      confirmNew = 0; $('#b-new').textContent = 'New walk'; this.title(false); this.g.start(false); this.lock();
    });
    on('#b-set', () => this.settings(true, 'title'));
    on('#b-cred', () => { $('#roll').innerHTML = this.creditsHTML; this.show('#credits', true); this.show('#title', false); });
    on('#c-back', () => { this.show('#credits', false); this.show('#title', true); });
    on('#p-res', () => { this.g.pause(false); this.lock(); });
    on('#p-cp', () => { this.g.pause(false); this.g.respawn(); this.lock(); });
    on('#p-set', () => this.settings(true, 'pause'));
    on('#p-quit', () => this.g.toTitle());
    on('#s-back', () => this.settings(false));
    const bindS = (id, key, ck) => $(id).addEventListener('input', e => { this.g.settings[key] = ck ? e.target.checked : +e.target.value; this.g.saveSettings(); });
    bindS('#s-master', 'master'); bindS('#s-music', 'music'); bindS('#s-sfx', 'sfx'); bindS('#s-sens', 'sens');
    bindS('#s-inv', 'invertY', 1); bindS('#s-shadow', 'shadows', 1); bindS('#s-q', 'quality', 1);

    window.addEventListener('keydown', e => {
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if ((k === 'Escape' || k === 'KeyP') && this.g && this.g.state === 'play') { this.g.pause(!this.g.paused); if (!this.g.paused) this.lock(); }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); if (this.g && this.g.state === 'play' && !this.g.paused) this.g.pause(true); });
    const cv = this.g?.canvas || document.querySelector('canvas');
    document.addEventListener('mousedown', e => {
      if (e.target.closest('button,input,label,.roll')) return;
      this.drag = true;
      if (this.g && this.g.state === 'play' && !this.g.paused) this.lock();
    });
    document.addEventListener('mouseup', () => this.drag = false);
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement || this.drag) { this.mdx += e.movementX; this.mdy += e.movementY; }
    });
    document.addEventListener('wheel', e => { if (!e.target.closest('.roll,.form')) this.wheel += e.deltaY; }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.g && this.g.state === 'play' && !this.g.paused && !this.unlocking) this.g.pause(true);
      this.unlocking = false;
    });
    // touch
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.isTouch = isTouch;
    const T = this.touch;
    window.addEventListener('touchstart', e => {
      if (!this.g || this.g.state !== 'play' || e.target.closest('button')) return;
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth * 0.45 && T.id == null) { T.id = t.identifier; T.ox = T.x = t.clientX; T.oy = T.y = t.clientY; }
        else if (T.camId == null) { T.camId = t.identifier; T.cx = t.clientX; T.cy = t.clientY; }
      }
    }, { passive: true });
    window.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === T.id) { T.x = t.clientX; T.y = t.clientY; }
        if (t.identifier === T.camId) { this.mdx += (t.clientX - T.cx) * 1.6; this.mdy += (t.clientY - T.cy) * 1.6; T.cx = t.clientX; T.cy = t.clientY; }
      }
    }, { passive: true });
    const end = e => { for (const t of e.changedTouches) { if (t.identifier === T.id) T.id = null; if (t.identifier === T.camId) T.camId = null; } };
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
    $('#tjump').addEventListener('touchstart', e => { e.preventDefault(); T.jump = true; this.pressed.add('Space'); });
    $('#tjump').addEventListener('touchend', e => { e.preventDefault(); T.jump = false; });
    $('#tpause').addEventListener('touchstart', e => { e.preventDefault(); if (this.g.state === 'play') this.g.pause(!this.g.paused); });
  }

  lock() {
    if (this.isTouch) return;
    const c = document.querySelector('canvas');
    try { const p = c.requestPointerLock && c.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  }

  input(dt) {
    const k = this.keys, P = this.pressed;
    let x = 0, z = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) z += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) z -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    let run = k.has('ShiftLeft') || k.has('ShiftRight');
    let jump = P.has('Space');
    let rx = this.mdx, ry = this.mdy;
    if (k.has('KeyQ')) rx -= 500 * dt; if (k.has('KeyE')) rx += 500 * dt;
    const T = this.touch;
    if (T.id != null) {
      const dx = T.x - T.ox, dy = T.y - T.oy, l = Math.hypot(dx, dy), m = 60;
      x = dx / Math.max(m, l) * Math.min(1, l / m); z = -dy / Math.max(m, l) * Math.min(1, l / m);
      run = l > m * 0.95;
      $('#stick i').style.transform = `translate(${dx / Math.max(1, l) * Math.min(l, m)}px, ${dy / Math.max(1, l) * Math.min(l, m)}px)`;
    } else if (this.isTouch) $('#stick i').style.transform = '';
    // gamepad
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g) : null;
    if (gp) {
      const dz = v => Math.abs(v) < 0.18 ? 0 : v;
      if (dz(gp.axes[0]) || dz(gp.axes[1])) { x = dz(gp.axes[0]); z = -dz(gp.axes[1]); }
      rx += dz(gp.axes[2] || 0) * 900 * dt; ry += dz(gp.axes[3] || 0) * 600 * dt;
      const b = i => gp.buttons[i] && gp.buttons[i].pressed;
      if (b(0) && !this.gpA) jump = true; this.gpA = b(0);
      if (b(7) || b(5) || b(10)) run = true;
      if (b(9) && !this.gpStart && this.g.state === 'play') this.g.pause(!this.g.paused); this.gpStart = b(9);
    }
    const out = { x, z, run, jump, rx, ry, zoom: this.wheel, hat: P.has('KeyH'), skip: P.size > 0 || this.drag };
    this.mdx = 0; this.mdy = 0; this.wheel = 0; P.clear();
    return out;
  }

  show(id, on) { $(id).classList.toggle('hidden', !on); }
  loading(k, label) {
    $('#loading .bar i').style.width = Math.round(k * 100) + '%';
    $('#loadtxt').textContent = label === 'done' ? '' : 'loading ' + label;
    if (label === 'done') { this.show('#loading', false); this.title(true); }
  }
  title(on) {
    this.show('#title', on);
    if (on && this.g) {
      const s = this.g.save;
      this.show('#b-cont', s.started && !s.finished);
      $('#best').textContent = s.best ? `Got home in ${fmt(s.best.time)} with ${s.best.deaths} deaths.` : '';
    }
  }
  hud(on) { this.show('#hud', on); this.show('#touch', on && this.isTouch); }
  updateHud(save, prog, zname) {
    if (this._z !== zname) { $('#zname').textContent = zname; this._z = zname; }
    $('#pbar').style.width = (prog * 100).toFixed(1) + '%';
    const d = 'Deaths ' + save.deaths; if (this._d !== d) { $('#deaths').textContent = d; this._d = d; }
    const t = fmt(save.time); if (this._t !== t) { $('#clock').textContent = t; this._t = t; }
  }
  toast(t) {
    if (!t) return;
    const e = $('#toast'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
  }
  zoneCard(name, i) {
    $('#cardn').textContent = (i + 1) + ' / 12'; $('#cardt').textContent = name;
    const c = $('#card'); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
  }
  lost(m) {
    const e = $('#lost'); e.textContent = '−' + Math.round(m) + ' m'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
  }
  death(cause, n) { $('#cause').textContent = cause; $('#dn').textContent = '#' + n; const e = $('#death'); e.classList.add('hidden'); void e.offsetWidth; this.show('#death', true); }
  hideDeath() { this.show('#death', false); }
  pause(on) {
    this.show('#pause', on);
    if (on) { this.unlocking = true; if (document.pointerLockElement) document.exitPointerLock(); else this.unlocking = false; }
    if (!on) this.show('#settings', false);
  }
  settings(on, from) {
    if (on) {
      this.from = from; const s = this.g.settings;
      $('#s-master').value = s.master; $('#s-music').value = s.music; $('#s-sfx').value = s.sfx; $('#s-sens').value = s.sens;
      $('#s-inv').checked = s.invertY; $('#s-shadow').checked = s.shadows; $('#s-q').checked = !!s.quality;
      this.show(from === 'title' ? '#title' : '#pause', false);
    } else this.show(this.from === 'title' ? '#title' : '#pause', true);
    this.show('#settings', on);
  }
  credits(on, fake) {
    const c = $('#credits');
    if (on) {
      $('#roll').innerHTML = `<h1>Home.</h1>` + this.creditsHTML;
      c.classList.add('rolling'); this.show('#credits', true); this.show('#hud', false);
      $('#c-back').parentElement.classList.toggle('hidden', !!fake);
      const roll = $('#roll'); roll.scrollTop = 0;
      clearInterval(this.rollI); this.rollI = setInterval(() => roll.scrollTop += 1, 30);
    } else {
      clearInterval(this.rollI); c.classList.remove('rolling'); this.show('#credits', false); this.show('#hud', true);
      $('#c-back').parentElement.classList.remove('hidden');
    }
  }
  ending(s) {
    const e = $('#ending');
    const hats = s.hats.length;
    e.innerHTML = `<div class="h big">Home.</div>
      <div class="stats">
        <p><b>${fmt(s.time)}</b> walking</p><p><b>${s.deaths}</b> deaths</p>
        <p><b>${s.falls}</b> falls</p><p><b>${Math.round(s.lost)} m</b> lost to falling</p><p><b>${hats} / 4</b> hats</p>
      </div>
      <div class="roll short">${this.creditsHTML}</div>
      <div class="menu"><button id="e-title">Title</button></div>`;
    this.show('#hud', false); this.show('#ending', true);
    $('#e-title').addEventListener('click', () => { this.show('#ending', false); this.g.newGame(); this.g.save.started = false; this.g.save.best = s.best; this.g.persist(); this.g.toTitle(); });
  }
}
