// Trail layout: a turtle walks the route home. Everything else (terrain, traps,
// decoration) is placed relative to the samples it leaves behind.
// Heading h (degrees): 0 = north (-z), 90 = east (+x).

export const BIOMES = {
  meadow:  { grass: 0x7fbf4d, grass2: 0x9fd05a, path: 0xc9a06a, rock: 0x8a8d8f, fog: 0xbfe3f2, sky: [0x6fb6e8, 0xd9f0fb], sun: 1.0 },
  pine:    { grass: 0x4f9a45, grass2: 0x6aae4c, path: 0xb48c5a, rock: 0x7d8186, fog: 0xa9d3d8, sky: [0x5aa6dc, 0xcfe8f0], sun: 0.95 },
  cliff:   { grass: 0x8bb35a, grass2: 0xa4bf6a, path: 0xc2a27a, rock: 0x9a8f86, fog: 0xc6e1ef, sky: [0x5fa9e4, 0xe3f2fb], sun: 1.05 },
  mush:    { grass: 0x6fa34f, grass2: 0x8fbf55, path: 0xa98a6e, rock: 0x857a8f, fog: 0xd4c8e6, sky: [0x8a8fd9, 0xf0d9ec], sun: 0.9 },
  swamp:   { grass: 0x5f7a3c, grass2: 0x76874a, path: 0x8a7552, rock: 0x6b6b5f, fog: 0x9fae8c, sky: [0x7d9a8c, 0xc8d4b4], sun: 0.75 },
  orchard: { grass: 0x8cc152, grass2: 0xb3d465, path: 0xd1a970, rock: 0x948d84, fog: 0xf2e4c4, sky: [0x7ab8e6, 0xfbeed2], sun: 1.05 },
  lagoon:  { grass: 0x9ccf5c, grass2: 0xe8d49a, path: 0xead7a0, rock: 0xb3a58c, fog: 0xc9eef2, sky: [0x3fa6e0, 0xd6f6fb], sun: 1.15 },
  autumn:  { grass: 0xb58a3c, grass2: 0xc99d45, path: 0x9c6b45, rock: 0x8a7d72, fog: 0xf0c99a, sky: [0xd98a5a, 0xf7dcb4], sun: 0.95 },
  dead:    { grass: 0x7b7058, grass2: 0x8c7f63, path: 0x7a6650, rock: 0x6e6a66, fog: 0x9c958c, sky: [0x6d6f80, 0xbdb6ad], sun: 0.7 },
  watch:   { grass: 0x3f5c48, grass2: 0x4d6b52, path: 0x6b5a4a, rock: 0x5b5f66, fog: 0x4a5266, sky: [0x232a45, 0x7f6f8f], sun: 0.45 },
  snow:    { grass: 0xe9f1f5, grass2: 0xd5e3ea, path: 0xbfc9d1, rock: 0x7d8794, fog: 0xdfe9f2, sky: [0x8fb8de, 0xf2f6fa], sun: 1.0 },
  summit:  { grass: 0xf2f6f8, grass2: 0xdde8ee, path: 0xc7ced4, rock: 0x8a939e, fog: 0xf7d9c4, sky: [0xe8915e, 0xfbe0c0], sun: 0.95 },
};

export const ZONES = [
  { id: 'meadow',  name: 'Picnic Meadow',  music: 'm_meadow',  amb: 'a_birds' },
  { id: 'pine',    name: 'Pine Wood',      music: 'm_pine',    amb: 'a_birds' },
  { id: 'cliff',   name: 'The Ledge',      music: 'm_cliff',   amb: 'a_wind' },
  { id: 'mush',    name: 'Mushroom Hollow',music: 'm_mush',    amb: 'a_birds' },
  { id: 'swamp',   name: 'Sumpwater',      music: 'm_swamp',   amb: 'a_swamp' },
  { id: 'orchard', name: 'The Orchard',    music: 'm_orchard', amb: 'a_birds' },
  { id: 'lagoon',  name: 'Crater Lagoon',  music: 'm_lagoon',  amb: 'a_waves' },
  { id: 'autumn',  name: 'Rustle Glade',   music: 'm_autumn',  amb: 'a_wind' },
  { id: 'dead',    name: 'Deadwood',       music: 'm_dead',    amb: 'a_wind' },
  { id: 'watch',   name: 'The Watching Wood', music: null,     amb: 'a_crickets' },
  { id: 'snow',    name: 'Snowline',       music: 'm_snow',    amb: 'a_wind' },
  { id: 'summit',  name: 'Home',           music: 'm_summit',  amb: 'a_wind' },
];

const D2R = Math.PI / 180;

class Turtle {
  constructor() {
    this.x = 0; this.z = 0; this.y = 0; this.h = 0; this.s = 0;
    this.width = 2.0; this.zone = 0; this.flags = 0;
    this.pts = []; // {x,z,y,s,h,w,zone,flags}
    this.pads = []; this.marks = {}; this.zoneStarts = [0]; this.gaps = {};
    this.step = 0.5;
    this.push();
  }
  push() {
    this.pts.push({ x: this.x, z: this.z, y: this.y, s: this.s, h: this.h, w: this.width, zone: this.zone, flags: this.flags });
  }
  S(len, dy = 0) {
    const n = Math.max(1, Math.round(len / this.step));
    const dx = Math.sin(this.h * D2R), dz = -Math.cos(this.h * D2R);
    const sl = len / n;
    for (let i = 0; i < n; i++) {
      this.x += dx * sl; this.z += dz * sl; this.y += dy / n; this.s += sl; this.push();
    }
    return this;
  }
  A(deg, r, dy = 0) { // arc, +deg = right turn
    const len = Math.abs(deg) * D2R * r;
    const n = Math.max(2, Math.round(len / this.step));
    const sl = len / n, dh = deg / n;
    for (let i = 0; i < n; i++) {
      this.h += dh / 2;
      this.x += Math.sin(this.h * D2R) * sl; this.z += -Math.cos(this.h * D2R) * sl;
      this.h += dh / 2;
      this.y += dy / n; this.s += sl; this.push();
    }
    return this;
  }
  W(w) { this.width = w; return this; }
  F(flags) { this.flags = flags; return this; }
  // a hole across the path; named so traps can sit on it
  gap(len, name) {
    const f = this.flags; this.F(f | FLAG_GAP);
    const s0 = this.s; this.S(len, 0); this.F(f);
    if (name) this.gaps[name] = { s0, s1: this.s, zone: this.zone };
    return this;
  }
  mark(name) { this.marks[name] = { x: this.x, z: this.z, y: this.y, s: this.s, h: this.h }; return this; }
  pad(w, l, fwd = 0, side = 0, dy = 0, kind = 'flat', extra = {}) { // rectangle aligned with heading: w across, l along
    const dx = Math.sin(this.h * D2R), dz = -Math.cos(this.h * D2R);
    const cx = this.x + dx * fwd + (-dz) * side, cz = this.z + dz * fwd + dx * side;
    this.pads.push({ kind, cx, cz, w, l, ang: this.h * D2R, y: this.y + dy, surface: extra.water != null ? this.y + extra.water : null, zone: this.zone, ...extra });
    return this;
  }
  nextZone() { this.zone++; this.zoneStarts.push(this.s); return this; }
}

// FLAG_CLIFF_R / _L: the ground drops away on that side of the path (right = +side).
export const FLAG_GAP = 1, FLAG_BRIDGE = 2, FLAG_WATERSIDE = 4, FLAG_CLIFF_R = 8, FLAG_CLIFF_L = 16;

export function buildLayout() {
  const t = new Turtle();
  // Six terraces up a mountain face, joined by hairpins. Each terrace is a narrow ledge
  // with a ravine on its downhill (south) side. Eastbound rows drop away on the right,
  // westbound rows on the left.
  const E = FLAG_CLIFF_R, Wb = FLAG_CLIFF_L;
  const hairpinL = () => t.F(0).W(3.0).A(-180, 8, 7).W(2.0);
  const hairpinR = () => t.F(0).W(3.0).A(180, 8, 7).W(2.0);
  t.h = 90;
  // ===== Row 1 (east) =====
  // 0. Picnic Meadow
  t.pad(40, 46, -12, 4, 0, 'flat');
  t.mark('picnic');
  t.W(3.2).S(10, 0).W(2.0).F(E).S(14, 0.5).gap(2.2, 'm1').S(16, 0.8).A(-8, 60, 0.3).S(10, 0.4).gap(2.6, 'm2').S(8, 0.3);
  // 1. Pine Wood
  t.nextZone();
  t.A(8, 60, 0.3).S(30, 1.5).gap(2.4, 'p1').S(22, 1);
  hairpinL();
  // ===== Row 2 (west) =====
  // 2. The Ledge
  t.nextZone();
  t.F(Wb).S(2, 0).gap(2.2, 'l0').S(16, 1).S(18, 0.8).gap(3.0, 'l1').S(16, 0.8).A(-8, 60, 0.3).S(10, 0.5);
  // 3. Mushroom Hollow
  t.nextZone();
  t.A(8, 60, 0.3).S(12, 0.4).gap(6, 'u1').S(14, 0.4).gap(6, 'u2').S(10, 0.3).S(2.5, 4.5).S(8, 0.3);
  hairpinR();
  // ===== Row 3 (east) =====
  // 4. Sumpwater: a causeway with swamp on both sides
  t.nextZone();
  t.F(FLAG_WATERSIDE).pad(12, 80, 38, 0, -2.8, 'water', { water: -0.4 });
  t.S(20, 0).gap(3.5, 's1').S(16, 0).gap(5.5, 's2').S(14, 0).gap(3, 's3').S(10, 0.2);
  // 5. The Orchard
  t.nextZone();
  t.F(E).S(14, 1).S(20, 1.5).mark('fakeHome').pad(15, 15, 2, -12, -0.2, 'flat').S(12, 0.3).gap(2.4, 'o1').S(24, 1.5);
  hairpinL();
  // ===== Row 4 (west) =====
  // 6. Crater Lagoon: water below the ledge
  t.nextZone();
  t.F(Wb).pad(10, 76, 42, -7.2, -3.2, 'water', { water: -0.45, sand: true });
  t.S(16, 0).S(14, 0).S(20, 0).gap(3, 'g1').S(20, 0.5);
  // 7. Rustle Glade
  t.nextZone();
  t.F(Wb).S(2, 0).gap(2.2, 'a0').S(18, 1).gap(2.4, 'a1').S(24, 1).S(8.4, 0.3).S(16, 1);
  hairpinR();
  // ===== Row 5 (east) =====
  // 8. Deadwood
  t.nextZone();
  t.F(E).S(14, 0.5).gap(6.5, 'd1').S(16, 0.5).gap(7, 'd2').S(14, 0.5).gap(2.6, 'd3').S(12, 0.5);
  // 9. The Watching Wood
  t.nextZone();
  t.F(E).W(2.2).S(36, 1.5).S(8.4, 0.3).S(28, 1.5).W(2.0);
  hairpinL();
  // ===== Row 6 (west) =====
  // 10. Snowline
  t.nextZone();
  t.F(Wb).S(18, 1).S(24, 1).gap(2.6, 'n1').S(28, 1.5);
  // 11. Home
  t.nextZone();
  t.F(Wb).S(16, 1).gap(2.6, 'h1').S(20, 1).S(14, 0.5).F(0).mark('doorstep').pad(34, 30, 16, 0, 0.5, 'flat').S(14, 0.5);
  t.mark('end');

  // pack
  const n = t.pts.length;
  const L = {
    n, x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), s: new Float32Array(n),
    h: new Float32Array(n), w: new Float32Array(n), zone: new Uint8Array(n), flags: new Uint8Array(n),
    pads: t.pads, marks: t.marks, zoneStarts: t.zoneStarts, gaps: t.gaps, length: t.s, step: t.step,
  };
  t.pts.forEach((p, i) => { L.x[i] = p.x; L.z[i] = p.z; L.y[i] = p.y; L.s[i] = p.s; L.h[i] = p.h * D2R; L.w[i] = p.w; L.zone[i] = p.zone; L.flags[i] = p.flags; });
  L.zoneStarts.push(t.s);
  return L;
}

// sample index at distance s
export function idxAt(L, s) { return Math.max(0, Math.min(L.n - 1, Math.round(s / L.step))); }

// world position at trail distance s with lateral offset (right positive) and height offset
export function trailPos(L, s, side = 0, up = 0) {
  const i = idxAt(L, s);
  const h = L.h[i];
  const dx = Math.sin(h), dz = -Math.cos(h);
  return { x: L.x[i] + (-dz) * side, z: L.z[i] + dx * side, y: L.y[i] + up, h, i };
}
