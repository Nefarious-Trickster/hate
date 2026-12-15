// Heightfield solved around the trail. Trail cells and pads are fixed; the far border
// is fixed high; everything in between is a harmonic (Laplace) fill, which has no
// interior pits, so anything that falls always slides back down onto older trail.
import { FLAG_GAP, FLAG_CLIFF_R, FLAG_CLIFF_L } from './layout.js';
const CLIFF = FLAG_CLIFF_R | FLAG_CLIFF_L;

export const CELL = 1;

export function buildTerrain(L, opts = {}) {
  const PAD = opts.pad ?? 110, RB = opts.border ?? 85;
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (let i = 0; i < L.n; i++) { minx = Math.min(minx, L.x[i]); maxx = Math.max(maxx, L.x[i]); minz = Math.min(minz, L.z[i]); maxz = Math.max(maxz, L.z[i]); }
  const x0 = Math.floor(minx - PAD), z0 = Math.floor(minz - PAD);
  const W = Math.ceil(maxx + PAD - x0) + 1, H = Math.ceil(maxz + PAD - z0) + 1;
  const N = W * H;
  const near = new Int32Array(N).fill(-1);
  const dist = new Float32Array(N).fill(1e9);
  // seed cells from samples
  for (let i = 0; i < L.n; i++) {
    const cx = Math.round(L.x[i] - x0), cz = Math.round(L.z[i] - z0);
    const c = cz * W + cx;
    const d = Math.hypot(cx + x0 - L.x[i], cz + z0 - L.z[i]);
    if (d < dist[c]) { dist[c] = d; near[c] = i; }
  }
  // two-pass nearest-seed propagation
  const relax = (c, nc, cx, cz) => {
    const i = near[nc]; if (i < 0) return;
    const d = Math.hypot(cx + x0 - L.x[i], cz + z0 - L.z[i]);
    if (d < dist[c]) { dist[c] = d; near[c] = i; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      const c = cz * W + cx;
      if (cx > 0) relax(c, c - 1, cx, cz);
      if (cz > 0) { relax(c, c - W, cx, cz); if (cx > 0) relax(c, c - W - 1, cx, cz); if (cx < W - 1) relax(c, c - W + 1, cx, cz); }
    }
    for (let cz = H - 1; cz >= 0; cz--) for (let cx = W - 1; cx >= 0; cx--) {
      const c = cz * W + cx;
      if (cx < W - 1) relax(c, c + 1, cx, cz);
      if (cz < H - 1) { relax(c, c + W, cx, cz); if (cx < W - 1) relax(c, c + W + 1, cx, cz); if (cx > 0) relax(c, c + W - 1, cx, cz); }
    }
  }
  const h = new Float32Array(N);
  const fixed = new Uint8Array(N); // 1 trail, 2 pad, 3 border, 4 pit, 5 water bed
  const kind = new Uint8Array(N);  // for coloring: 0 free, 1 trail, 2 pad, 3 sand, 4 lakebed, 5 pit
  // border & trail
  for (let c = 0; c < N; c++) {
    const i = near[c], d = dist[c];
    if (d > RB) { fixed[c] = 3; h[c] = L.y[i] + 34 + (d - RB) * 0.9; continue; }
    const hw = L.w[i] / 2;
    if (d <= hw + 0.35) {
      if (L.flags[i] & FLAG_GAP) { fixed[c] = 4; h[c] = L.y[i] - 30; kind[c] = 5; }
      else { fixed[c] = 1; h[c] = L.y[i]; kind[c] = 1; }
    } else {
      h[c] = L.y[i] + Math.min(30, (d - hw) * 0.5);
    }
  }
  // smooth the border band so far ridges don't show Voronoi seams
  blurMasked(h, W, H, fixed, 3, 12);
  // pads
  for (const p of L.pads) {
    if (p.kind === 'slope') continue;
    const r = p.r ?? Math.hypot(p.w, p.l) / 2;
    const ca = Math.cos(p.ang || 0), sa = Math.sin(p.ang || 0);
    for (let cz = Math.floor(p.cz - r - z0); cz <= Math.ceil(p.cz + r - z0); cz++) for (let cx = Math.floor(p.cx - r - x0); cx <= Math.ceil(p.cx + r - x0); cx++) {
      if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue;
      const c = cz * W + cx; if (fixed[c] === 1 || fixed[c] === 4) continue;
      const px = cx + x0 - p.cx, pz = cz + z0 - p.cz;
      let inside;
      if (p.r) inside = px * px + pz * pz <= p.r * p.r;
      else { const lx = px * ca + pz * sa, lz = -px * sa + pz * ca; inside = Math.abs(lx) <= p.w / 2 && Math.abs(lz) <= p.l / 2; }
      if (!inside) continue;
      if (p.kind === 'water') { if (dist[c] < L.w[near[c]] / 2 + 1.2) { kind[c] = 6; continue; } fixed[c] = 5; h[c] = p.y; kind[c] = 4; }
      else { fixed[c] = 2; h[c] = p.y; kind[c] = 2; }
    }
  }
  // Foddian aprons: the mountain rises to the north, so where a row has older (lower) trail
  // somewhere to its south, pin the ground on that side well below the row. The harmonic
  // fill then makes a slope too steep to stand on, and anything knocked off slides down
  // onto the lower trail instead of stopping on a shelf.
  for (let i = 0; i < L.n; i += 2) {
    if (L.flags[i] & (FLAG_GAP | CLIFF)) continue;
    const h0 = L.h[i], rx = Math.cos(h0), rz = Math.sin(h0);
    if (Math.abs(rz) < 0.35) continue; // heading north/south: a hairpin
    const sd = rz > 0 ? 1 : -1, hw = L.w[i] / 2;
    let D = -1, yl = 0;
    for (let d = hw + 2; d < 80; d += 1) {
      const cx = Math.round(L.x[i] + rx * sd * d - x0), cz = Math.round(L.z[i] + rz * sd * d - z0);
      if (cx < 0 || cz < 0 || cx >= W || cz >= H) break;
      const c = cz * W + cx, j = near[c];
      if (fixed[c] === 2 || fixed[c] === 5) break; // pads and lakes handle themselves
      if (Math.abs(L.s[j] - L.s[i]) > 30 && dist[c] < L.w[j] / 2 + 1 && L.y[j] < L.y[i] - 4) { D = d; yl = L.y[j]; break; }
    }
    if (D < 0) continue;
    const da = Math.max(hw + 2.5, Math.min(hw + 11, D * 0.45)), drop = Math.min(16, (L.y[i] - yl) * 0.5);
    for (let k = 0; k < 2; k++) {
      const d = da + k;
      const cx = Math.round(L.x[i] + rx * sd * d - x0), cz = Math.round(L.z[i] + rz * sd * d - z0);
      const c = cz * W + cx; if (fixed[c]) continue;
      fixed[c] = 6; h[c] = L.y[i] - drop - k * 0.8;
    }
  }
  // multigrid-ish Laplace solve
  solve(h, fixed, W, H);
  // steepen uphill sides: where the fill rises away from the trail, enforce a wall
  // profile after a short walkable shoulder. Downhill sides keep the fill (falls).
  const padNear = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (fixed[c] === 2 || fixed[c] === 5) padNear[c] = 1;
  for (let k = 0; k < 6; k++) { const prev = padNear.slice(); for (let cz = 1; cz < H - 1; cz++) for (let cx = 1; cx < W - 1; cx++) { const c = cz * W + cx; if (!prev[c] && (prev[c - 1] || prev[c + 1] || prev[c - W] || prev[c + W])) padNear[c] = 1; } }
  for (let c = 0; c < N; c++) {
    if (fixed[c] || padNear[c]) continue;
    const i = near[c], d = dist[c] - L.w[i] / 2;
    if (d > 45) continue;
    const yn = L.y[i];
    if (h[c] < yn + 0.2) continue;
    const ledge = L.flags[i] & CLIFF, sh = ledge ? 0.6 : 3.5, sl = ledge ? 1.6 : 1.15;
    const wall = yn + Math.max(0, d - sh) * sl + Math.max(0, d - sh) ** 2 * 0.01;
    if (wall > h[c]) h[c] = wall;
  }
  // ledges: the downhill side drops away as a cliff into a ravine
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    const c = cz * W + cx; if (fixed[c]) continue;
    const i = near[c], f = L.flags[i] & CLIFF; if (!f) continue;
    const d = dist[c] - L.w[i] / 2; if (d < 0.35 || d > 14) continue;
    const lat = (cx + x0 - L.x[i]) * Math.cos(L.h[i]) + (cz + z0 - L.z[i]) * Math.sin(L.h[i]);
    if (!((f & FLAG_CLIFF_R) && lat > 0) && !((f & FLAG_CLIFF_L) && lat < 0)) continue;
    const yn = L.y[i], cut = Math.max(yn - 1.6 - (d - 0.35) * 2.6, yn - 11);
    if (h[c] > cut) h[c] = cut;
    kind[c] = 7;
  }
  // soften the stair-stepped outline where the fixed trail meets free ground
  for (let it = 0; it < 2; it++) {
    const src = h.slice();
    for (let cz = 1; cz < H - 1; cz++) for (let cx = 1; cx < W - 1; cx++) {
      const c = cz * W + cx; const i = near[c]; const d = dist[c] - L.w[i] / 2;
      if (d < -0.15 || d > 3 || fixed[c] === 1 || fixed[c] === 4 || fixed[c] === 2 || fixed[c] === 5) continue;
      if (L.flags[i] & (FLAG_GAP | CLIFF)) continue;
      let sm = 0, n = 0;
      for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) { const cc = c + k * W + j; if (fixed[cc] === 4) continue; sm += src[cc]; n++; }
      const avg = sm / n;
      // never raise the trail's own surface; let edges round off downward / upward slightly
      h[c] = d < 0.4 ? Math.min(src[c], (src[c] * 2 + avg) / 3) : (src[c] + avg) / 2;
    }
  }
  // noise on free cells, faded near trail
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    const c = cz * W + cx; if (fixed[c] && fixed[c] !== 3) continue;
    const i = near[c]; const d = dist[c] - L.w[i] / 2;
    const f = kind[c] === 7 ? 0.35 : Math.min(1, Math.max(0, (d - 1.5) / 6));
    const wx = cx + x0, wz = cz + z0;
    h[c] += f * (vnoise(wx * 0.08, wz * 0.08) * 1.6 + vnoise(wx * 0.23 + 7, wz * 0.23) * 0.5);
  }
  // banks: free cells inside a water pad that end up under the surface read as lake bed
  for (let c = 0; c < N; c++) if (kind[c] === 6) {
    const i = near[c]; let surf = -1e9;
    for (const p of L.pads) if (p.kind === 'water' && p.zone === L.zone[i]) surf = p.surface;
    kind[c] = h[c] < surf - 0.15 ? 4 : 0;
  }
  // sand beaches near lagoon water
  for (let c = 0; c < N; c++) if (!fixed[c]) {
    const i = near[c]; if (L.zone[i] === 6 && dist[c] < L.w[i] / 2 + 9) kind[c] = 3;
  }
  return { W, H, x0, z0, h, near, dist, fixed, kind, L };
}

function blurMasked(h, W, H, fixed, val, r) {
  const tmp = new Float32Array(h);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass ? tmp : h, dst = pass ? h : tmp;
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
      const c = cz * W + cx; if (fixed[c] !== val) { dst[c] = src[c]; continue; }
      let s = 0, n = 0;
      for (let k = -r; k <= r; k += 2) {
        const x = pass ? cx : cx + k, z = pass ? cz + k : cz;
        if (x < 0 || z < 0 || x >= W || z >= H) continue;
        const cc = z * W + x; if (fixed[cc] !== val) continue;
        s += src[cc]; n++;
      }
      dst[c] = s / n;
    }
  }
}

function solve(h, fixed, W, H) {
  // pyramid: restrict, solve coarse, prolong, smooth
  const levels = [{ h, fixed, W, H }];
  while (levels[levels.length - 1].W > 40 && levels[levels.length - 1].H > 40) {
    const p = levels[levels.length - 1];
    const w = Math.ceil(p.W / 2), hh = Math.ceil(p.H / 2);
    const ch = new Float32Array(w * hh), cf = new Uint8Array(w * hh), cnt = new Float32Array(w * hh);
    for (let z = 0; z < p.H; z++) for (let x = 0; x < p.W; x++) {
      const c = z * p.W + x; if (!p.fixed[c]) continue;
      const cc = (z >> 1) * w + (x >> 1);
      ch[cc] += p.h[c]; cnt[cc]++; cf[cc] = 1;
    }
    for (let i = 0; i < w * hh; i++) if (cf[i]) ch[i] /= cnt[i];
    levels.push({ h: ch, fixed: cf, W: w, H: hh });
  }
  for (let li = levels.length - 1; li >= 0; li--) {
    const Lv = levels[li];
    if (li < levels.length - 1) {
      const C = levels[li + 1];
      for (let z = 0; z < Lv.H; z++) for (let x = 0; x < Lv.W; x++) {
        const c = z * Lv.W + x; if (Lv.fixed[c]) continue;
        Lv.h[c] = C.h[Math.min(C.H - 1, z >> 1) * C.W + Math.min(C.W - 1, x >> 1)];
      }
    } else {
      // coarsest: start free cells at mean of fixed
      let s = 0, n = 0; for (let i = 0; i < Lv.h.length; i++) if (Lv.fixed[i]) { s += Lv.h[i]; n++; }
      for (let i = 0; i < Lv.h.length; i++) if (!Lv.fixed[i]) Lv.h[i] = s / n;
    }
    const iters = li === levels.length - 1 ? 400 : (li === 0 ? 60 : 80);
    sor(Lv.h, Lv.fixed, Lv.W, Lv.H, iters, 1.85);
  }
}

function sor(h, fixed, W, H, iters, w) {
  for (let it = 0; it < iters; it++) {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const c = z * W + x; if (fixed[c]) continue;
      let s = 0, n = 0;
      if (x > 0) { s += h[c - 1]; n++; } if (x < W - 1) { s += h[c + 1]; n++; }
      if (z > 0) { s += h[c - W]; n++; } if (z < H - 1) { s += h[c + W]; n++; }
      h[c] += w * (s / n - h[c]);
    }
  }
}

// value noise
function hash(x, z) { let n = x * 374761393 + z * 668265263; n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) & 0xffff) / 0xffff; }
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

// Height at world (x,z): triangle interpolation matching the render mesh split (a-b-d / b-c-d)
// Cells along a gap's edge mix trail corners and pit corners, and plain interpolation
// would slope the edge down and make every gap about a metre longer than it looks.
// There, decide from the trail itself whether the point is over the gap: over it,
// the ground is the pit floor; otherwise it is the trail, flat to the edge.
const GAPF = 1;
function pitEdge(T, c, x, z, u, v) {
  const F = T.fixed, W = T.W, cs = [c, c + 1, c + W, c + W + 1];
  let np = 0; for (const k of cs) if (F[k] === 4) np++;
  if (np === 0 || np === 4) return null;
  const L = T.L; let best = -1, bd = 1e9;
  const i0 = T.near[cs[(u > 0.5 ? 1 : 0) + (v > 0.5 ? 2 : 0)]];
  for (let j = Math.max(0, i0 - 5); j <= Math.min(L.n - 1, i0 + 5); j++) { const dd = (x - L.x[j]) ** 2 + (z - L.z[j]) ** 2; if (dd < bd) { bd = dd; best = j; } }
  const wts = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  const over = (L.flags[best] & GAPF) && Math.sqrt(bd) <= L.w[best] / 2 + 0.35;
  let sw = 0, sh = 0;
  for (let k = 0; k < 4; k++) if ((F[cs[k]] === 4) === !!over) { sw += wts[k] + 1e-6; sh += (wts[k] + 1e-6) * T.h[cs[k]]; }
  return sh / sw;
}
export function heightAt(T, x, z) {
  const fx = x - T.x0, fz = z - T.z0;
  let cx = Math.floor(fx), cz = Math.floor(fz);
  if (cx < 0) cx = 0; if (cz < 0) cz = 0; if (cx > T.W - 2) cx = T.W - 2; if (cz > T.H - 2) cz = T.H - 2;
  const u = Math.min(1, Math.max(0, fx - cx)), v = Math.min(1, Math.max(0, fz - cz));
  const c = cz * T.W + cx, a = T.h[c], b = T.h[c + 1], d = T.h[c + T.W], e = T.h[c + T.W + 1];
  const pit = pitEdge(T, c, x, z, u, v);
  if (pit !== null) return pit;
  // tris: (a,b,d) when u+v<=1 ; (b,e,d) otherwise
  if (u + v <= 1) return a + (b - a) * u + (d - a) * v;
  return e + (d - e) * (1 - u) + (b - e) * (1 - v);
}
export function normalAt(T, x, z, out) {
  const fx = x - T.x0, fz = z - T.z0;
  let cx = Math.floor(fx), cz = Math.floor(fz);
  if (cx < 0) cx = 0; if (cz < 0) cz = 0; if (cx > T.W - 2) cx = T.W - 2; if (cz > T.H - 2) cz = T.H - 2;
  const u = fx - cx, v = fz - cz;
  const c = cz * T.W + cx, a = T.h[c], b = T.h[c + 1], d = T.h[c + T.W], e = T.h[c + T.W + 1];
  if (pitEdge(T, c, x, z, u, v) !== null) { out.x = 0; out.y = 1; out.z = 0; return out; }
  let gx, gz;
  if (u + v <= 1) { gx = b - a; gz = d - a; } else { gx = e - d; gz = e - b; }
  const l = Math.hypot(gx, 1, gz);
  out.x = -gx / l; out.y = 1 / l; out.z = -gz / l; return out;
}
export function cellInfo(T, x, z) {
  const cx = Math.round(x - T.x0), cz = Math.round(z - T.z0);
  if (cx < 0 || cz < 0 || cx >= T.W || cz >= T.H) return -1;
  return cz * T.W + cx;
}
