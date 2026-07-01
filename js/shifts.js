// shifts.js — the Non-Euclidean Look-Away engine.
//
// Every shift swaps geometry ONLY while the changing region is outside the
// player's view, so the world is always different when they turn back:
//
//   mode 'away'  — fires the moment the player stands in the trigger zone
//                  with the target squarely behind them (forward · dir < -0.35).
//                  Walk past a doorway, and it is bricked over at your back.
//   mode 'stare' — fires while the player is pressed close to a bait object
//                  (a melting painting), putting the whole room behind them.

import * as THREE from 'three';
import { UI } from './ui.js';

const FIRE_DOT = -0.35;   // target must be this far behind the player
const STARE_DOT = 0.72;   // ...or the bait this squarely ahead

export class ShiftSystem {
  constructor(world, audio, player, state) {
    this.world = world;
    this.audio = audio;
    this.player = player;
    this.state = state;
    this.anims = [];
    this._fwd = new THREE.Vector3();
    this._dir = new THREE.Vector3();

    const w = world;

    this.shifts = [
      // ---- 1. The long hallway seals behind you: dead end, massive portrait.
      {
        id: 'hallwaySeal',
        mode: 'away',
        zone: { minX: -1.5, maxX: 1.5, minZ: -16, maxZ: -9.4 },
        target: new THREE.Vector3(0, 1.6, -6.8),
        done: false,
        when: () => true,
        apply: () => {
          w.shift1Group.visible = true;
          w.shift1Collider.enabled = true;
          this.audio.shiftSting({ x: 0, y: 1.7, z: -8 });
          setTimeout(() => this.audio.whisper({ x: 0, y: 1.7, z: -8.5 }), 900);
          UI.subtitle('Behind you, the hallway now ends in a wall that was never built.');
        },
      },

      // ---- 1b. Once the vial is taken, the dead end quietly un-happens.
      {
        id: 'hallwayUnseal',
        mode: 'away',
        zone: { minX: -6, maxX: 6, minZ: -29, maxZ: -21.5 },
        target: new THREE.Vector3(0, 1.6, -21.2),
        done: false,
        when: () =>
          this.byId('hallwaySeal').done && this.state.collected.has('blood'),
        apply: () => {
          w.shift1Group.visible = false;
          w.shift1Collider.enabled = false;
          this.audio.boom(0.6);
          this.audio.weep({ x: 0, y: 1.7, z: -13 }, 1.1);
          UI.subtitle('The house exhales. Somewhere, a wall remembers being a hallway.');
        },
      },

      // ---- 2. The study door becomes a brick wall weeping red paint.
      {
        id: 'studyBrick',
        mode: 'away',
        zone: { minX: 16.4, maxX: 23, minZ: -4, maxZ: 4 },
        target: new THREE.Vector3(15, 1.5, 0),
        done: false,
        when: () => true,
        apply: () => {
          const d = w.studyDoor;
          d.group.visible = false;
          d.removed = true;
          if (d.collider) d.collider.enabled = false;
          d.group.userData.interact.disabled = true;

          w.brickGroup.visible = true;
          w.brickCollider.enabled = true;

          // the bookcase drags itself aside, revealing the passage
          this.anims.push({
            mesh: w.bookcase, collider: w.bookcaseCollider,
            from: 18.6, to: 16.35, t: -1.4, dur: 2.2,
          });

          this.audio.shiftSting({ x: 15, y: 1.6, z: 0 });
          setTimeout(() => this.audio.creak({ x: 18.6, y: 1.5, z: -3.7 }, 1.6), 1400);
          UI.subtitle('The door you came through is brick now. Fresh paint runs down it like rain.');
        },
      },

      // ---- 3. The music room flips upside down at your back while you are
      //         pressed close to a painting, watching it melt.
      {
        id: 'musicFlip',
        mode: 'stare',
        zone: { minX: -18.2, maxX: -15.5, minZ: 0.3, maxZ: 4 },
        target: new THREE.Vector3(-15.15, 1.7, 2.5),
        maxDist: 2.5,
        done: false,
        when: () => true,
        apply: () => {
          w.musicPivot.rotation.x = Math.PI;
          w.pianoCollider.enabled = false;
          w.chaiseCollider.enabled = false;
          w.revealChisel();
          this.audio.shiftSting({ x: -20, y: 1.6, z: 0 });
          this.audio.boom(1.2);
          // the piano, now on the ceiling, plays four wrong notes
          const pianoPos = { x: -24, y: 2.6, z: 1.2 };
          [0, 1, 6, 8].forEach((semi, i) => {
            this.audio.pianoNote(220 * Math.pow(2, semi / 12), 0.6 + i * 0.45, 0.12, pianoPos);
          });
          UI.subtitle('The room has turned over like a page. Something clatters from the piano.');
        },
      },

      // ---- 4. The way back to the music room stretches into forever.
      {
        id: 'hallStretch',
        mode: 'away',
        zone: { minX: -12.5, maxX: -6.5, minZ: -1.5, maxZ: 1.5 },
        target: new THREE.Vector3(-15, 1.5, 0),
        done: false,
        when: () => this.state.collected.has('chisel'),
        apply: () => {
          const d = w.musicDoor;
          d.group.visible = false;
          d.removed = true;
          if (d.collider) d.collider.enabled = false;
          d.group.userData.interact.disabled = true;

          w.stretchGroup.visible = true;
          for (const c of w.stretchColliders) c.enabled = true;
          if (w.musicFlicker) w.musicFlicker.base = 0;
          w.musicLight.intensity = 0;
          for (const f of w.corridorFlickers) f.base = 10;

          this.audio.shiftSting({ x: -18, y: 1.6, z: 0 });
          this.audio.weep({ x: -32, y: 1.6, z: 0 }, 1.3);
          UI.subtitle('The music room is gone. The corridor behind you goes on further than the house does.');
        },
      },
    ];

    // one-time room sensors: atmosphere cues on first entry to a room
    this.sensors = [
      {
        zone: { minX: -6, maxX: 6, minZ: -29, maxZ: -21 }, done: false,
        fire: () => {
          this.audio.weep({ x: 0, y: 1.8, z: -27 }, 1.0);
          UI.subtitle('The gallery. Someone was weeping here — recently, or a century ago.');
        },
      },
      {
        zone: { minX: 15, maxX: 23, minZ: -4, maxZ: 4 }, done: false,
        fire: () => {
          this.audio.creak({ x: 19, y: 2, z: 2 }, 1.2);
          UI.subtitle('The study. The inkwell is dry, but the pen is wet.');
        },
      },
      {
        zone: { minX: -25, maxX: -15, minZ: -4, maxZ: 4 }, done: false,
        fire: () => {
          const p = { x: -24, y: 1.2, z: -1.2 };
          [0, 3, 6].forEach((semi, i) =>
            this.audio.pianoNote(196 * Math.pow(2, semi / 12), i * 0.5, 0.1, p));
          UI.subtitle('The music room. The keys are still warm.');
        },
      },
      {
        zone: { minX: 2, maxX: 19.6, minZ: -11, maxZ: -9 }, done: false,
        fire: () => {
          this.audio.whisper({ x: 10, y: 1.7, z: -10.5 });
          this.audio.heartbeat(2);
          UI.subtitle('A passage that has no business existing. It smells of linseed and rot.');
        },
      },
      {
        zone: { minX: -1.5, maxX: 1.5, minZ: -21, maxZ: -6 }, done: false,
        fire: () => this.audio.creak({ x: 0, y: 2.4, z: -12 }, 1.1),
      },
    ];

    this.onShift = null; // main.js hooks this for the sanity/post-fx spike
  }

  byId(id) {
    return this.shifts.find((s) => s.id === id);
  }

  _inZone(z) {
    const p = this.player.position;
    return p.x >= z.minX && p.x <= z.maxX && p.z >= z.minZ && p.z <= z.maxZ;
  }

  _dotTo(target) {
    this._dir.copy(target).sub(this.player.position);
    this._dir.y = 0;
    const len = this._dir.length();
    if (len < 1e-4) return { dot: 1, dist: 0 };
    this._dir.divideScalar(len);
    return { dot: this._fwd.dot(this._dir), dist: len };
  }

  update(dt) {
    this.player.camera.getWorldDirection(this._fwd);
    this._fwd.y = 0;
    if (this._fwd.lengthSq() > 0) this._fwd.normalize();

    for (const s of this.shifts) {
      if (s.done || !s.when() || !this._inZone(s.zone)) continue;
      const { dot, dist } = this._dotTo(s.target);
      const fire = s.mode === 'stare'
        ? (dot > STARE_DOT && dist < (s.maxDist || 2.5))
        : (dot < FIRE_DOT);
      if (fire) {
        s.done = true;
        s.apply();
        if (this.onShift) this.onShift(s);
      }
    }

    for (const sensor of this.sensors) {
      if (!sensor.done && this._inZone(sensor.zone)) {
        sensor.done = true;
        sensor.fire();
      }
    }

    // furniture animations kicked off by shifts (the sliding bookcase);
    // a negative starting t acts as a delay before the slide begins.
    for (const a of this.anims) {
      if (a.t >= a.dur) continue;
      a.t = Math.min(a.dur, a.t + dt);
      if (a.t <= 0) continue;
      const k = a.t / a.dur;
      const ease = k * k * (3 - 2 * k);
      const x = a.from + (a.to - a.from) * ease;
      const dx = x - a.mesh.position.x;
      a.mesh.position.x = x;
      if (a.collider) {
        a.collider.minX += dx;
        a.collider.maxX += dx;
      }
    }
  }
}
