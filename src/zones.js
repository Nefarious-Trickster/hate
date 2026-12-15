// Content for the twelve zones. Positions are trail distances relative to each zone's start.
import * as THREE from 'three';
import * as TR from './traps.js';
import { heightAt } from './terrain.js';
import { textPlane } from './fx.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// A narrow mossy log laid across a hole.
export class LogBridge extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const s0 = o.s0, s1 = o.s1, mid = (s0 + s1) / 2, len = s1 - s0 + 2.6;
    const c = g.at(mid), side = o.side ?? 0;
    const p = g.at(mid, side);
    const m = g.assets.make('fallenLog', 'Object_25', 1);
    const sz = m.userData.size;
    const long = Math.max(sz.x, sz.z);
    const grp = new THREE.Group(); grp.add(m);
    if (sz.z > sz.x) m.rotation.y = Math.PI / 2;
    grp.scale.set(len / long, 0.9 / sz.y, 0.95 / Math.min(sz.x, sz.z));
    grp.position.set(p.x, c.y - 0.62, p.z); grp.rotation.y = -c.h + Math.PI / 2;
    this.add(grp);
    g.phys.addBox({ x: p.x, y: c.y - 0.2, z: p.z, hx: len / 2, hy: 0.2, hz: o.hz ?? 0.42, yaw: -c.h + Math.PI / 2 });
  }
}

// A plank walkway (static) across a hole.
export class Planks extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const s0 = o.s0, s1 = o.s1, mid = (s0 + s1) / 2, len = s1 - s0 + 1.6;
    const c = g.at(mid), w = o.w ?? g.width(mid);
    const yaw = -c.h + Math.PI / 2, n = Math.ceil(len / 1.1);
    for (let i = 0; i < n; i++) {
      const off = -len / 2 + (i + 0.5) * (len / n);
      const m = g.assets.make('plank'); m.scale.set(1.5, 1.4, (w + 0.5) / 2.1);
      const grp = new THREE.Group(); grp.add(m); m.rotation.y = Math.PI / 2;
      grp.position.set(c.x + Math.sin(c.h) * off, c.y - 0.06, c.z - Math.cos(c.h) * off); grp.rotation.y = yaw;
      this.add(grp);
    }
    g.phys.addBox({ x: c.x, y: c.y - 0.2, z: c.z, hx: len / 2, hy: 0.2, hz: w / 2 + 0.2, yaw });
  }
}

// A hat lying somewhere off the trail.
export class Pickup extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    this.p = g.at(o.s, o.side, 0); this.p.y = heightAt(g.T, this.p.x, this.p.z) + (o.up ?? 0) + 0.45;
    const map = { cowboy: 'hatCowboy', knit: 'hatKnit', top: 'hatTop', party: 'hatParty' };
    this.m = g.assets.make(map[o.hat]); this.m.scale.multiplyScalar(1.4); this.m.position.copy(this.p); this.add(this.m);
    this.hat = o.hat; this.taken = g.hasHat(o.hat); this.m.visible = !this.taken;
  }
  update(dt) {
    if (this.taken) return;
    this.m.rotation.y += dt * 1.5; this.m.position.y = this.p.y + Math.sin(this.g.time * 2.2) * 0.12;
    if (Math.random() < dt * 4) this.g.fx.burst(this.p, [0xfff2a8, 0xffffff], 1, 0.8, { grav: -0.1, life: 1 });
    if (this.g.player.pos.distanceTo(this.p) < 1.3 && this.alive()) { this.taken = true; this.m.visible = false; this.g.gotHat(this.hat); }
  }
}

// Somebody else's house with a HOME sign. The credits start, then the door kicks you out.
export class FakeHome extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const side = o.side ?? -1, w = g.width(o.s) / 2;
    this.side = side;
    const hp = g.at(o.s + 2, side * 12.5); hp.y = g.at(o.s).y - 0.2;
    const house = g.assets.make('fakeHouse'); house.position.copy(hp); this.add(house);
    const look = g.at(o.s + 2); house.lookAt(look.x, hp.y, look.z);
    house.rotation.y += o.houseYaw ?? 0;
    g.phys.addCyl({ x: hp.x, z: hp.z, r: 3.6, y0: hp.y, y1: hp.y + 7 });
    const mb = g.at(o.s - 2.5, side * (w + 0.8)); mb.y = heightAt(g.T, mb.x, mb.z);
    const box = g.assets.make('winter', 'Cube.035', { h: 1.25 }); box.position.copy(mb); box.lookAt(g.at(o.s - 2.5).x, mb.y, g.at(o.s - 2.5).z); this.add(box);
    const lbl = textPlane(['HOME'], 0.7, 0.25, { color: '#ffffff' }); lbl.position.set(0, 1.0, 0.34); box.add(lbl);
    g.phys.addCyl({ x: mb.x, z: mb.z, r: 0.3, y0: mb.y, y1: mb.y + 1.3 });
    this.door = g.at(o.s + 2, side * 8.4);
    this.home = hp;
  }
  reset() { if (this.state === 'credits') this.state = 'idle'; }
  update(dt) {
    const g = this.g, p = g.player.pos; this.t += dt;
    if (this.state === 'idle') {
      if (!g.save.fakeDone && p.distanceTo(this.door) < 2.4 && g.player.mode === 'play') { this.state = 'credits'; this.t = 0; g.fakeEnding(true); }
    } else if (this.state === 'credits') {
      if (this.t > 5.2) {
        this.state = 'kick'; this.t = 0; g.fakeEnding(false);
        const q = g.at(g.playerS, -this.side * 6); const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
        g.knock(dx / l * 14, 8, dz / l * 14, 1.0, null); g.sfx('slam', p, { vol: 1 }); g.cam.shake(0.6);
        g.save.fakeDone = true; g.persist();
      }
    }
  }
}

// The real cabin.
export class Home extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const L = g.L, e = L.marks.end;
    const p = new THREE.Vector3(e.x + 10, e.y, e.z);
    const cab = g.assets.make('winter', 'Cylinder.008', { h: 6.5 }); cab.position.copy(p); cab.rotation.y = o.yaw ?? -Math.PI / 2; this.add(cab);
    const sz = cab.userData.size;
    g.phys.addBox({ x: p.x, y: p.y + 3, z: p.z, hx: sz.x / 2 * 0.85, hy: 3, hz: sz.z / 2 * 0.85, yaw: cab.rotation.y });
    const car = g.assets.make('winter', 'Cylinder_Cylinder.009', { h: 1.6 }); car.position.set(e.x + 6, e.y, e.z + 8); car.rotation.y = 0.4; this.add(car);
    const sm = g.assets.make('winter', 'Plane.002', { h: 1.7 }); sm.position.set(e.x + 1, e.y, e.z - 7); sm.rotation.y = -1.2; this.add(sm);
    this.p = p; this.sz = sz;
    this.trigger = new THREE.Vector3(e.x + 1, e.y, e.z);
  }
  update(dt) {
    const p = this.g.player.pos;
    if (this.state === 'idle' && Math.hypot(p.x - this.trigger.x, p.z - this.trigger.z) < 3.2 && Math.abs(p.y - this.trigger.y) < 2 && this.g.player.mode === 'play') { this.state = 'done'; this.g.finish(); }
  }
}

// Fences along a stretch (decorative + collision), e.g. to stop the meadow being a free-for-all.
export class Fence extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    for (let s = o.s0; s < o.s1; s += 2.0) {
      const a = g.at(s, o.side * (g.width(s) / 2 + 0.4)), b = g.at(s + 2, o.side * (g.width(s + 2) / 2 + 0.4));
      const m = g.assets.make('fence'); const grp = new THREE.Group(); grp.add(m);
      const len = Math.hypot(b.x - a.x, b.z - a.z), sz = m.userData.size;
      grp.scale.set(len / Math.max(sz.x, 0.01), 1, 1);
      grp.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); grp.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      this.add(grp);
      g.phys.addBox({ x: grp.position.x, y: grp.position.y + 0.5, z: grp.position.z, hx: len / 2, hy: 0.5, hz: 0.08, yaw: grp.rotation.y });
    }
  }
}

// Everything, per zone. kind -> class
const K = {
  punch: TR.Puncher, fall: TR.Faller, meteor: TR.Meteor, coco: TR.Coconut, xbow: TR.Crossbow, roots: TR.Roots, bazooka: TR.Bazooka,
  flag: TR.Flag, thief: TR.HatThief, lid: TR.Lid, thorns: TR.Thorns, sign: TR.Sign, logs: TR.LogRoll, watcher: TR.Watcher,
  catapult: TR.Catapult, pads: TR.Pads, fruit: TR.FruitRain, gust: TR.Gust, bounce: TR.Bouncer, spores: TR.Spores,
  clap: TR.Clapper, sniper: TR.Sniper, ice: TR.Ice, block: TR.Blocker,
  logbridge: LogBridge, planks: Planks, hat: Pickup, fakehome: FakeHome, home: Home, fence: Fence,
};

export function zoneContent(L) {
  const Z = L.zoneStarts;
  const g0fake = L.marks.fakeHome.s - Z[5];
  const list = [];
  let flagIdx = 0;
  // offsets in zone k; s, s0, s1, land, toward are relative
  const add = (k, kind, o = {}) => {
    const r = { ...o, kind };
    for (const key of ['s', 's0', 's1', 'land', 'toward']) if (r[key] != null) r[key] += Z[k];
    if (r.alt && r.alt.toward != null) r.alt = { ...r.alt, toward: r.alt.toward + Z[k] };
    if (r.dest) r.dest = [r.dest[0] + Z[k], r.dest[1], r.dest[2] ?? 0];
    if (r.s == null && r.s0 != null) r.s = (r.s0 + r.s1) / 2;
    if (kind === 'flag') { r.idx = flagIdx++; r.flagKind = o.fk; }
    r.zone = k;
    list.push(r);
  };

  // 1. Picnic Meadow: you learn that trees hit.
  add(0, 'flag', { s: 0.5, side: -2.6 });
  add(0, 'hat', { s: -6, side: -12, hat: 'party' });
  add(0, 'sign', { s: 6, text: ['HOME', '→'], arrow: true, side: -1, face: -6 });
  add(0, 'sign', { s: 24, text: ['Please do not', 'touch the trees'], side: 1 });
  add(0, 'punch', { s: 36, power: 9 });
  add(0, 'roots', { s: 54, toward: 46, h: 3, up: 12 });
  add(0, 'meteor', { s: 74, lead: 4 });
  add(0, 'punch', { s: 93, power: 11 });
  add(0, 'punch', { s: 99, side: -1, power: 11, windup: 0.15 });
  add(0, 'fall', { s: 118 });
  add(0, 'sign', { s: 128, text: ['Nearly', 'home'], side: -1 });
  add(0, 'thorns', { s: 140, len: 3 });
  add(0, 'flag', { s: 150, fk: 'run', hops: 3, hopLen: 13 });

  // 2. Pine Wood: switchbacks, and a lot of slapping you off them.
  add(1, 'punch', { s: 22 });
  add(1, 'fall', { s: 44 });
  add(1, 'xbow', { s: 70 });
  add(1, 'punch', { s: 104 });
  add(1, 'meteor', { s: 124, n: 3 });
  add(1, 'roots', { s: 152, lateral: -1, h: 7, up: 12 });
  add(1, 'logs', { s0: 168, s1: 216, n: 3, rate: 2.4 });
  add(1, 'punch', { s: 232, side: 1 });
  add(1, 'sign', { s: 246, text: ['Shortcut', '↓'], side: -1 });
  add(1, 'xbow', { s: 262 });
  add(1, 'punch', { s: 280 });
  add(1, 'flag', { s: 292, fk: 'slap' });

  // 3. The Ledge: narrow, windy, one bridge.
  add(2, 'flag', { s: 3 });
  add(2, 'sign', { s: 8, text: ['Ledge', 'Hold on'], side: 1 });
  add(2, 'gust', { s: 30, phase: 0.5 });
  add(2, 'gust', { s: 62, phase: 2.2 });
  add(2, 'sniper', { s: 82 });
  add(2, 'lid', { s0: 94.9, s1: 99.4, mode: 'bridge', delay: 0.42 });
  add(2, 'gust', { s: 118, phase: 1.2 });
  add(2, 'punch', { s: 136 });
  add(2, 'roots', { s: 152, lateral: -1, h: 6, up: 11 });
  add(2, 'meteor', { s: 170 });
  add(2, 'gust', { s: 182, phase: 0 });

  // 4. Mushroom Hollow: cliffs you can only bounce up.
  add(3, 'flag', { s: 3 });
  add(3, 'spores', { s: 14 });
  add(3, 'bounce', { s: 25, toward: 35, fwd: 5.2, up: 17.5 });
  add(3, 'sign', { s: 64, text: ['Bouncy', 'mushroom'], side: 1 });
  add(3, 'bounce', { s: 71, toward: 50, fwd: 7, up: 13, fake: 'once', alt: { toward: 81, fwd: 5.2, up: 17.5 } });
  add(3, 'punch', { s: 90 });
  add(3, 'spores', { s: 101 });
  add(3, 'bounce', { s: 111, toward: 121, fwd: 5.2, up: 17.5 });
  add(3, 'bounce', { s: 139, toward: 149, fwd: 5.2, up: 17.5 });
  add(3, 'meteor', { s: 152, model: 'amanita', size: 2.4, cause: 'Hit by a falling mushroom.' });
  add(3, 'sign', { s: 162, text: ['Mushrooms are', 'not food'], side: -1 });

  // 5. Sumpwater: a causeway through a swamp.
  add(4, 'flag', { s: 3 });
  add(4, 'sign', { s: 8, text: ['Do not feed', 'the lily pads'], side: 1 });
  add(4, 'punch', { s: 26, power: 10 });
  add(4, 'pads', { s0: 46.9, s1: 50.4, n: 3 });
  add(4, 'roots', { s: 68, toward: 58, h: 4, up: 12 });
  add(4, 'thief', { s: 80, dest: [106, 0, 0] });
  add(4, 'pads', { s0: 96.8, s1: 102.3, n: 4, sink: [2], zig: true });
  add(4, 'clap', { s: 120, period: 2.6 });

  // 6. The Orchard: apples, and somebody else's house.
  add(5, 'flag', { s: 3 });
  add(5, 'fruit', { s0: 18, s1: 52, rate: 0.3 });
  add(5, 'punch', { s: 62, tree: 'appleTree' });
  add(5, 'sign', { s: 72, text: ['HOME', '→'], arrow: true, side: 1 });
  add(5, 'block', { s: 88 });
  add(5, 'fakehome', { s: g0fake });
  add(5, 'fall', { s: 136, tree: 'appleTree' });
  add(5, 'flag', { s: 150, fk: 'run', hops: 2, hopLen: 12 });

  // 7. Crater Lagoon: coconuts, and a palm that sends you back.
  add(6, 'coco', { s: 14 });
  add(6, 'coco', { s: 40, side: -1 });
  add(6, 'sign', { s: 54, text: ['Shortcut', '→'], side: 1 });
  add(6, 'catapult', { s: 60, land: -150, landSide: 0, flight: 5.5 });
  add(6, 'hat', { s: 60, side: 0, hat: 'cowboy' });
  add(6, 'coco', { s: 84 });
  add(6, 'bazooka', { s: 104 });
  add(6, 'coco', { s: 118, side: -1 });

  // 8. Rustle Glade: autumn switchbacks.
  add(7, 'flag', { s: 3 });
  add(7, 'punch', { s: 30, tree: 'broadR' });
  add(7, 'gust', { s: 66, phase: 1 });
  add(7, 'meteor', { s: 94, n: 2 });
  add(7, 'logs', { s0: 114, s1: 160, n: 3, rate: 2.2 });
  add(7, 'flag', { s: 166 });
  add(7, 'xbow', { s: 178 });
  add(7, 'roots', { s: 200, lateral: -1, h: 7, up: 12 });
  add(7, 'bazooka', { s: 222 });
  add(7, 'fall', { s: 244 });
  add(7, 'punch', { s: 268 });
  add(7, 'clap', { s: 292, period: 2.2 });

  // 9. Deadwood: holes.
  add(8, 'flag', { s: 3 });
  add(8, 'sign', { s: 14, text: ['Bridge', 'ahead'], side: 1 });
  add(8, 'logbridge', { s0: 30.5, s1: 37 });
  add(8, 'xbow', { s: 34, off: 6 });
  add(8, 'thorns', { s: 60, len: 3.5 });
  add(8, 'thorns', { s: 74, len: 3.5 });
  add(8, 'sniper', { s: 86 });
  add(8, 'sign', { s: 96, text: ['Solid', 'ground'], side: -1 });
  add(8, 'lid', { s0: 101.9, s1: 109.4, mode: 'fake' });
  add(8, 'punch', { s: 122 });
  add(8, 'clap', { s: 142, period: 2.4 });
  add(8, 'fall', { s: 160 });

  // 10. The Watching Wood: the trees move when you don't look. Pausing counts as not looking.
  add(9, 'flag', { s: 3 });
  add(9, 'sign', { s: 7, text: ['Keep an eye', 'on them'], side: 1 });
  [[20, -1], [31, 1], [45, -1], [58, 1], [72, -1], [84, 1], [98, -1]].forEach(([s, side]) => add(9, 'watcher', { s, side, speed: 3.6, off: 3.2 }));
  add(9, 'hat', { s: 64, side: 0, hat: 'top' });
  add(9, 'punch', { s: 114 });

  // 11. Snowline: ice, wind, more switchbacks.
  add(10, 'flag', { s: 3 });
  add(10, 'ice', { s0: 14, s1: 42 });
  add(10, 'gust', { s: 30, phase: 1.5, force: 16 });
  add(10, 'hat', { s: 34, side: 0, hat: 'knit' });
  add(10, 'punch', { s: 62 });
  add(10, 'meteor', { s: 86, model: 'sround', cause: 'Hit by a snowball.' });
  add(10, 'ice', { s0: 94, s1: 118 });
  add(10, 'punch', { s: 106 });
  add(10, 'flag', { s: 132, fk: 'run', hops: 2, hopLen: 11 });
  add(10, 'logs', { s0: 150, s1: 188, n: 3, rate: 2.2 });
  add(10, 'sniper', { s: 200 });
  add(10, 'ice', { s0: 214, s1: 246 });
  add(10, 'gust', { s: 232, phase: 0.2, force: 16 });
  add(10, 'fall', { s: 252 });

  // 12. Home.
  add(11, 'flag', { s: 3 });
  add(11, 'meteor', { s: 22, n: 3, model: 'sround', cause: 'Hit by a snowball.' });
  add(11, 'block', { s: 46 });
  add(11, 'xbow', { s: 62 });
  add(11, 'punch', { s: 80 });
  add(11, 'punch', { s: 85, side: -1 });
  add(11, 'clap', { s: 100, period: 2.2 });
  add(11, 'thorns', { s: 112, len: 3 });
  add(11, 'sign', { s: 118, text: ['Home', 'Wipe your feet'], side: 1 });
  add(11, 'home', { s: 134 });
  return list;
}

export function instantiate(g, list) {
  const traps = [];
  for (const o of list) {
    const C = K[o.kind]; if (!C) { console.warn('no trap', o.kind); continue; }
    const oo = { ...o };
    if (o.kind === 'flag') oo.kind = o.flagKind || 'real';
    try { const t = new C(g, oo); t.zone = o.zone; t.kind0 = o.kind; t.o0 = t.o; traps.push(t); }
    catch (e) { console.error('trap failed', o, e); }
  }
  return traps;
}
