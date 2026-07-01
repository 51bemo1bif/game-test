// world.js — builds the Victorian mansion: geometry, colliders, candlelight,
// paintings, the three ingredients, and the pre-built "shifted" variants of
// rooms that the ShiftSystem swaps in behind the player's back.
//
// Layout (metres, -Z is north):
//   Gallery (vial) ── north hallway ── ATELIER ── east hallway ── Study (hair)
//                          │                                         │
//                          └──────── hidden passage ─────────────────┘
//   Music room (chisel) ── west hallway ── ATELIER

import * as THREE from 'three';
import { buildMaterials, portraitCanvas, masterpieceCanvas } from './textures.js';
import { createMeltMaterial } from './shaders.js';

const H = 3.4;   // wall height
const T = 0.3;   // wall thickness
const DOOR_W = 1.6, DOOR_H = 2.3;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.mats = buildMaterials();
    this.colliders = [];
    this.interactables = [];
    this.doors = [];
    this.flickerLights = [];
    this.flames = [];
    this.meltPaintings = [];   // { material, mesh }
    this.items = [];           // bobbing pickups
    this.textureCache = new Map();

    this._glowTex = this._makeGlowTexture();

    this._buildStructure();
    this._buildAtelier();
    this._buildGallery();
    this._buildStudy();
    this._buildMusicRoom();
    this._buildHallwayDressing();
    this._buildShiftVariants();
  }

  // ------------------------------------------------------------- helpers

  addCollider(minX, maxX, minZ, maxZ, enabled = true) {
    const c = { minX, maxX, minZ, maxZ, enabled };
    this.colliders.push(c);
    return c;
  }

  box(cx, cy, cz, sx, sy, sz, mat, { collide = true, parent = this.scene, castShadow = false } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(cx, cy, cz);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    let collider = null;
    if (collide && parent === this.scene) {
      collider = this.addCollider(cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2);
    }
    m.userData.collider = collider;
    return m;
  }

  // Clone wall materials per (rough) wall length so wallpaper tiles instead
  // of stretching one damask motif across a 16 m wall.
  _wallMat(mat, length) {
    if (!mat.map) return mat;
    const key = `${mat.uuid}:${Math.round(length * 2)}`;
    if (!this.textureCache.has(key)) {
      const m = mat.clone();
      m.map = mat.map.clone();
      m.map.needsUpdate = true;
      m.map.repeat.set(Math.max(1, length / 2), 1);
      this.textureCache.set(key, m);
    }
    return this.textureCache.get(key);
  }

  // wall running along X at fixed z
  wallX(z, x1, x2, mat = this.mats.wallRed, opts = {}) {
    const len = Math.abs(x2 - x1);
    return this.box((x1 + x2) / 2, H / 2, z, len, H, T, this._wallMat(mat, len), opts);
  }

  // wall running along Z at fixed x
  wallZ(x, z1, z2, mat = this.mats.wallRed, opts = {}) {
    const len = Math.abs(z2 - z1);
    return this.box(x, H / 2, (z1 + z2) / 2, T, H, len, this._wallMat(mat, len), opts);
  }

  doorwayWallX(z, x1, x2, cx, mat = this.mats.wallRed) {
    if (cx - DOOR_W / 2 > x1) this.wallX(z, x1, cx - DOOR_W / 2, mat);
    if (cx + DOOR_W / 2 < x2) this.wallX(z, cx + DOOR_W / 2, x2, mat);
    // lintel
    this.box(cx, (DOOR_H + H) / 2, z, DOOR_W, H - DOOR_H, T, mat, { collide: false });
    this._doorFrame(cx, z, 0);
  }

  doorwayWallZ(x, z1, z2, cz, mat = this.mats.wallRed) {
    if (cz - DOOR_W / 2 > z1) this.wallZ(x, z1, cz - DOOR_W / 2, mat);
    if (cz + DOOR_W / 2 < z2) this.wallZ(x, cz + DOOR_W / 2, z2, mat);
    this.box(x, (DOOR_H + H) / 2, cz, T, H - DOOR_H, DOOR_W, mat, { collide: false });
    this._doorFrame(x, cz, Math.PI / 2);
  }

  _doorFrame(a, b, rotY) {
    // a,b = x,z for rotY 0 (wall along X);  a,b swapped meaning handled by caller
    const g = new THREE.Group();
    const post = new THREE.BoxGeometry(0.12, DOOR_H + 0.12, T + 0.08);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(post, this.mats.trim);
      p.position.set(s * (DOOR_W / 2 + 0.02), (DOOR_H + 0.12) / 2, 0);
      g.add(p);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 0.28, 0.14, T + 0.08), this.mats.trim);
    top.position.set(0, DOOR_H + 0.05, 0);
    g.add(top);
    g.rotation.y = rotY;
    g.position.set(rotY === 0 ? a : a, 0, rotY === 0 ? b : b);
    this.scene.add(g);
  }

  makeDoor(x, z, rotYClosed, name, { locked = false } = {}) {
    // hinge at one edge of the 1.6 m opening
    const group = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.26, 0.07), this.mats.mahogany);
    panel.position.set(0.76, 1.13, 0);
    panel.castShadow = true;
    // recessed panels
    for (const py of [0.62, 1.62]) {
      const inset = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.02), this.mats.darkWood);
      inset.position.set(0.76, py, 0.045);
      group.add(inset);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), this.mats.gold);
    knob.position.set(1.36, 1.05, 0.07);
    group.add(panel, knob);

    // hinge sits at the -X edge of the opening (in door local space)
    const dirX = Math.cos(rotYClosed), dirZ = -Math.sin(rotYClosed);
    group.position.set(x - dirX * DOOR_W / 2, 0, z - dirZ * DOOR_W / 2);
    group.rotation.y = rotYClosed;
    this.scene.add(group);

    // collider spans the whole opening while shut
    const alongX = Math.abs(dirX) > 0.5;
    const collider = alongX
      ? this.addCollider(x - DOOR_W / 2, x + DOOR_W / 2, z - 0.15, z + 0.15)
      : this.addCollider(x - 0.15, x + 0.15, z - DOOR_W / 2, z + DOOR_W / 2);

    const door = {
      name, group, collider, locked,
      open: false, angle: 0, targetAngle: 0,
      baseRotY: rotYClosed,
      pos: new THREE.Vector3(x, 1.1, z),
    };
    group.userData.interact = { type: 'door', door };
    this.doors.push(door);
    this.interactables.push(group);
    return door;
  }

  floorAndCeiling(cx, cz, w, d, { ceilY = H, floorMat = null } = {}) {
    const fm = (floorMat || this.mats.floor).clone();
    fm.map = fm.map.clone();
    fm.map.needsUpdate = true;
    fm.map.repeat.set(w / 4, d / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), fm);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;

    const cm = this.mats.ceiling.clone();
    cm.map = cm.map.clone();
    cm.map.needsUpdate = true;
    cm.map.repeat.set(w / 4, d / 4);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cm);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, ceilY, cz);

    this.scene.add(floor, ceil);
    return floor;
  }

  _makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 190, 110, 1)');
    grad.addColorStop(0.4, 'rgba(255, 140, 60, 0.35)');
    grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  addCandle(x, y, z, {
    light = true, intensity = 16, distance = 15, shadow = false,
    waxH = 0.22, parent = this.scene,
  } = {}) {
    const g = new THREE.Group();
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, waxH, 8), this.mats.wax);
    wax.position.y = waxH / 2;
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffcf8a })
    );
    flame.scale.set(0.8, 2.1, 0.8);
    flame.position.y = waxH + 0.05;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._glowTex, color: 0xffb060, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
    }));
    glow.scale.set(0.55, 0.55, 1);
    glow.position.y = waxH + 0.07;
    g.add(wax, flame, glow);
    g.position.set(x, y, z);
    parent.add(g);

    let lightObj = null;
    if (light) {
      lightObj = new THREE.PointLight(0xff9c4a, intensity, distance, 2);
      lightObj.position.y = waxH + 0.12;
      if (shadow) {
        lightObj.castShadow = true;
        lightObj.shadow.mapSize.set(512, 512);
        lightObj.shadow.bias = -0.01;
      }
      g.add(lightObj);
      this.flickerLights.push({
        light: lightObj, base: intensity, seed: Math.random() * 100,
      });
    }
    this.flames.push({ flame, glow, seed: Math.random() * 100 });
    return { group: g, light: lightObj };
  }

  addCandelabra(x, z, opts = {}) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.35, 8), this.mats.gold);
    pole.position.y = 0.675;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.06, 10), this.mats.gold);
    base.position.y = 0.03;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.035, 0.035), this.mats.gold);
    arms.position.y = 1.32;
    g.add(pole, base, arms);
    g.position.set(x, 0, z);
    this.scene.add(g);
    // one real light in the middle, decorative flames on the arms
    this.addCandle(x, 1.34, z, { light: true, ...opts });
    this.addCandle(x - 0.27, 1.34, z, { light: false, waxH: 0.14 });
    this.addCandle(x + 0.27, 1.34, z, { light: false, waxH: 0.14 });
    this.addCollider(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
    return g;
  }

  addSconce(x, y, z, rotY, opts = {}) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.04), this.mats.gold);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.14), this.mats.gold);
    shelf.position.set(0, -0.12, 0.08);
    g.add(plate, shelf);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    const off = new THREE.Vector3(0, -0.1, 0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    this.addCandle(x + off.x, y + off.y, z + off.z, { waxH: 0.16, intensity: 11, distance: 13, ...opts });
  }

  portraitTexture(seed, dread) {
    const key = `${seed}:${dread}`;
    if (!this.textureCache.has(key)) {
      const tex = new THREE.CanvasTexture(portraitCanvas(seed, dread));
      tex.colorSpace = THREE.SRGBColorSpace;
      this.textureCache.set(key, tex);
    }
    return this.textureCache.get(key);
  }

  addPainting(x, y, z, rotY, w, h, seed, {
    dread = 0.45, melt = false, text = null, parent = this.scene,
  } = {}) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.09), this.mats.gold);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.05), this.mats.darkWood);
    backing.position.z = 0.01;
    const tex = this.portraitTexture(seed, dread);
    let canvasMat, meltEntry = null;
    if (melt) {
      canvasMat = createMeltMaterial(tex);
    } else {
      canvasMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    }
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), canvasMat);
    canvas.position.z = 0.055;
    g.add(frame, backing, canvas);
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
    if (melt) {
      meltEntry = { material: canvasMat, mesh: canvas };
      this.meltPaintings.push(meltEntry);
    }
    if (text) {
      g.userData.interact = { type: 'painting', text };
      this.interactables.push(g);
    }
    return g;
  }

  addItem(id, label, x, y, z, buildMesh) {
    const g = new THREE.Group();
    buildMesh(g);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._glowTex, color: 0xd4452a, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
    }));
    glow.scale.set(0.5, 0.5, 1);
    g.add(glow);
    g.position.set(x, y, z);
    g.userData.interact = { type: 'item', id, label };
    this.scene.add(g);
    this.interactables.push(g);
    const item = { id, group: g, baseY: y, seed: Math.random() * 10, collected: false };
    this.items.push(item);
    return item;
  }

  // --------------------------------------------------------- structure

  _buildStructure() {
    const M = this.mats;

    // ---- Atelier (10 x 10 at origin)
    this.floorAndCeiling(0, 0, 10, 10);
    this.doorwayWallX(-5, -5, 5, 0);                 // north → hallway
    this.wallX(5, -5, 5);                            // south
    this.doorwayWallZ(5, -5, 5, 0);                  // east → east hallway
    this.doorwayWallZ(-5, -5, 5, 0);                 // west → west hallway
    this.atelierDoorN = this.makeDoor(0, -5, 0, 'atelier-north');
    this.atelierDoorE = this.makeDoor(5, 0, Math.PI / 2, 'atelier-east');
    this.atelierDoorW = this.makeDoor(-5, 0, -Math.PI / 2, 'atelier-west');

    // ---- North hallway (3 wide, z -21..-5)
    this.floorAndCeiling(0, -13, 3, 16);
    this.wallZ(-1.5, -21, -5);
    this.wallZ(1.5, -21, -11);   // gap -11..-9 for hidden passage
    this.wallZ(1.5, -9, -5);

    // ---- Gallery (12 x 8, z -29..-21) — open archway, no door
    this.floorAndCeiling(0, -25, 12, 8);
    this.doorwayWallX(-21, -6, 6, 0, M.wallGreen);
    this.wallX(-29, -6, 6, M.wallGreen);
    this.wallZ(-6, -29, -21, M.wallGreen);
    this.wallZ(6, -29, -21, M.wallGreen);

    // ---- East hallway (x 5..15)
    this.floorAndCeiling(10, 0, 10, 3);
    this.wallX(-1.5, 5, 15);
    this.wallX(1.5, 5, 15);

    // ---- Study (x 15..23)
    this.floorAndCeiling(19, 0, 8, 8);
    this.doorwayWallZ(15, -4, 4, 0, M.wallGreen);    // west entrance (vanishing door)
    this.studyDoor = this.makeDoor(15, 0, Math.PI / 2, 'study-door');
    this.wallZ(23, -4, 4, M.wallGreen);
    this.wallX(4, 15, 23, M.wallGreen);
    // north wall with hidden opening (x 17.6..19.6) behind the bookcase
    this.wallX(-4, 15, 17.6, M.wallGreen);
    this.wallX(-4, 19.6, 23, M.wallGreen);
    this.box(18.6, (DOOR_H + H) / 2, -4, 2, H - DOOR_H, T, M.wallGreen, { collide: false });

    // ---- Hidden passage: leg A north from study, leg B west to north hallway
    this.floorAndCeiling(18.6, -7.5, 2, 7);
    this.floorAndCeiling(9.55, -10, 16.1, 2);
    this.wallZ(19.6, -11, -4);
    this.wallZ(17.6, -9, -4);
    this.wallX(-11, 1.5, 19.6);
    this.wallX(-9, 1.5, 17.6);

    // ---- West hallway (x -15..-5)
    this.floorAndCeiling(-10, 0, 10, 3);
    this.wallX(-1.5, -15, -5);
    this.wallX(1.5, -15, -5);

    // ---- Music room (x -25..-15)
    this.floorAndCeiling(-20, 0, 10, 8);
    this.doorwayWallZ(-15, -4, 4, 0);
    this.musicDoor = this.makeDoor(-15, 0, -Math.PI / 2, 'music-door');
    this.wallZ(-25, -4, 4);
    this.wallX(-4, -25, -15);
    this.wallX(4, -25, -15);
  }

  // ----------------------------------------------------------- atelier

  _buildAtelier() {
    // The easel and the unfinished masterpiece
    const easel = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.025, 0.035, 2.1, 6);
    for (const [lx, lz, tilt] of [[-0.45, 0.12, 0.12], [0.45, 0.12, -0.12], [0, -0.4, 0]]) {
      const leg = new THREE.Mesh(legGeo, this.mats.darkWood);
      leg.position.set(lx, 1.05, lz);
      leg.rotation.z = tilt;
      leg.rotation.x = lz < 0 ? -0.3 : 0.1;
      leg.castShadow = true;
      easel.add(leg);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.1), this.mats.darkWood);
    rail.position.set(0, 0.78, 0.2);
    easel.add(rail);

    this.masterpieceTex = new THREE.CanvasTexture(masterpieceCanvas(0));
    this.masterpieceTex.colorSpace = THREE.SRGBColorSpace;
    this.masterpieceMat = createMeltMaterial(this.masterpieceTex);
    const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), this.masterpieceMat);
    canvasMesh.position.set(0, 1.42, 0.24);
    canvasMesh.rotation.x = -0.08;
    easel.add(canvasMesh);
    this.meltPaintings.push({ material: this.masterpieceMat, mesh: canvasMesh, manual: true });

    easel.position.set(0, 0, -1.6);
    // canvas plane's +Z normal faces south, toward the entering player
    this.scene.add(easel);
    easel.userData.interact = { type: 'easel' };
    this.interactables.push(easel);
    this.easel = easel;
    this.masterpieceMesh = canvasMesh;
    this.addCollider(-0.7, 0.7, -2.3, -1.1);

    // paint table
    const table = this.box(2.6, 0.42, -3.4, 1.4, 0.84, 0.7, this.mats.mahogany, { castShadow: true });
    for (let i = 0; i < 5; i++) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.09, 8),
        new THREE.MeshStandardMaterial({
          color: [0x6a1015, 0x22301c, 0x1c2438, 0x594a16, 0x0d0a0c][i], roughness: 0.4,
        })
      );
      pot.position.set(2.15 + i * 0.22, 0.885, -3.35 + (i % 2) * 0.2);
      this.scene.add(pot);
    }

    // dust-sheeted furniture (ghost shapes)
    for (const [x, z, w, h, d] of [[-3.4, -3.2, 1.6, 1.3, 1.0], [3.6, 2.6, 1.2, 1.7, 1.2]]) {
      this.box(x, h / 2, z, w, h, d, this.mats.cloth, { castShadow: true });
    }

    // leaning stacks of old canvases
    for (const [x, z, ry, seed] of [[-4.5, 1.6, Math.PI / 2 - 0.18, 21], [-4.45, 2.9, Math.PI / 2 - 0.12, 22]]) {
      this.addPainting(x, 0.62, z, ry, 0.9, 1.15, seed, {
        dread: 0.35, text: 'Another failure. The face refuses to stay.',
      });
    }

    this.addCandelabra(-3.4, 3.6, { shadow: true, intensity: 18 });
    this.addCandelabra(3.5, -2.8, {});
    this.addSconce(-4.83, 2.1, 2.5, Math.PI / 2, {});

    // paintings on atelier walls
    this.addPainting(-2.8, 1.8, 4.83, Math.PI, 1.1, 1.4, 31, {
      dread: 0.5, text: 'She sat for me once. Only once.',
    });
    this.addPainting(2.8, 1.8, 4.83, Math.PI, 1.1, 1.4, 32, {
      dread: 0.6, melt: true, text: 'The paint will not dry. It has never dried.',
    });
  }

  // ----------------------------------------------------------- gallery

  _buildGallery() {
    // pedestal with the vial of blood
    this.box(0, 0.55, -26, 0.5, 1.1, 0.5, this.mats.mahogany, { castShadow: true });
    this.addItem('blood', 'Vial of Blood', 0, 1.32, -26, (g) => {
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: 0xa8c0c8, transparent: true, opacity: 0.3, roughness: 0.1 })
      );
      const blood = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10),
        new THREE.MeshStandardMaterial({
          color: 0x7a0f14, emissive: 0x4a0206, emissiveIntensity: 0.8, roughness: 0.25,
        })
      );
      blood.position.y = -0.02;
      const cork = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.032, 0.04, 8),
        new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 })
      );
      cork.position.y = 0.1;
      g.add(glass, blood, cork);
    });

    // long bench
    this.box(0, 0.25, -23, 2.4, 0.5, 0.55, this.mats.darkWood, { castShadow: true });

    // gallery paintings — the north pair melts as you approach
    this.addPainting(-3, 1.9, -28.83, 0, 1.5, 1.9, 41, {
      dread: 0.8, melt: true, text: 'The family, 1852. Painted after.',
    });
    this.addPainting(3, 1.9, -28.83, 0, 1.5, 1.9, 42, {
      dread: 0.9, melt: true, text: 'He kept painting her after the funeral.',
    });
    this.addPainting(-5.83, 1.8, -25, Math.PI / 2, 1.2, 1.5, 43, {
      dread: 0.5, text: 'A patron. His cheque bounced. His portrait did not survive it.',
    });
    this.addPainting(5.83, 1.8, -25, -Math.PI / 2, 1.2, 1.5, 44, {
      dread: 0.55, text: 'The eyes are lead white. Lead gets into everything.',
    });

    this.addCandelabra(-4.6, -22.2, { shadow: true, intensity: 18 });
    this.addCandelabra(4.6, -27.6, {});
  }

  // ------------------------------------------------------------- study

  _buildStudy() {
    // desk
    this.box(19.6, 0.78, 0.4, 1.8, 0.08, 0.9, this.mats.mahogany, { collide: false, castShadow: true });
    for (const [dx, dz] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) {
      this.box(19.6 + dx, 0.37, 0.4 + dz, 0.09, 0.74, 0.09, this.mats.darkWood, { collide: false });
    }
    this.addCollider(18.6, 20.6, -0.15, 0.95);
    // chair
    this.box(19.6, 0.45, 1.6, 0.5, 0.9, 0.5, this.mats.darkWood, { castShadow: true });

    // the lock of hair, coiled on the desk
    this.addItem('hair', 'Lock of Hair', 19.3, 0.95, 0.35, (g) => {
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.65 });
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 24), hairMat);
      coil.rotation.x = Math.PI / 2 - 0.35;
      const strand = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.01, 6, 20, 4.5), hairMat);
      strand.rotation.x = Math.PI / 2 - 0.1;
      strand.position.y = 0.02;
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.015, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x5a0e14, roughness: 0.6 })
      );
      ribbon.position.y = 0.01;
      g.add(coil, strand, ribbon);
    });

    // bookshelves along the south wall
    for (const bx of [16.7, 21.9]) {
      const shelf = this.box(bx, 1.35, 3.5, 1.9, 2.7, 0.5, this.mats.darkWood, { castShadow: true });
      for (let s = 0; s < 4; s++) {
        const row = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.42, 0.34),
          new THREE.MeshStandardMaterial({
            color: [0x3a2418, 0x1e2a20, 0x33202c, 0x2a1c14][s], roughness: 0.85,
          })
        );
        row.position.set(bx, 0.5 + s * 0.6, 3.42);
        this.scene.add(row);
      }
    }

    // THE BOOKCASE hiding the passage (slides aside during shift 2)
    this.bookcase = this.box(18.6, 1.5, -3.68, 2.1, 3.0, 0.55, this.mats.darkWood, { castShadow: true });
    this.bookcaseCollider = this.bookcase.userData.collider;
    for (let s = 0; s < 5; s++) {
      const row = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.4, 0.3),
        new THREE.MeshStandardMaterial({
          color: [0x2c1c12, 0x24301e, 0x301c26, 0x1c1410, 0x362218][s], roughness: 0.85,
        })
      );
      row.position.set(0, -1.28 + s * 0.58, 0.16);
      this.bookcase.add(row);
    }

    this.addCandle(19.9, 0.82, 0.6, { intensity: 13, distance: 13 });
    this.addSconce(22.83, 2.1, 0, -Math.PI / 2, {});

    this.addPainting(19, 1.9, 3.8, Math.PI, 1.2, 1.5, 51, {
      dread: 0.65, text: 'The critic. He said my work lacked life. I corrected that.',
    });
  }

  // -------------------------------------------------------- music room

  _buildMusicRoom() {
    // Everything that flips lives under this pivot (room centre, mid-height).
    this.musicPivot = new THREE.Group();
    this.musicPivot.position.set(-20, H / 2, 0);
    this.scene.add(this.musicPivot);
    const P = this.musicPivot;
    const relY = -H / 2; // floor level in pivot space

    // upright piano against the west wall
    const piano = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.35, 0.62), this.mats.mahogany);
    body.position.y = 0.675;
    body.castShadow = true;
    const keybed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.3), this.mats.darkWood);
    keybed.position.set(0, 0.92, 0.42);
    const keys = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.04, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.35 })
    );
    keys.position.set(0, 0.985, 0.42);
    piano.add(body, keybed, keys);
    piano.position.set(-4.1, relY, -1.2);
    piano.rotation.y = Math.PI / 2;
    P.add(piano);
    this.pianoCollider = this.addCollider(-24.9, -23.4, -2.2, -0.2);

    // stool
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 10), this.mats.darkWood);
    stool.position.set(-3.2, relY + 0.26, -1.2);
    stool.castShadow = true;
    P.add(stool);

    // chaise longue
    const chaise = new THREE.Group();
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.4, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x3c1a20, roughness: 0.9 })
    );
    seat.position.y = 0.42;
    seat.castShadow = true;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.7, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x3c1a20, roughness: 0.9 })
    );
    back.position.set(-0.75, 0.85, 0);
    chaise.add(seat, back);
    chaise.position.set(2.4, relY, 2.2);
    P.add(chaise);
    this.chaiseCollider = this.addCollider(-18.7, -16.5, 1.7, 2.8);

    // chandelier — hangs from the ceiling, until the ceiling is the floor
    const chand = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 20), this.mats.gold);
    ring.rotation.x = Math.PI / 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 6), this.mats.gold);
    stem.position.y = 0.4;
    chand.add(ring, stem);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this.addCandle(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42, {
        light: false, waxH: 0.12, parent: chand,
      });
    }
    chand.position.set(0, H / 2 - 0.85, 0);
    P.add(chand);

    this.musicLight = new THREE.PointLight(0xff9c4a, 26, 17, 2);
    this.musicLight.position.set(0, H / 2 - 0.9, 0);
    P.add(this.musicLight);
    this.musicFlicker = { light: this.musicLight, base: 26, seed: 42 };
    this.flickerLights.push(this.musicFlicker);

    // wall art — the east-wall canvas is the bait for the flip shift
    this.addPainting(-19, 1.9, -3.8, 0, 1.3, 1.6, 61, {
      dread: 0.7, melt: true, text: 'She played every evening. The house still remembers the tune.',
      parent: this.scene,
    });
    this.addPainting(-15.19, 1.7, 2.5, -Math.PI / 2, 1.0, 1.3, 62, {
      dread: 0.8, melt: true,
      text: 'A study of the music room. In the painting, the piano hangs from the ceiling.',
    });

    // THE BONE CHISEL — appears only after the room turns over
    this.chisel = this.addItem('chisel', 'Bone Chisel', -20.6, 0.35, -0.4, (g) => {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 0.16, 8), this.mats.bone);
      handle.rotation.z = Math.PI / 2.6;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.012), this.mats.bone);
      blade.position.set(0.1, -0.06, 0);
      blade.rotation.z = 0.35;
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.04, 0.014),
        new THREE.MeshStandardMaterial({ color: 0x6a1015, roughness: 0.4 })
      );
      edge.position.set(0.17, -0.085, 0);
      g.add(handle, blade, edge);
    });
    this.chisel.group.visible = false;
    this.chisel.hidden = true;
  }

  // ------------------------------------------------- hallway decoration

  _buildHallwayDressing() {
    // north hallway
    this.addSconce(-1.33, 2.1, -9, Math.PI / 2, {});
    this.addSconce(1.33, 2.1, -17, -Math.PI / 2, {});
    this.addPainting(1.33, 1.75, -13.5, -Math.PI / 2, 0.85, 1.1, 71, {
      dread: 0.4, text: 'A hallway is only a promise that two rooms stay put.',
    });
    this.addPainting(-1.33, 1.75, -18.5, Math.PI / 2, 0.85, 1.1, 72, { dread: 0.5 });

    // east hallway
    this.addSconce(10, 2.1, -1.33, 0, {});
    this.addPainting(7.5, 1.75, 1.33, Math.PI, 0.85, 1.1, 73, { dread: 0.45 });
    this.addPainting(12.5, 1.75, -1.33, 0, 0.85, 1.1, 74, {
      dread: 0.55, melt: true, text: 'It was not melting yesterday.',
    });

    // west hallway
    this.addSconce(-10, 2.1, 1.33, Math.PI, {});
    this.addPainting(-7.5, 1.75, -1.33, 0, 0.85, 1.1, 75, { dread: 0.45 });
    this.addPainting(-12.5, 1.75, 1.33, Math.PI, 0.85, 1.1, 76, {
      dread: 0.5, text: 'Listen. The piano knows you are coming.',
    });

    // hidden passage
    this.addSconce(10, 2.1, -10.83, 0, { intensity: 8, distance: 11 });
    this.addPainting(15, 1.75, -10.83, 0, 0.85, 1.1, 77, {
      dread: 0.85, text: 'This one is of you. It was painted long ago.',
    });
  }

  // ---------------------------------------- pre-built shifted geometry

  _buildShiftVariants() {
    const M = this.mats;

    // SHIFT 1 — the north hallway seals behind you; a massive portrait waits.
    this.shift1Group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3, H, 0.3), M.wallRed);
    wall.position.set(0, H / 2, -7.85);
    const bigFrame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.15, 0.12), M.gold);
    bigFrame.position.set(0, 1.68, -7.94);
    this.shift1Group.add(wall, bigFrame);

    this.deadEndMelt = createMeltMaterial(this.portraitTexture(666, 1.0));
    const bigPortrait = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.9), this.deadEndMelt);
    bigPortrait.position.set(0, 1.68, -8.02);
    bigPortrait.rotation.y = Math.PI;
    this.shift1Group.add(bigPortrait);
    this.meltPaintings.push({ material: this.deadEndMelt, mesh: bigPortrait });
    bigPortrait.userData.interact = {
      type: 'painting',
      text: 'This wall was not here. The portrait is of no one you know — yet.',
    };
    this.interactables.push(this.shift1Group);

    this.shift1Group.visible = false;
    this.scene.add(this.shift1Group);
    this.shift1Collider = this.addCollider(-1.5, 1.5, -8.0, -7.7, false);

    // SHIFT 2 — the study door becomes brick, weeping red paint.
    this.brickGroup = new THREE.Group();
    const brick = new THREE.Mesh(new THREE.BoxGeometry(0.34, H, DOOR_W + 0.1), M.brick);
    brick.position.set(15, H / 2, 0);
    this.brickGroup.add(brick);
    this.brickGroup.visible = false;
    this.scene.add(this.brickGroup);
    this.brickCollider = this.addCollider(14.8, 15.2, -0.9, 0.9, false);

    // SHIFT 5 — the west hallway stretches into an impossible corridor.
    this.stretchGroup = new THREE.Group();
    const cw = 1.6, ch = 2.5, x0 = -15, x1 = -58;
    const len = x0 - x1;
    const cx = (x0 + x1) / 2;
    const cFloor = new THREE.Mesh(new THREE.PlaneGeometry(len, cw), M.floor);
    cFloor.rotation.x = -Math.PI / 2;
    cFloor.position.set(cx, 0.02, 0);
    const cCeil = new THREE.Mesh(new THREE.PlaneGeometry(len, cw), M.ceiling);
    cCeil.rotation.x = Math.PI / 2;
    cCeil.position.set(cx, ch, 0);
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(len, ch, 0.2), M.wallRed);
    wallN.position.set(cx, ch / 2, -cw / 2 - 0.1);
    const wallS = new THREE.Mesh(new THREE.BoxGeometry(len, ch, 0.2), M.wallRed);
    wallS.position.set(cx, ch / 2, cw / 2 + 0.1);
    this.stretchGroup.add(cFloor, cCeil, wallN, wallS);

    // identical door frames marching into the dark
    for (let x = -19; x > x1 + 4; x -= 4) {
      for (const s of [-1, 1]) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.1), M.trim);
        fr.position.set(x, 1.05, s * (cw / 2 - 0.02));
        this.stretchGroup.add(fr);
      }
    }
    const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.3, ch, cw + 0.4), M.blackVoid);
    endCap.position.set(x1, ch / 2, 0);
    this.stretchGroup.add(endCap);

    // corridor candles — they live in sealed void space west of the mansion,
    // so they are invisible until the corridor exists; lights start snuffed
    // and are re-lit by the hallStretch shift.
    this.corridorFlickers = [];
    for (const ccx of [-26.5, -40]) {
      const { light } = this.addCandle(ccx, 1.55, 0.52, { intensity: 10, distance: 12 });
      const entry = this.flickerLights[this.flickerLights.length - 1];
      entry.base = 0;
      light.intensity = 0;
      this.corridorFlickers.push(entry);
    }

    this.stretchGroup.visible = false;
    this.scene.add(this.stretchGroup);
    this.stretchColliders = [
      this.addCollider(x1, x0, -cw / 2 - 0.2, -cw / 2, false),
      this.addCollider(x1, x0, cw / 2, cw / 2 + 0.2, false),
      this.addCollider(x1 - 0.2, x1 + 0.2, -cw / 2, cw / 2, false),
    ];
  }

  // -------------------------------------------------------- masterpiece

  setMasterpieceStage(stage) {
    this.masterpieceTex.image = masterpieceCanvas(stage);
    this.masterpieceTex.needsUpdate = true;
  }

  revealChisel() {
    this.chisel.group.visible = true;
    this.chisel.hidden = false;
  }

  // ------------------------------------------------------------ update

  update(t, dt, playerPos) {
    // candle flicker — layered sines approximate flame noise
    for (const f of this.flickerLights) {
      const n =
        Math.sin(t * 11 + f.seed) * 0.5 +
        Math.sin(t * 23 + f.seed * 2.7) * 0.3 +
        Math.sin(t * 41 + f.seed * 1.3) * 0.2;
      f.light.intensity = f.base * (0.82 + 0.22 * n);
    }
    const flick = 0.82 + 0.18 * Math.sin(t * 13.7);
    for (const f of this.flames) {
      const s = 1 + 0.18 * Math.sin(t * 17 + f.seed) + 0.1 * Math.sin(t * 31 + f.seed * 3);
      f.flame.scale.set(0.8 * s, 2.1 * (2 - s) * 0.9, 0.8 * s);
      f.glow.material.opacity = 0.65 + 0.25 * Math.sin(t * 19 + f.seed);
    }

    // melting paintings react to proximity (melt only ever advances)
    const wp = new THREE.Vector3();
    for (const mp of this.meltPaintings) {
      mp.material.uniforms.uTime.value = t;
      mp.material.uniforms.uLight.value = flick;
      if (mp.manual) continue;
      mp.mesh.getWorldPosition(wp);
      const d = wp.distanceTo(playerPos);
      const target = THREE.MathUtils.clamp((3.6 - d) / 2.6, 0, 1);
      const u = mp.material.uniforms.uMelt;
      if (target > u.value) {
        u.value = Math.min(target, u.value + dt * 0.35);
      }
    }

    // items bob and slowly turn
    for (const it of this.items) {
      if (it.collected || it.hidden) continue;
      it.group.position.y = it.baseY + Math.sin(t * 1.6 + it.seed) * 0.03;
      it.group.rotation.y = t * 0.7 + it.seed;
    }

    // doors swing
    for (const d of this.doors) {
      if (d.removed) continue;
      if (Math.abs(d.angle - d.targetAngle) > 0.001) {
        d.angle = THREE.MathUtils.damp(d.angle, d.targetAngle, 6, dt);
        d.group.rotation.y = d.baseRotY + d.angle;
      }
      if (d.collider) d.collider.enabled = Math.abs(d.angle) <= 0.6;
    }
  }
}
