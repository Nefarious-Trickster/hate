import * as THREE from 'three';
import { buildLayout, trailPos, idxAt, ZONES } from './layout.js';
import { buildTerrain, heightAt, cellInfo } from './terrain.js';
import { Assets } from './assets.js';
import { buildTerrainMesh, buildWater, animateWater, Sky, Atmosphere, decorate, buildClouds } from './world.js';
import { Physics } from './physics.js';
import { Player } from './player.js';
import { OrbitCam } from './camera.js';
import { Audio } from './audio.js';
import { FX } from './fx.js';
import { zoneContent, instantiate } from './zones.js';
import { Watcher, Flag } from './traps.js';

const SAVE_KEY = 'grudgewood-save-v1';
const PAL = {
  meadow: { trap: 'broad', shrub: 'round', bigBush: 'round2', leaf: [0x6fb34a, 0x8fcc5a, 0x5a9a3a], floorDeco: 'leafy' },
  pine: { trap: 'pine2', shrub: 'bush2', bigBush: 'round', leaf: [0x3f7f3a, 0x5a9a45, 0x2f6a30], floorDeco: 'leafy' },
  cliff: { trap: 'pine1', shrub: 'bush', bigBush: 'round', leaf: [0x6fa34a, 0x8fbf55], floorDeco: 'leafy' },
  mush: { trap: 'broad', shrub: 'round', bigBush: 'round2', leaf: [0x7fbf4d, 0xe05a4a, 0xf4e6d0], floorDeco: 'leafy' },
  swamp: { trap: 'dead1', shrub: 'bush2', bigBush: 'round2', leaf: [0x6b7a3c, 0x4f5a2c, 0x8a7552], floorDeco: 'leafy' },
  orchard: { trap: 'appleTree', shrub: 'fruitBush', bigBush: 'round', leaf: [0x7fbf4d, 0xd94b3d, 0x9fd05a], floorDeco: 'leafy' },
  lagoon: { trap: 'poplar', shrub: 'bush', bigBush: 'round', leaf: [0x6fbf4a, 0x9fd05a], floorDeco: 'leafy' },
  autumn: { trap: 'broadO', shrub: 'bushO', bigBush: 'roundO', leaf: [0xe0902a, 0xc8552a, 0xf2b84a], floorDeco: 'leafy' },
  dead: { trap: 'dead1', shrub: 'bushR', bigBush: 'roundR', leaf: [0x6b5a44, 0x8a7a62, 0x4a4036], floorDeco: 'leafy' },
  watch: { trap: 'pine1b', shrub: 'bush2', bigBush: 'round2', leaf: [0x2f5a3a, 0x3f6a48], floorDeco: 'leafy' },
  snow: { trap: 'spine1', shrub: 'sround', bigBush: 'sround2', leaf: [0xffffff, 0xdfeaf2, 0x5a8a5a], floorDeco: 'leafy' },
  summit: { trap: 'spine2', shrub: 'sround', bigBush: 'sround2', leaf: [0xffffff, 0xdfeaf2], floorDeco: 'leafy' },
};

export class Game {
  constructor(canvas, ui) {
    this.ui = ui; this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1400);
    this.audio = new Audio();
    this.assets = new Assets();
    this.time = 0; this.paused = false; this.state = 'loading';
    this.projectiles = []; this.camDir = new THREE.Vector3(0, 0, -1);
    this.si = 0; this.playerS = 0; this.zone = 0; this.settled = 0;
    this.save = this.load();
    this.settings = Object.assign({ master: 0.8, music: 0.55, sfx: 0.9, sens: 1, invertY: false, shadows: true, quality: 1 }, (() => { try { return JSON.parse(localStorage.getItem('grudgewood-settings') || '{}') || {}; } catch (e) { return {}; } })());
    window.addEventListener('resize', () => this.resize()); this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  async init() {
    this.ui.loading(0, 'models');
    await this.assets.load((k, f) => this.ui.loading(k * 0.8, f));
    this.ui.loading(0.82, 'terrain'); await frame();
    const L = this.L = buildLayout();
    const T = this.T = buildTerrain(L);
    this.ui.loading(0.9, 'forest'); await frame();
    const scene = this.scene;
    this.sky = new Sky(scene);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x5a6a3a, 1.1); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 160;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun); scene.add(sun.target);
    this.atmo = new Atmosphere(scene, this.sky, this.hemi, sun);
    buildTerrainMesh(T, scene);
    this.water = buildWater(T, scene);
    this.waterPads = L.pads.filter(p => p.kind === 'water').map(p => ({ ...p, ca: Math.cos(p.ang), sa: Math.sin(p.ang) }));
    this.phys = new Physics(T);
    this.fx = new FX(scene);
    this.player = new Player(this.assets, this.phys, scene);
    this.cam = new OrbitCam(this.camera, T);
    this.flagHopsDone = this.save.flagHops;

    const content = zoneContent(L);
    const excl = content.filter(o => o.kind !== 'sign' && o.kind !== 'hat').map(o => { const p = trailPos(L, o.s); return { x: p.x, z: p.z, r: 3.5 }; });
    const pic = L.marks.picnic; excl.push({ x: pic.x - 10, z: pic.z + 4, r: 9 });
    const e = L.marks.end; excl.push({ x: e.x + Math.sin(e.h * Math.PI / 180) * 8, z: e.z - Math.cos(e.h * Math.PI / 180) * 8, r: 14 });
    const fh = L.marks.fakeHome; excl.push({ x: fh.x, z: fh.z, r: 16 });
    this.deco = decorate(T, this.assets, scene, this.phys, excl); this.cullT = 0;
    this.clouds = buildClouds(T, this.assets, scene);
    this.placePicnic();
    // lily pads floating on the swamp
    for (const w of this.waterPads) {
      if (ZONES[w.zone].id !== 'swamp') continue;
      for (let k = 0; k < 70; k++) {
        const lx = (Math.random() - 0.5) * w.w, lz = (Math.random() - 0.5) * w.l;
        const x = w.cx + lx * w.ca - lz * w.sa, z = w.cz + lx * w.sa + lz * w.ca;
        const c = cellInfo(T, x, z); if (c < 0 || T.kind[c] !== 4) continue;
        const m = this.assets.make('lily', ['Lilly', 'Lilly', 'LillyRotted', 'Flower'][k % 4], { w: 0.9 + Math.random() * 1.2 });
        m.position.set(x, w.surface + 0.03, z); m.rotation.y = Math.random() * 6; m.traverse(o => o.castShadow = false); scene.add(m);
      }
    }
    this.traps = instantiate(this, content);
    this.flags = this.traps.filter(t => t instanceof Flag);
    for (const f of this.flags) if (this.save.lit[f.idx] != null) f.setLit(true);
    this.player.setHat(this.save.hat || 'cap');
    this.ui.loading(1, 'done');
    this.state = 'title';
    this.titleT = 0;
    this.spawnAtSave();
    this.renderer.compile(scene, this.camera);
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  placePicnic() {
    const p = this.L.marks.picnic;
    const set = this.assets.make('picnicSet'); set.position.set(p.x - 7, 0, p.z + 5); set.rotation.y = 0.3; this.scene.add(set);
    const basket = this.assets.make('fruits', 'Object_9', { w: 1.3 }); basket.position.set(p.x - 6.2, 0.02, p.z + 5.6); this.scene.add(basket);
    const wm = this.assets.make('fruits', 'Object_11', { h: 0.35 }); wm.position.set(p.x - 7.6, 0.02, p.z + 4.4); this.scene.add(wm);
    const ap = this.assets.make('fruits', 'Object_2', { h: 0.12 }); ap.position.set(p.x - 6.0, 0.1, p.z + 5.4); this.scene.add(ap);
  }

  // ---------- persistence ----------
  load() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) return s; } catch (e) { }
    return this.fresh();
  }
  fresh() { return { v: 1, lit: {}, deaths: 0, time: 0, hats: [], hat: 'cap', flagHops: {}, zd: {}, fakeDone: false, maxS: 0, lost: 0, falls: 0, finished: false, best: null, started: false }; }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { } }
  saveSettings() { try { localStorage.setItem('grudgewood-settings', JSON.stringify(this.settings)); } catch (e) { } this.applySettings(); }
  applySettings() {
    const s = this.settings;
    this.audio.setVol('master', s.master); this.audio.setVol('music', s.music); this.audio.setVol('sfx', s.sfx);
    this.cam.sens = s.sens; this.renderer.shadowMap.enabled = s.shadows; this.sun.castShadow = s.shadows;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, s.quality ? 1.75 : 1)); this.resize();
  }
  hasHat(h) { return this.save.hats.includes(h); }

  newGame() {
    const best = this.save.best;
    this.save = this.fresh(); this.save.best = best; this.flagHopsDone = this.save.flagHops;
    for (const f of this.flags) { f.setLit(false); f.reset(); }
    for (const t of this.traps) { if (t.fooled) t.fooled = false; if (t.kind0 === 'hat') { t.taken = false; t.m.visible = true; } if (t.kind0 === 'bounce' && t.o0) t.o = t.o0; if (t.kind0 === 'fakehome') t.state = 'idle'; if (t.kind0 === 'home') t.state = 'idle'; if (t.kind0 === 'flag') t.kind = t.o.kind || 'real'; if (t.kind0 === 'thief') { t.state = 'idle'; if (t.hat) t.hat.visible = false; } }
    this.player.hatOff = false; this.player.setHat('cap');
    this.spawnAtSave();
  }

  // ---------- trail helpers used by traps ----------
  at(s, side = 0, up = 0) {
    const p = trailPos(this.L, s, side, up);
    const v = new THREE.Vector3(p.x, p.y, p.z); v.h = p.h;
    if (Math.abs(side) > this.L.w[p.i] / 2 + 0.3) v.y = heightAt(this.T, p.x, p.z) + up;
    return v;
  }
  width(s) { return this.L.w[idxAt(this.L, s)]; }
  uphillSide(s) {
    const w = this.width(s) / 2 + 6;
    const a = trailPos(this.L, s, w), b = trailPos(this.L, s, -w);
    return heightAt(this.T, a.x, a.z) > heightAt(this.T, b.x, b.z) ? 1 : -1;
  }
  downhillSide(s) { return -this.uphillSide(s); }
  palette(s) {
    const z = this.L.zone[idxAt(this.L, s)];
    const b = ZONES[z].id;
    const biome = PAL[b];
    if (!biome._c) { const bb = this.biomeCols(z); biome.path = bb.path; biome.pathDark = new THREE.Color(bb.path).multiplyScalar(0.6).getHex(); biome._c = true; }
    return biome;
  }
  biomeCols(z) { return { path: [0xc9a06a, 0xb48c5a, 0xc2a27a, 0xa98a6e, 0x8a7552, 0xd1a970, 0xead7a0, 0x9c6b45, 0x7a6650, 0x6b5a4a, 0xbfc9d1, 0xc7ced4][z] }; }

  sfx(kind, pos, opts) { return this.audio.play(kind, pos, opts); }
  toast(t) { this.ui.toast(t); }

  knock(vx, vy, vz, minT = 0.7) {
    if (this.player.mode === 'dead' || this.player.mode === 'frozen') return;
    this.player.knock(vx, vy, vz, minT);
    this.knockS = this.playerS;
  }

  kill(cause, type) {
    const pl = this.player;
    if (this.state !== 'play' || !pl.kill()) return;
    this.save.deaths++; this.save.zd = this.save.zd || {}; this.save.zd[this.zone] = (this.save.zd[this.zone] || 0) + 1; this.persist();
    if (type === 'crush') { pl.body.scale.set(1.25, 0.18, 1.25); this.sfx('slam', pl.pos, { vol: 0.8 }); }
    if (type === 'drown') { this.sfx('splash', pl.pos, { vol: 1 }); pl.vel.set(0, -1.2, 0); }
    if (type === 'spike') this.sfx('punch', pl.pos, { vol: 1 });
    if (type === 'fall') this.sfx('whooshlong', pl.pos, { vol: 0.6 });
    this.fx.burst(pl.center, [0xffffff, 0xd94b3d], 14, 3);
    this.deadT = 0; this.cam.shake(0.4);
    this.ui.death(cause, this.save.deaths);
    this.audio.duck(true);
  }

  checkpoint(flag) {
    flag.setLit(true);
    const fs = flag.s + (flag.hopN || 0) * (flag.o.hopLen ?? 14);
    this.save.lit[flag.idx] = { s: fs, side: flag.side || 0 };
    this.persist();
    this.sfx('bell', flag.root.position, { vol: 0.8 });
    this.fx.burst(flag.root.position.clone().setY(flag.root.position.y + 2.2), [0x4fbf5a, 0xffffff, 0xf2d04a], 24, 3);
    this.ui.toast('Checkpoint');
  }

  makeHatCopy() {
    const pl = this.player;
    if (pl.hatName !== 'cap') {
      const map = { cowboy: 'hatCowboy', knit: 'hatKnit', top: 'hatTop', party: 'hatParty' };
      return this.assets.make(map[pl.hatName]);
    }
    const g = new THREE.Group();
    const s = new THREE.Vector3(); pl.model.getWorldScale(s);
    const box = new THREE.Box3();
    for (const m of pl.capMeshes) {
      const mesh = new THREE.Mesh(m.geometry, m.material); mesh.castShadow = true;
      g.add(mesh); m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox);
    }
    const c = box.getCenter(new THREE.Vector3());
    for (const m of g.children) m.position.set(-c.x, -box.min.y, -c.z);
    const wrap = new THREE.Group(); wrap.add(g); g.scale.copy(s);
    return wrap;
  }

  gotHat(h) {
    if (!this.save.hats.includes(h)) this.save.hats.push(h);
    this.save.hat = h; this.player.setHat(h); this.player.hatOff = false; this.persist();
    this.sfx('coins', this.player.pos, { vol: 1 });
    const names = { cowboy: 'cowboy hat', knit: 'woolly hat', top: 'top hat', party: 'party hat' };
    this.ui.toast('Found a ' + names[h] + '. [H] to change hats.');
  }
  cycleHat() {
    if (this.player.hatOff) return;
    const list = ['cap', ...this.save.hats];
    const i = list.indexOf(this.save.hat || 'cap');
    this.save.hat = list[(i + 1) % list.length]; this.player.setHat(this.save.hat); this.persist();
    this.sfx('cloth', this.player.pos, { vol: 0.6 });
  }

  // ---------- projectiles ----------
  shoot(o) {
    let m;
    if (o.model === 'coconut') m = this.assets.make('fruits', 'Object_6', { h: 0.5 });
    else if (o.model === 'apple') m = this.assets.make('fruits', 'Object_2', { h: 0.4 });
    else if (o.model === 'spikeball') { m = this.assets.make('spikeball'); m.scale.multiplyScalar(0.7); }
    else { m = this.bolt(); }
    m.position.copy(o.pos); this.scene.add(m);
    if (o.model === 'bolt') m.lookAt(o.pos.clone().add(o.vel));
    this.projectiles.push({ ...o, m, pos: o.pos.clone(), vel: o.vel.clone(), t: 0 });
  }
  bolt() {
    if (!this._bolt) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), new THREE.MeshLambertMaterial({ color: 0x8b6a45 })); shaft.rotation.x = Math.PI / 2; g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), new THREE.MeshLambertMaterial({ color: 0x777777 })); tip.rotation.x = Math.PI / 2; tip.position.z = 0.4; g.add(tip);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.12), new THREE.MeshLambertMaterial({ color: 0xd94b3d })); fl.position.z = -0.3; g.add(fl);
      this._bolt = g;
    }
    return this._bolt.clone();
  }
  updateProjectiles(dt) {
    const pl = this.player, c = pl.center;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const o = this.projectiles[i];
      o.t += dt; o.vel.y -= o.grav * dt; o.pos.addScaledVector(o.vel, dt);
      o.m.position.copy(o.pos);
      if (o.model === 'bolt') o.m.lookAt(o.pos.clone().add(o.vel)); else { o.m.rotation.x += dt * 5; o.m.rotation.z += dt * 3; }
      let done = false;
      const alive = pl.mode === 'play' || pl.mode === 'ragdoll' || pl.mode === 'getup';
      if (alive && o.pos.distanceTo(c) < o.r + 0.38) {
        if (o.explode) this.explode(o.pos, o.explode, o.cause);
        else { o.kind && o.kind(o); if (o.hitSfx) this.sfx(o.hitSfx, o.pos, { vol: 1 }); this.fx.burst(o.pos, [0xffffff, 0xcfc08a], 8, 3); }
        done = true;
      } else if (o.pos.y < heightAt(this.T, o.pos.x, o.pos.z) + o.r * 0.4) {
        if (o.explode) this.explode(o.pos, o.explode, o.cause);
        else { if (o.hitSfx || o.sfx) this.sfx(o.hitSfx || o.sfx, o.pos, { vol: 0.6 }); this.fx.burst(o.pos, [0x9c8466, 0xb9a585], 6, 2); }
        done = true;
      } else if (o.t > o.life) done = true;
      if (done) { this.scene.remove(o.m); this.projectiles.splice(i, 1); }
    }
  }
  explode(p, radius, cause) {
    this.sfx('explosion', p, { vol: 1, range: 70 }); this.cam.shake(0.7);
    this.fx.burst(p, [0xff9a3a, 0xffd34a, 0x777777, 0x444444], 40, 7, { spread: 1 });
    const pl = this.player, c = pl.center, d = p.distanceTo(c);
    if (d < radius * 0.45) { this.kill(cause || 'Exploded.', 'blast'); return; }
    if (d < radius * 1.8) {
      let dx = c.x - p.x, dz = c.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const f = 6 + 10 * (1 - d / (radius * 1.8));
      this.knock(dx * f, 8, dz * f, 0.7);
    }
  }

  // ---------- story beats ----------
  fakeEnding(on) {
    this.fakeOn = on;
    if (on) {
      this.player.mode = 'frozen'; this.player.play('Idle');
      this.ui.credits(true, true);
      this.audio.setMusic('m_end');
      this.savedMusic = ZONES[this.zone].music;
    } else {
      this.ui.credits(false);
      this.sfx('squeak', this.player.pos, { vol: 1, rate: 0.6 });
      this.audio.setMusic(null);
      setTimeout(() => this.audio.setMusic(this.savedMusic), 2500);
      this.player.mode = 'play';
      this.ui.toast('Not your house.');
    }
  }
  finish() {
    this.state = 'ending'; this.player.mode = 'frozen'; this.player.play('Idle');
    const e = this.L.marks.end, fx = Math.sin(e.h * Math.PI / 180), fz = -Math.cos(e.h * Math.PI / 180);
    this.cam.override = { pos: new THREE.Vector3(e.x - fx * 8 - fz * 9, e.y + 4, e.z - fz * 8 + fx * 9), look: new THREE.Vector3(e.x + fx * 6, e.y + 2, e.z + fz * 6), speed: 1.2 };
    this.save.finished = true;
    if (!this.save.best || this.save.time < this.save.best.time) this.save.best = { time: this.save.time, deaths: this.save.deaths };
    this.persist();
    this.audio.setMusic('m_end'); this.audio.setAmb(null);
    this.sfx('belllong', null, { vol: 0.7 });
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => this.ui.ending(this.save), 1800);
  }
  onCatapult() { this.noFallT = 7; }

  // ---------- spawning ----------
  bestCheckpoint(maxS) {
    let best = null;
    for (const k in this.save.lit) { const c = this.save.lit[k]; if (c.s <= maxS && (!best || c.s > best.s)) best = c; }
    return best;
  }
  spawnAtSave() {
    const c = this.bestCheckpoint(1e9);
    this.spawnAt(c ? c.s + 1.2 : 1.5);
  }
  spawnAt(s) {
    const p = this.at(s); p.y += 0.05;
    const h = p.h;
    this.player.body.scale.set(1, 1, 1);
    if (this.fakeOn) { this.fakeOn = false; this.ui.credits(false); }
    this.player.spawn(p, Math.atan2(Math.sin(h), -Math.cos(h)));
    this.cam.yaw = -h; this.cam.pitch = 0.32; this.cam.snap(p);
    for (const t of this.traps) t.reset();
    for (const o of this.projectiles) this.scene.remove(o.m); this.projectiles.length = 0;
    this.si = idxAt(this.L, s); this.playerS = s; this.zone = this.L.zone[this.si]; this.knockS = null; this.anchorS = null; this.settled = 0; this.safeY = p.y; this.noFallT = 0;
    this.audio.duck(false);
  }
  respawn() {
    const c = this.bestCheckpoint(1e9);
    this.spawnAt(c ? c.s + 1.2 : 1.5);
    this.ui.hideDeath();
  }

  // ---------- flow ----------
  start(cont) {
    this.audio.init(); this.applySettings();
    if (!cont) this.newGame();
    this.save.started = true; this.persist();
    this.state = 'play'; this.cam.override = null; this.paused = false;
    this.audio.setMusic(ZONES[this.zone].music); this.audio.setAmb(ZONES[this.zone].amb);
    this.ui.hud(true);
    this.ui.zoneCard(ZONES[this.zone].name, this.zone);
  }
  pause(on) {
    if (this.state !== 'play' || (on && this.player.mode === 'frozen')) return;
    this.paused = on; this.ui.pause(on); this.audio.duck(on);
    if (!on) this.last = performance.now();
  }
  toTitle() {
    this.paused = false; this.ui.pause(false); this.state = 'title'; this.ui.hud(false); this.ui.title(true);
    this.audio.setMusic('m_title'); this.audio.setAmb('a_birds');
    this.cam.override = null; this.spawnAtSave();
  }

  // nearest trail sample to the player, in 3D (rows stack, so height matters)
  trackS() {
    const L = this.L, p = this.player.pos;
    let best = 1e18, bi = this.si;
    const d2 = i => { const dx = L.x[i] - p.x, dz = L.z[i] - p.z, dy = (L.y[i] - p.y) * 1.6; return dx * dx + dz * dz + dy * dy; };
    for (let i = 0; i < L.n; i += 4) { const d = d2(i); if (d < best) { best = d; bi = i; } }
    for (let i = Math.max(0, bi - 5); i <= Math.min(L.n - 1, bi + 5); i++) { const d = d2(i); if (d < best) { best = d; bi = i; } }
    this.si = bi; this.playerS = L.s[bi]; this.trailDist = Math.sqrt(best);
  }

  hazards() {
    const pl = this.player, p = pl.pos, T = this.T, L = this.L;
    if (pl.mode === 'dead') return;
    const c = cellInfo(T, p.x, p.z);
    if (c >= 0 && T.kind[c] === 5 && p.y < L.y[T.near[c]] - 4) { this.kill('Fell in a hole.', 'fall'); return; }
    for (const w of this.waterPads) {
      const dx = p.x - w.cx, dz = p.z - w.cz;
      const lx = dx * w.ca + dz * w.sa, lz = -dx * w.sa + dz * w.ca;
      if (Math.abs(lx) > w.w / 2 + 1 || Math.abs(lz) > w.l / 2 + 1 || p.y < w.surface - 4) continue;
      if (p.y < w.surface + 0.05 && !this.inWater) { this.inWater = true; this.sfx('splash', p, { vol: 0.9 }); this.fx.burst(p.clone().setY(w.surface), [0xffffff, 0xbfe6ff], 20, 3); }
      if (p.y < w.surface - 0.55) { this.kill(ZONES[w.zone].id === 'lagoon' ? 'Drowned in a lagoon.' : 'Drowned in a swamp.', 'drown'); return; }
    }
    if (p.y > -500 && this.inWater) { let wet = false; for (const w of this.waterPads) if (p.y < w.surface + 0.05 && Math.hypot(p.x - w.cx, p.z - w.cz) < Math.hypot(w.w, w.l) / 2 + 8) wet = true; this.inWater = wet; }
    if (p.y < heightAt(T, p.x, p.z) - 3) this.respawn();
  }

  // Some traps only work before (until) or after you have died a number of times in their zone.
  trapOn(t) {
    const o = t.o0 || t.o, zd = (this.save.zd && this.save.zd[t.zone]) || 0;
    return (o.after == null || zd >= o.after) && (o.until == null || zd < o.until);
  }

  // Off the ledge: once you're well below the last place you stood and there's no path under you, you're dead.
  fallCheck(dt) {
    const pl = this.player, p = pl.pos;
    if (this.noFallT > 0) this.noFallT -= dt;
    if (pl.mode === 'dead' || pl.mode === 'frozen') return;
    if (pl.onGround && (pl.ground || this.trailDist < this.width(this.playerS) / 2 + 0.7)) { this.safeY = p.y; return; }
    if (this.noFallT > 0 || p.y > this.safeY - 4.5) return;
    const c = cellInfo(this.T, p.x, p.z), k = c >= 0 ? this.T.kind[c] : 0;
    if (k === 1 || k === 2) return;
    const lines = ['Fell.', 'Fell off.', 'Stepped off the path.', 'Fell into the ravine.'];
    this.kill(lines[this.save.deaths % lines.length], 'fall');
  }

  handleEvents() {
    const pl = this.player;
    for (const e of pl.events) {
      if (e.type === 'step') {
        const zid = ZONES[this.zone].id;
        let k = 'step_grass', vol = 0.32, rate = 1;
        if (pl.ground) k = 'step_wood';
        else if (zid === 'snow' || zid === 'summit') k = 'step_snow';
        else if (zid === 'swamp') k = 'step_wet';
        else if (zid === 'lagoon') { k = 'step_snow'; rate = 1.3; vol = 0.22; }
        else if (zid === 'cliff' || zid === 'dead') k = 'step_stone';
        this.sfx(k, null, { vol, rate });
      } else if (e.type === 'jump') this.sfx('cloth', null, { vol: 0.25, rate: 1.3 });
      else if (e.type === 'land') {
        if (e.fall > 1.6) this.sfx(pl.mode === 'ragdoll' ? 'thud' : 'step_stone', null, { vol: Math.min(1, e.fall / 8) });
        if (e.fall > 7 && pl.mode === 'play') { pl.knock(pl.vel.x * 0.5, 2.5, pl.vel.z * 0.5, 0.25); this.cam.shake(0.3); this.sfx('thud', null, { vol: 1 }); }
      } else if (e.type === 'bounce') { if (e.v > 8) this.sfx('thud', null, { vol: Math.min(1, e.v / 20) }); this.fx.burst(pl.pos, [0x9c8466, 0xb9a585], 6, 2); }
      else if (e.type === 'knock') this.sfx('cloth', null, { vol: 0.5 });
    }
    pl.events.length = 0;
  }

  // progress lost after a fall/knock: compare where you were to where you settled
  trackLoss(dt) {
    const pl = this.player;
    if (pl.mode === 'play' && pl.onGround && !pl.sliding) {
      this.settled += dt;
      if (this.settled > 0.6) {
        if (this.anchorS != null && this.anchorS - this.playerS > 14) {
          const lost = this.anchorS - this.playerS;
          this.save.lost += lost; this.save.falls++; this.ui.lost(lost);
        }
        this.anchorS = this.playerS;
      }
    } else if (pl.mode !== 'dead') this.settled = 0;
    if (this.playerS > this.save.maxS) this.save.maxS = this.playerS;
  }

  // test hook: run the simulation without rendering
  sim(sec, inp = {}, dt = 1 / 60) {
    const n = Math.round(sec / dt);
    for (let i = 0; i < n; i++) { if (this.state !== 'play') break; this.step(dt, { x: 0, z: 0, run: false, jump: false, rx: 0, ry: 0, zoom: 0, hat: false, skip: false, ...(typeof inp === 'function' ? inp(i * dt) : inp) }); this.fx.update(dt); }
  }

  step(dt, forced) {
    const pl = this.player;
    this.time += dt; this.save.time += dt;
    const input = forced || this.ui.input(dt);
    if (input.rx || input.ry) this.cam.rotate(input.rx, input.ry * (this.settings.invertY ? -1 : 1));
    if (input.zoom) this.cam.zoom(input.zoom);
    if (input.hat) this.cycleHat();
    input.camYaw = this.cam.yaw;
    this.trackS();
    const z = this.L.zone[this.si];
    if (z !== this.zone && pl.mode === 'play' && pl.onGround) {
      this.zone = z;
      this.audio.setMusic(ZONES[z].music); this.audio.setAmb(ZONES[z].amb);
      if (z > (this.save.maxZone ?? 0)) { this.save.maxZone = z; this.ui.zoneCard(ZONES[z].name, z); this.persist(); }
    }
    pl.windX = 0; pl.windZ = 0; pl.ice = 0;
    for (const t of this.traps) if ((Math.abs(t.s - this.playerS) < 95 || t.state === 'flying') && this.trapOn(t)) t.update(dt);
    pl.update(dt, input);
    this.handleEvents();
    this.updateProjectiles(dt);
    if (this.state === 'play') { this.hazards(); this.fallCheck(dt); }
    this.trackLoss(dt);
    if (pl.mode === 'dead') { this.deadT += dt; if (this.deadT > 1.1 || (this.deadT > 0.3 && input.skip)) this.respawn(); }
    if (Math.floor(this.save.time) % 15 === 0 && Math.floor(this.save.time - dt) % 15 !== 0) this.persist();
    this.ui.updateHud(this.save, this.playerS / this.L.length, ZONES[this.zone].name);
  }

  loop(now) {
    requestAnimationFrame(t => this.loop(t));
    let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.state === 'play' && !this.paused) this.step(dt);
    else if (this.state === 'play' && this.paused) {
      // nobody is watching
      if (ZONES[this.zone].id === 'watch') for (const t of this.traps) if (t instanceof Watcher && Math.abs(t.s - this.playerS) < 95) t.update(dt * 0.6);
      this.ui.input(dt);
    } else if (this.state === 'title') {
      this.titleT += dt; this.ui.input(dt);
      const p = this.L.marks.picnic, a = this.titleT * 0.05;
      this.cam.override = { pos: new THREE.Vector3(p.x - 8 + Math.cos(a) * 16, 5.5, p.z + 5 + Math.sin(a) * 16), look: new THREE.Vector3(p.x - 3, 1.2, p.z + 2), speed: 2 };
      this.player.update(dt, { x: 0, z: 0, camYaw: 0 });
    } else if (this.state === 'ending') {
      this.player.update(dt, { x: 0, z: 0, camYaw: 0 });
      this.ui.input(dt);
    }
    // distance culling of decoration chunks
    if ((this.cullT -= dt) <= 0) {
      this.cullT = 0.2; const cp = this.camera.position, far = this.scene.fog.far;
      for (const g of this.deco.userData.chunks) { const c = g.userData.c; g.visible = Math.hypot(c.x - cp.x, c.z - cp.z) < (g.userData.small ? 150 : far + 80); }
    }
    // world animation
    this.fx.update(dt);
    animateWater(this.water, this.time + now * 0.0002);
    for (const c of this.clouds.children) { c.position.x += c.userData.v * dt; }
    const focus = this.player.pos;
    this.cam.update(dt, focus);
    this.camDir.set(this.camera.position.x - focus.x, 0, this.camera.position.z - focus.z).normalize().negate();
    this.audio.setListener(this.camera.position, this.cam.yaw);
    this.sun.position.set(focus.x + 30, focus.y + 60, focus.z + 18); this.sun.target.position.copy(focus);
    this.sky.mesh.position.copy(this.camera.position);
    this.atmo.update(this.state === 'title' ? 0 : this.zone, dt);
    this.renderer.render(this.scene, this.camera);
  }
}

function frame() { return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }
