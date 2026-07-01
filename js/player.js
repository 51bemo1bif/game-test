// player.js — first-person controller: pointer-lock mouse look, slow
// deliberate walking, circle-vs-AABB sliding collision, head bob.

import * as THREE from 'three';

const EYE_HEIGHT = 1.62;
const RADIUS = 0.34;
const WALK_SPEED = 2.05;

export class Player {
  constructor(camera, world, audio) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;

    this.position = new THREE.Vector3(0, EYE_HEIGHT, 3.2);
    this.yaw = 0;            // facing north, toward the easel
    this.pitch = 0;
    this.enabled = false;

    this.keys = new Set();
    this.bobPhase = 0;
    this.stepAccum = 0;
    this.velocity = new THREE.Vector3();

    camera.rotation.order = 'YXZ';

    document.addEventListener('keydown', (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.keys.add(e.code);
        e.preventDefault();
      }
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));

    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      this.yaw -= e.movementX * 0.0021;
      this.pitch -= e.movementY * 0.0021;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    });
  }

  get forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  key(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  update(dt) {
    if (!this.enabled) {
      this._applyCamera(0);
      return;
    }

    const input = new THREE.Vector3(
      (this.key('KeyD', 'ArrowRight') ? 1 : 0) - (this.key('KeyA', 'ArrowLeft') ? 1 : 0),
      0,
      (this.key('KeyS', 'ArrowDown') ? 1 : 0) - (this.key('KeyW', 'ArrowUp') ? 1 : 0)
    );

    const moving = input.lengthSq() > 0;
    if (moving) {
      input.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    }

    // heavy, deliberate acceleration
    const target = input.multiplyScalar(WALK_SPEED);
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, target.x, 8, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, target.z, 8, dt);

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this._collide();

    // head bob + footsteps
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    let bobOffset = 0;
    if (speed > 0.3) {
      this.bobPhase += dt * speed * 3.4;
      bobOffset = Math.sin(this.bobPhase) * 0.028;
      this.stepAccum += speed * dt;
      if (this.stepAccum > 1.05) {
        this.stepAccum = 0;
        this.audio.footstep(0.8 + Math.random() * 0.3);
      }
    } else {
      this.bobPhase = 0;
    }

    this._applyCamera(bobOffset);
  }

  _applyCamera(bobOffset) {
    this.camera.position.set(this.position.x, EYE_HEIGHT + bobOffset, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  _collide() {
    const p = this.position;
    // two passes let corners resolve cleanly
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.world.colliders) {
        if (!c.enabled) continue;
        const nx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX);
        const nz = THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ);
        const dx = p.x - nx;
        const dz = p.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= RADIUS * RADIUS) continue;

        if (d2 > 1e-9) {
          // outside the box — push out along the contact normal
          const d = Math.sqrt(d2);
          const push = (RADIUS - d) / d;
          p.x += dx * push;
          p.z += dz * push;
        } else {
          // centre is inside the box — exit along the shallowest axis
          const left = p.x - (c.minX - RADIUS);
          const right = (c.maxX + RADIUS) - p.x;
          const front = p.z - (c.minZ - RADIUS);
          const back = (c.maxZ + RADIUS) - p.z;
          const m = Math.min(left, right, front, back);
          if (m === left) p.x = c.minX - RADIUS;
          else if (m === right) p.x = c.maxX + RADIUS;
          else if (m === front) p.z = c.minZ - RADIUS;
          else p.z = c.maxZ + RADIUS;
        }
      }
    }
  }
}
