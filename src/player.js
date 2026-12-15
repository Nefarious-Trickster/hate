import * as THREE from 'three';

const G = 24, JUMP_V = 7.6, JUMP_H = 5.4, WALK = 3.5, RUN = 6.1, R = 0.33, HEIGHT = 1.15, STEP = 0.42, MAX_SLOPE_NY = 0.8;
const tmpN = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(assets, physics, scene) {
    this.phys = physics; this.scene = scene;
    const { model, clips } = assets.hero();
    this.root = new THREE.Group(); this.root.name = 'player';
    this.tumble = new THREE.Group(); this.root.add(this.tumble);
    const box = new THREE.Box3().setFromObject(model); const s = HEIGHT / (box.max.y - box.min.y);
    model.scale.multiplyScalar(s); model.position.y = -box.min.y * s;
    this.body = new THREE.Group(); this.body.add(model); this.tumble.add(this.body);
    this.model = model;
    scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const c of clips) { const a = this.mixer.clipAction(c); this.actions[c.name] = a; }
    this.actions.Jump.setLoop(THREE.LoopOnce); this.actions.Jump.clampWhenFinished = true;
    this.actions.Loose.setLoop(THREE.LoopOnce); this.actions.Loose.clampWhenFinished = true;
    this.cur = null; this.play('Idle');
    this.headTop = model.getObjectByName('HeadTop_End_07') || model.getObjectByName('Head_06');
    this.capMeshes = ['Object_47', 'Object_48', 'Object_49'].map(n => model.getObjectByName(n)).filter(Boolean);
    this.hats = {}; this.hatName = 'cap'; this.hatObj = null; this.hatOff = false;
    this.assets = assets;

    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.mode = 'play'; this.onGround = false; this.ground = null; this.groundN = new THREE.Vector3(0, 1, 0);
    this.coyote = 0; this.jumpBuf = 0; this.ragT = 0; this.restT = 0; this.getupT = 0; this.airT = 0; this.fallStartY = 0;
    this.stepDist = 0; this.events = []; this.sliding = false; this.invert = 0; this.windX = 0; this.windZ = 0; this.ice = 0;
    this.near = [];
    this.lastSafe = new THREE.Vector3();
  }

  play(name, fade = 0.18, speed = 1) {
    const a = this.actions[name]; if (!a || this.cur === a) { if (a) a.timeScale = speed; return; }
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1);
    if (this.cur) a.crossFadeFrom(this.cur, fade, false);
    a.play(); this.cur = a;
  }

  setHat(name) {
    this.hatName = name;
    for (const m of this.capMeshes) m.visible = name === 'cap';
    if (this.hatObj) { this.scene.remove(this.hatObj); this.hatObj = null; }
    if (name && name !== 'cap') {
      const map = { cowboy: 'hatCowboy', knit: 'hatKnit', top: 'hatTop', party: 'hatParty' };
      this.hatObj = this.assets.make(map[name]);
      this.scene.add(this.hatObj);
    }
  }
  // the cap is taken by a tree: hide it on the head, caller shows a copy elsewhere
  loseHat() { this.hatOff = true; for (const m of this.capMeshes) m.visible = false; if (this.hatObj) this.hatObj.visible = false; }
  restoreHat() { this.hatOff = false; this.setHat(this.hatName); }

  spawn(p, yaw = 0) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.mode = 'play'; this.onGround = false;
    this.tumble.rotation.set(0, 0, 0); this.ragT = 0; this.invert = 0; this.windX = this.windZ = 0; this.fallStartY = p.y; this.airT = 0; this.ice = 0; this.events.length = 0;
    this.play('Idle', 0);
    this.lastSafe.copy(p);
  }

  knock(vx, vy, vz, minTime = 0.7) {
    if (this.mode === 'dead') return;
    this.mode = 'ragdoll'; this.vel.set(vx, vy, vz); this.ragT = minTime; this.restT = 0; this.onGround = false;
    this.pos.y += 0.08; this.spin = new THREE.Vector3(vz, 0, -vx).normalize().multiplyScalar(6 + Math.hypot(vx, vz) * 0.6);
    if (!isFinite(this.spin.x)) this.spin.set(6, 0, 0);
    this.play('Jump', 0.05, 1.6);
    this.events.push({ type: 'knock' });
  }
  kill() { if (this.mode === 'dead') return false; this.mode = 'dead'; this.deadT = 0; this.vel.multiplyScalar(0.2); this.play('Loose', 0.08); return true; }

  // input: {x, z (camera-relative move), run, jump(pressed edge), camYaw}
  update(dt, input) {
    const steps = Math.ceil(dt / (1 / 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h, input, i === 0);
    this.animate(dt, input);
  }

  step(dt, input, first) {
    const P = this.phys, pos = this.pos, vel = this.vel;
    if (this.invert > 0) this.invert -= dt;
    if (this.mode === 'dead') {
      vel.y -= G * dt; pos.addScaledVector(vel, dt);
      const g = this.groundAt(pos.x, pos.z, pos.y);
      if (pos.y < g.y) { pos.y = g.y; vel.set(0, 0, 0); }
      this.deadT += dt; return;
    }
    if (this.mode === 'frozen') { vel.set(0, 0, 0); return; }
    let wx = 0, wz = 0;
    const ctrl = this.mode === 'play';
    if (ctrl) {
      let ix = input.x, iz = input.z; if (this.invert > 0) { ix = -ix; iz = -iz; }
      const len = Math.hypot(ix, iz);
      if (len > 0.01) {
        const sp = (input.run ? RUN : WALK) * Math.min(1, len);
        const cy = Math.cos(input.camYaw), sy = Math.sin(input.camYaw);
        // camera forward = (-sin, -cos) ; right = (cos, -sin)
        wx = (ix * cy - iz * sy) / Math.max(1, len) * sp;
        wz = (-ix * sy - iz * cy) / Math.max(1, len) * sp;
      }
      if (input.jump && first) this.jumpBuf = 0.15;
    }
    if (this.jumpBuf > 0) this.jumpBuf -= dt;
    if (this.coyote > 0) this.coyote -= dt;

    // horizontal acceleration
    const steep = this.onGround && this.groundN.y < MAX_SLOPE_NY && !this.ground;
    this.sliding = steep;
    if (this.mode === 'play') {
      if (steep) {
        // can't push uphill
        const dx = this.groundN.x, dz = this.groundN.z, dl = Math.hypot(dx, dz) || 1;
        const up = -(wx * dx + wz * dz) / dl; if (up > 0) { wx += dx / dl * up; wz += dz / dl * up; }
        vel.x += (wx - vel.x) * Math.min(1, 2.5 * dt); vel.z += (wz - vel.z) * Math.min(1, 2.5 * dt);
        vel.x += this.groundN.x * G * 1.1 * dt; vel.z += this.groundN.z * G * 1.1 * dt;
      } else {
        if (!this.onGround) { // in the air you keep your momentum; input only steers
          const cs = Math.hypot(vel.x, vel.z), ws = Math.hypot(wx, wz);
          if (ws < 0.01) { wx = vel.x; wz = vel.z; } else if (cs > ws) { wx *= cs / ws; wz *= cs / ws; }
        }
        const acc = this.onGround ? (this.ice > 0 ? 3 : 24) : 7;
        const dvx = wx - vel.x, dvz = wz - vel.z, dl = Math.hypot(dvx, dvz), mx = acc * dt;
        if (dl > mx) { vel.x += dvx / dl * mx; vel.z += dvz / dl * mx; } else { vel.x = wx; vel.z = wz; }
      }
      vel.x += this.windX * dt; vel.z += this.windZ * dt;
      if (this.jumpBuf > 0 && (this.onGround && !steep || this.coyote > 0)) {
        vel.y = JUMP_V; this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
        // jumping while moving always launches you at near running speed, so normal gaps
        // don't depend on holding run
        const ws = Math.hypot(wx, wz), hs0 = Math.hypot(vel.x, vel.z);
        if (ws > 0.5 && hs0 > 2.5 && hs0 < JUMP_H) { const k = JUMP_H / ws; vel.x = wx * k; vel.z = wz * k; }
        this.events.push({ type: 'jump' }); this.play('Jump', 0.08, 1.3);
        if (this.ground && this.ground.vy) vel.y += Math.max(0, this.ground.vy);
      }
    } else if (this.mode === 'ragdoll') {
      if (this.onGround) { const f = Math.exp(-(steep ? 0.6 : 5) * dt); vel.x *= f; vel.z *= f; if (steep) { vel.x += this.groundN.x * G * dt; vel.z += this.groundN.z * G * dt; } }
      vel.x += this.windX * dt; vel.z += this.windZ * dt;
    } else if (this.mode === 'getup') {
      vel.x *= Math.exp(-10 * dt); vel.z *= Math.exp(-10 * dt);
    }
    const hs = Math.hypot(vel.x, vel.z); if (hs > 26) { vel.x *= 26 / hs; vel.z *= 26 / hs; }
    vel.y -= G * dt; if (vel.y < -40) vel.y = -40;

    // carry with moving ground
    if (this.onGround && this.ground && (this.ground.vx || this.ground.vz)) { pos.x += (this.ground.vx || 0) * dt; pos.z += (this.ground.vz || 0) * dt; }

    const ox = pos.x, oz = pos.z, oy = pos.y;
    pos.x += vel.x * dt; pos.z += vel.z * dt; pos.y += vel.y * dt;

    // colliders: push out sideways
    const list = P.near(pos.x, pos.z, this.near);
    for (const c of list) {
      if (!c.solid && c.kind === 'box') continue;
      if (c.kind === 'cyl') {
        if (pos.y + HEIGHT < c.y0 || pos.y > c.y1 - 0.05) continue;
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), rr = c.r + R;
        if (d < rr && d > 1e-5) {
          if (c.top && pos.y > c.y1 - STEP) continue;
          pos.x = c.x + dx / d * rr; pos.z = c.z + dz / d * rr;
          const vn = (vel.x * dx + vel.z * dz) / d; if (vn < 0) { vel.x -= vn * dx / d; vel.z -= vn * dz / d; }
          if (c.onTouch) c.onTouch(this, c);
        }
      } else {
        const top = c.y + c.hy, bot = c.y - c.hy;
        if (pos.y > top - STEP || pos.y + HEIGHT < bot) continue;
        let [lx, lz] = P.local(c, pos.x, pos.z);
        const ex = c.hx + R, ez = c.hz + R;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx) * ex; else lz = Math.sign(lz) * ez;
          const [nx, nz] = P.toWorld(c, lx, lz);
          const ddx = nx - pos.x, ddz = nz - pos.z, dl = Math.hypot(ddx, ddz) || 1;
          pos.x = nx; pos.z = nz;
          const vn = (vel.x * ddx + vel.z * ddz) / dl; if (vn < 0) { vel.x -= vn * ddx / dl; vel.z -= vn * ddz / dl; }
          if (c.onTouch) c.onTouch(this, c);
        }
      }
    }

    // ground
    const g = this.groundAt(pos.x, pos.z, pos.y);
    const wasGround = this.onGround;
    const snap = wasGround && vel.y <= 0.5 && this.mode === 'play' ? 0.35 : 0.0;
    if (pos.y <= g.y + snap) {
      const impact = -vel.y;
      pos.y = g.y;
      this.groundN.copy(g.n); this.ground = g.c;
      if (!wasGround) {
        this.events.push({ type: 'land', v: impact, fall: this.fallStartY - pos.y });
        if (this.mode === 'ragdoll' && impact > 5) { vel.y = impact * 0.32; pos.y += 0.02; this.onGround = false; this.events.push({ type: 'bounce', v: impact }); return; }
      }
      if (vel.y < 0) vel.y = 0;
      // on steep terrain keep velocity along the surface
      if (!g.c && g.n.y < MAX_SLOPE_NY) {
        const vn = vel.x * g.n.x + vel.y * g.n.y + vel.z * g.n.z; if (vn < 0) { vel.x -= vn * g.n.x; vel.y -= vn * g.n.y; vel.z -= vn * g.n.z; }
      }
      this.onGround = true; this.coyote = 0.12; this.airT = 0;
      if (g.c && g.c.onStand) g.c.onStand(this, g.c);
      if (!g.c && g.n.y >= MAX_SLOPE_NY && this.mode === 'play') this.lastSafe.copy(pos);
    } else {
      if (wasGround) this.fallStartY = pos.y;
      this.onGround = false; this.ground = null; this.airT += dt;
      if (pos.y > this.fallStartY) this.fallStartY = pos.y;
    }
    // ceiling (boxes)
    if (vel.y > 0) for (const c of list) {
      if (c.kind !== 'box' || !c.solid) continue;
      const bot = c.y - c.hy; if (pos.y + HEIGHT < bot || pos.y > bot) continue;
      const [lx, lz] = P.local(c, pos.x, pos.z);
      if (Math.abs(lx) < c.hx && Math.abs(lz) < c.hz) { vel.y = 0; pos.y = bot - HEIGHT; }
    }

    // ragdoll timers
    if (this.mode === 'ragdoll') {
      this.ragT -= dt;
      if (this.onGround && Math.hypot(vel.x, vel.z) < 1.6 && this.ragT <= 0) { this.restT += dt; if (this.restT > 0.45) { this.mode = 'getup'; this.getupT = 0.55; } }
      else this.restT = 0;
    } else if (this.mode === 'getup') {
      this.getupT -= dt; if (this.getupT <= 0) { this.mode = 'play'; }
    }
  }

  groundAt(x, z, y) {
    const P = this.phys;
    let gy = P.terrain(x, z), gc = null;
    for (const c of this.near) {
      if (c.kind === 'cyl') {
        if (!c.top) continue;
        const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > c.r * c.r) continue;
        if (y >= c.y1 - STEP - 0.05 && c.y1 > gy) { gy = c.y1; gc = c; }
        continue;
      }
      if (!c.solid && !c.floor) continue;
      const top = c.y + c.hy;
      if (y < top - STEP - 0.05 || top <= gy) continue;
      const [lx, lz] = P.local(c, x, z);
      const m = c.floor ? 0.0 : 0.12;
      if (Math.abs(lx) <= c.hx + m && Math.abs(lz) <= c.hz + m) { gy = top; gc = c; }
    }
    if (gc) tmpN.set(0, 1, 0); else P.terrainNormal(x, z, tmpN);
    return { y: gy, c: gc, n: tmpN };
  }

  animate(dt, input) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.mode === 'play') {
      if (hs > 0.3 && !this.sliding) {
        const target = Math.atan2(this.vel.x, this.vel.z);
        let d = target - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        this.yaw += d * Math.min(1, dt * 12);
      }
      if (!this.onGround && this.airT > 0.12) { if (this.cur !== this.actions.Jump) this.play('Jump', 0.15, 1.0); }
      else if (this.onGround) {
        if (this.sliding) this.play('Jump', 0.2, 0.0001);
        else if (hs > 4.6) this.play('Run', 0.2, hs / 6);
        else if (hs > 0.4) this.play('Walk', 0.2, Math.max(0.6, hs / 2.6));
        else this.play('Idle', 0.25);
      }
      // footsteps
      if (this.onGround && hs > 0.4 && !this.sliding) {
        this.stepDist += hs * dt;
        const stride = hs > 4.6 ? 1.35 : 0.75;
        if (this.stepDist > stride) { this.stepDist = 0; this.events.push({ type: 'step' }); }
      }
      this.tumble.rotation.x *= Math.exp(-12 * dt); this.tumble.rotation.z *= Math.exp(-12 * dt);
      this.tumble.position.y *= Math.exp(-12 * dt);
    } else if (this.mode === 'ragdoll') {
      if (!this.onGround || hs > 2) {
        this.tumble.rotation.x += this.spin.x * dt * (this.onGround ? 0.4 : 1);
        this.tumble.rotation.z += this.spin.z * dt * (this.onGround ? 0.4 : 1);
      } else {
        // settle lying down
        const tx = Math.round(this.tumble.rotation.x / Math.PI) * Math.PI - Math.PI / 2 * Math.sign(this.spin.x || 1) * 0.0;
        this.tumble.rotation.x += (tx - this.tumble.rotation.x) * Math.min(1, dt * 6);
        this.tumble.rotation.z += (Math.round(this.tumble.rotation.z / (Math.PI / 2)) * Math.PI / 2 - this.tumble.rotation.z) * Math.min(1, dt * 6);
      }
      this.tumble.position.y = 0.45;
    } else if (this.mode === 'getup') {
      const k = Math.min(1, dt * 9);
      const nx = Math.round(this.tumble.rotation.x / (Math.PI * 2)) * Math.PI * 2, nz = Math.round(this.tumble.rotation.z / (Math.PI * 2)) * Math.PI * 2;
      this.tumble.rotation.x += (nx - this.tumble.rotation.x) * k; this.tumble.rotation.z += (nz - this.tumble.rotation.z) * k;
      this.tumble.position.y *= 1 - k;
      this.play('Idle', 0.2);
    }
    this.mixer.update(dt);
    this.root.position.copy(this.pos);
    this.root.rotation.y = 0;
    this.body.rotation.y = this.yaw;
    // hat follows head
    if (this.hatObj && this.headTop) {
      this.root.updateMatrixWorld(true);
      this.headTop.getWorldPosition(this.hatObj.position);
      this.body.getWorldQuaternion(this.hatObj.quaternion);
      tmpV.set(0, -0.07, 0).applyQuaternion(this.hatObj.quaternion);
      this.hatObj.position.add(tmpV);
      this.hatObj.visible = !this.hatOff;
    }
  }
  get center() { return tmpV.copy(this.pos).setY(this.pos.y + 0.6); }
}
