import { heightAt, normalAt } from './terrain.js';

// Simple world: heightfield + yaw-rotated boxes + vertical cylinders.
export class Physics {
  constructor(T) {
    this.T = T; this.cell = 8; this.grid = new Map(); this.dynamic = [];
  }
  _key(x, z) { return (Math.floor(x / this.cell) * 73856093) ^ (Math.floor(z / this.cell) * 19349663); }
  _insert(c) {
    const r = c.kind === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
    for (let x = Math.floor((c.x - r) / this.cell); x <= Math.floor((c.x + r) / this.cell); x++)
      for (let z = Math.floor((c.z - r) / this.cell); z <= Math.floor((c.z + r) / this.cell); z++) {
        const k = (x * 73856093) ^ (z * 19349663);
        let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); }
        a.push(c);
      }
  }
  // box: center x,y,z; half extents; yaw radians. dynamic boxes can be moved each frame.
  addBox(o) {
    const c = { kind: 'box', active: true, yaw: 0, solid: true, ...o };
    c.cos = Math.cos(c.yaw); c.sin = Math.sin(c.yaw);
    if (o.dynamic) this.dynamic.push(c); else this._insert(c);
    return c;
  }
  addCyl(o) {
    const c = { kind: 'cyl', active: true, ...o };
    if (o.dynamic) this.dynamic.push(c); else this._insert(c);
    return c;
  }
  setYaw(c, yaw) { c.yaw = yaw; c.cos = Math.cos(yaw); c.sin = Math.sin(yaw); }
  remove(c) { c.active = false; const i = this.dynamic.indexOf(c); if (i >= 0) this.dynamic.splice(i, 1); }

  near(x, z, out) {
    out.length = 0;
    const k = this._key(x, z), a = this.grid.get(k);
    if (a) for (const c of a) if (c.active) out.push(c);
    // neighbours (colliders spanning borders are inserted in each cell, but the player radius may straddle)
    const fx = x / this.cell - Math.floor(x / this.cell), fz = z / this.cell - Math.floor(z / this.cell);
    const nx = fx < 0.15 ? -1 : fx > 0.85 ? 1 : 0, nz = fz < 0.15 ? -1 : fz > 0.85 ? 1 : 0;
    const add = (dx, dz) => { const b = this.grid.get(this._key(x + dx * this.cell, z + dz * this.cell)); if (b) for (const c of b) if (c.active && !out.includes(c)) out.push(c); };
    if (nx) add(nx, 0); if (nz) add(0, nz); if (nx && nz) add(nx, nz);
    for (const c of this.dynamic) if (c.active) out.push(c);
    return out;
  }

  terrain(x, z) { return heightAt(this.T, x, z); }
  terrainNormal(x, z, out) { return normalAt(this.T, x, z, out); }

  // local coords for box
  // matches three.js rotation.y = yaw (world = Ry * local)
  local(c, x, z) { const dx = x - c.x, dz = z - c.z; return [dx * c.cos - dz * c.sin, dx * c.sin + dz * c.cos]; }
  toWorld(c, lx, lz) { return [c.x + c.cos * lx + c.sin * lz, c.z - c.sin * lx + c.cos * lz]; }
}
