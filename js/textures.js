// textures.js — every texture in the game is painted procedurally onto 2D
// canvases at load time, so the game needs zero external assets.

import * as THREE from 'three';

// Deterministic RNG so portraits are stable per seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(canvas, { repeat = [1, 1], srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- wood floor

export function woodFloorTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(101);
  const plankH = 64;

  for (let row = 0; row < 512 / plankH; row++) {
    const shade = 26 + rnd() * 14;
    g.fillStyle = `rgb(${shade + 20}, ${shade + 4}, ${shade - 6})`;
    g.fillRect(0, row * plankH, 512, plankH);

    // grain streaks
    for (let i = 0; i < 46; i++) {
      const y = row * plankH + rnd() * plankH;
      const alpha = 0.05 + rnd() * 0.12;
      g.strokeStyle = rnd() > 0.5
        ? `rgba(12, 6, 3, ${alpha})`
        : `rgba(96, 58, 30, ${alpha * 0.7})`;
      g.lineWidth = 0.5 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 64) {
        g.lineTo(x, y + Math.sin(x * 0.02 + rnd() * 6) * 2.5);
      }
      g.stroke();
    }

    // knots
    if (rnd() > 0.5) {
      const kx = rnd() * 512, ky = row * plankH + plankH * (0.3 + rnd() * 0.4);
      const kr = 3 + rnd() * 6;
      const grad = g.createRadialGradient(kx, ky, 0, kx, ky, kr);
      grad.addColorStop(0, 'rgba(10, 5, 2, 0.85)');
      grad.addColorStop(1, 'rgba(10, 5, 2, 0)');
      g.fillStyle = grad;
      g.fillRect(kx - kr, ky - kr, kr * 2, kr * 2);
    }

    // plank seams + butt joints
    g.fillStyle = 'rgba(0, 0, 0, 0.75)';
    g.fillRect(0, row * plankH - 1, 512, 2);
    const joint = rnd() * 512;
    g.fillRect(joint, row * plankH, 2, plankH);
  }

  // grime
  for (let i = 0; i < 220; i++) {
    const rnd2 = rnd();
    g.fillStyle = `rgba(0, 0, 0, ${0.03 + rnd2 * 0.05})`;
    g.beginPath();
    g.arc(rnd() * 512, rnd() * 512, 6 + rnd() * 30, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

// ---------------------------------------------------------------- wallpaper

export function wallpaperTexture(hue = 'red') {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(hue === 'red' ? 33 : 71);

  const base = hue === 'red' ? [58, 22, 24] : [26, 38, 30];
  const motif = hue === 'red' ? [86, 40, 38] : [46, 62, 46];

  g.fillStyle = `rgb(${base[0]}, ${base[1]}, ${base[2]})`;
  g.fillRect(0, 0, 512, 512);

  // subtle vertical stripes
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = 'rgba(0, 0, 0, 0.10)';
    g.fillRect(x, 0, 30, 512);
  }

  // damask diamond motifs
  const step = 64;
  g.strokeStyle = `rgba(${motif[0]}, ${motif[1]}, ${motif[2]}, 0.9)`;
  g.lineWidth = 2;
  for (let y = 0; y < 512 + step; y += step) {
    for (let x = 0; x < 512 + step; x += step) {
      const ox = ((y / step) % 2) * (step / 2);
      const cx = x + ox, cy = y;
      g.beginPath();
      g.moveTo(cx, cy - 18);
      g.quadraticCurveTo(cx + 14, cy, cx, cy + 18);
      g.quadraticCurveTo(cx - 14, cy, cx, cy - 18);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 4, 0, Math.PI * 2);
      g.stroke();
      // small flourishes
      g.beginPath();
      g.moveTo(cx - 10, cy);
      g.quadraticCurveTo(cx, cy - 8, cx + 10, cy);
      g.stroke();
    }
  }

  // water stains / grime
  for (let i = 0; i < 24; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(8, 4, 4, 0.22)');
    grad.addColorStop(1, 'rgba(8, 4, 4, 0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // peeling patches revealing plaster
  for (let i = 0; i < 7; i++) {
    const x = rnd() * 512, y = rnd() * 512;
    g.save();
    g.translate(x, y);
    g.rotate(rnd() * Math.PI);
    g.fillStyle = 'rgb(118, 106, 88)';
    g.beginPath();
    g.moveTo(0, 0);
    let px = 0, py = 0;
    for (let s = 0; s < 6; s++) {
      px += (rnd() - 0.3) * 46;
      py += (rnd() - 0.5) * 34;
      g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    // curled torn edge
    g.strokeStyle = 'rgba(15, 8, 8, 0.9)';
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }

  // darkened top and bottom (soot)
  const soot = g.createLinearGradient(0, 0, 0, 512);
  soot.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
  soot.addColorStop(0.25, 'rgba(0, 0, 0, 0)');
  soot.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
  soot.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  g.fillStyle = soot;
  g.fillRect(0, 0, 512, 512);

  return c;
}

// -------------------------------------------------- brick with dripping paint

export function brickDripTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(55);

  g.fillStyle = 'rgb(46, 40, 42)'; // mortar
  g.fillRect(0, 0, 512, 512);

  const bh = 42, bw = 106;
  for (let row = 0; row * bh < 512; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col * bw < 512; col++) {
      const x = col * bw + off, y = row * bh;
      const r = 58 + rnd() * 22, gg = 30 + rnd() * 10, b = 26 + rnd() * 8;
      g.fillStyle = `rgb(${r}, ${gg}, ${b})`;
      g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      // pitting
      for (let i = 0; i < 8; i++) {
        g.fillStyle = `rgba(0, 0, 0, ${0.08 + rnd() * 0.14})`;
        g.beginPath();
        g.arc(x + 3 + rnd() * (bw - 6), y + 3 + rnd() * (bh - 6), 1 + rnd() * 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // dripping paint — dark red runs from irregular heights
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 512;
    const top = rnd() * 160;
    const len = 80 + rnd() * (512 - top - 60);
    const w = 3 + rnd() * 9;
    const alpha = 0.55 + rnd() * 0.4;
    const grad = g.createLinearGradient(0, top, 0, top + len);
    grad.addColorStop(0, `rgba(96, 12, 16, ${alpha})`);
    grad.addColorStop(0.85, `rgba(70, 6, 10, ${alpha})`);
    grad.addColorStop(1, 'rgba(70, 6, 10, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - w / 2, top);
    g.quadraticCurveTo(x - w * 0.7, top + len * 0.5, x - w * 0.25, top + len);
    g.lineTo(x + w * 0.25, top + len);
    g.quadraticCurveTo(x + w * 0.7, top + len * 0.5, x + w / 2, top);
    g.closePath();
    g.fill();
    // droplet bulb at the end
    g.fillStyle = `rgba(90, 8, 12, ${alpha})`;
    g.beginPath();
    g.arc(x, top + len, w * 0.55, 0, Math.PI * 2);
    g.fill();
    // pooled splash at top
    g.beginPath();
    g.ellipse(x, top, w * 2.2, w * 0.8, 0, 0, Math.PI * 2);
    g.fill();
  }

  return c;
}

// ---------------------------------------------------------------- ceiling

export function ceilingTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  const rnd = mulberry32(88);
  g.fillStyle = 'rgb(42, 37, 33)';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(10, 8, 6, ${0.1 + rnd() * 0.25})`);
    grad.addColorStop(1, 'rgba(10, 8, 6, 0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // cracks
  g.strokeStyle = 'rgba(12, 10, 8, 0.5)';
  for (let i = 0; i < 6; i++) {
    g.lineWidth = 0.5 + rnd();
    g.beginPath();
    let x = rnd() * 256, y = rnd() * 256;
    g.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rnd() - 0.5) * 50; y += (rnd() - 0.5) * 50;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return c;
}

// -------------------------------------------------------------- portraits

// A seeded, procedurally "painted" Victorian portrait that is subtly (or very)
// wrong. Higher `dread` = more disturbing.
export function portraitCanvas(seed, dread = 0.5) {
  const W = 256, H = 320;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);

  // murky background
  const bg = g.createLinearGradient(0, 0, 0, H);
  const bgTint = 20 + rnd() * 26;
  bg.addColorStop(0, `rgb(${bgTint + 14}, ${bgTint + 6}, ${bgTint})`);
  bg.addColorStop(1, `rgb(${bgTint * 0.4}, ${bgTint * 0.3}, ${bgTint * 0.3})`);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const cx = W / 2 + (rnd() - 0.5) * 20;
  const cy = H * 0.4 + (rnd() - 0.5) * 16;

  // shoulders / torso
  g.fillStyle = `rgb(${14 + rnd() * 12}, ${10 + rnd() * 8}, ${12 + rnd() * 8})`;
  g.beginPath();
  g.moveTo(cx - 85, H);
  g.quadraticCurveTo(cx - 80, cy + 55, cx - 38, cy + 42);
  g.lineTo(cx + 38, cy + 42);
  g.quadraticCurveTo(cx + 80, cy + 55, cx + 85, H);
  g.closePath();
  g.fill();

  // pale collar
  g.fillStyle = 'rgba(190, 178, 152, 0.8)';
  g.beginPath();
  g.moveTo(cx - 16, cy + 40);
  g.lineTo(cx, cy + 62);
  g.lineTo(cx + 16, cy + 40);
  g.closePath();
  g.fill();

  // head — skewed oval, more distorted with dread
  const skew = (rnd() - 0.5) * dread * 0.7;
  const headW = 40 + rnd() * 8, headH = 54 + rnd() * 8 + dread * 22;
  g.save();
  g.translate(cx, cy);
  g.rotate(skew * 0.3);
  const skin = 165 - dread * 55;
  g.fillStyle = `rgb(${skin + 24}, ${skin}, ${skin - 22})`;
  g.beginPath();
  g.ellipse(0, 0, headW, headH, skew, 0, Math.PI * 2);
  g.fill();

  // hollow of the cheeks
  g.fillStyle = `rgba(60, 40, 40, ${0.25 + dread * 0.3})`;
  g.beginPath();
  g.ellipse(-headW * 0.5, headH * 0.25, headW * 0.3, headH * 0.28, 0.3, 0, Math.PI * 2);
  g.ellipse(headW * 0.5, headH * 0.25, headW * 0.3, headH * 0.28, -0.3, 0, Math.PI * 2);
  g.fill();

  // hair
  g.fillStyle = `rgb(${16 + rnd() * 14}, ${12 + rnd() * 8}, ${10 + rnd() * 6})`;
  g.beginPath();
  g.ellipse(0, -headH * 0.55, headW * 1.08, headH * 0.6, 0, Math.PI, Math.PI * 2);
  g.fill();
  if (rnd() > 0.4) { // long hanging strands
    for (let i = 0; i < 7; i++) {
      const sx = -headW + rnd() * headW * 2;
      g.strokeStyle = 'rgba(14, 10, 8, 0.85)';
      g.lineWidth = 2 + rnd() * 4;
      g.beginPath();
      g.moveTo(sx, -headH * 0.4);
      g.quadraticCurveTo(sx + (rnd() - 0.5) * 20, headH * 0.6, sx + (rnd() - 0.5) * 34, headH * (1.1 + rnd()));
      g.stroke();
    }
  }

  // eyes — the wrongness lives here
  const eyeY = -headH * 0.12;
  const eyeDX = headW * 0.42;
  const hollow = rnd() < dread; // hollow black sockets vs staring eyes
  for (const side of [-1, 1]) {
    const ex = side * eyeDX + (rnd() - 0.5) * dread * 14;
    const ey = eyeY + (rnd() - 0.5) * dread * 18;
    if (hollow) {
      g.fillStyle = 'rgb(6, 4, 5)';
      g.beginPath();
      g.ellipse(ex, ey, 8 + dread * 6, 10 + dread * 9, 0, 0, Math.PI * 2);
      g.fill();
      // weeping dark streak
      g.fillStyle = 'rgba(20, 8, 10, 0.7)';
      g.fillRect(ex - 2, ey, 4, headH * (0.5 + rnd() * 0.7));
    } else {
      g.fillStyle = 'rgb(214, 208, 196)';
      g.beginPath();
      g.ellipse(ex, ey, 9, 6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgb(10, 8, 8)';
      g.beginPath();
      // pupils look sideways — following
      g.arc(ex + (rnd() > 0.5 ? 4 : -4), ey, 3.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  // nose shadow
  g.strokeStyle = 'rgba(70, 50, 44, 0.6)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, eyeY + 6);
  g.lineTo(-3, headH * 0.28);
  g.stroke();

  // mouth — smeared sideways with dread
  const mouthY = headH * 0.52;
  g.strokeStyle = `rgba(${70 + dread * 60}, ${20}, ${22}, 0.9)`;
  g.lineWidth = 3 + dread * 3;
  g.beginPath();
  if (dread > 0.65 && rnd() > 0.4) {
    // screaming hole
    g.fillStyle = 'rgb(8, 4, 5)';
    g.ellipse(0, mouthY, 9 + dread * 7, 13 + dread * 12, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    g.moveTo(-14, mouthY);
    g.quadraticCurveTo(0, mouthY + (rnd() - 0.7) * 14, 14 + dread * 26, mouthY + dread * 10);
    g.stroke();
  }
  g.restore();

  // dragged paint smears
  const smears = Math.floor(2 + dread * 8);
  for (let i = 0; i < smears; i++) {
    const sx = rnd() * W, sy = rnd() * H * 0.8;
    const len = 22 + rnd() * 90 * dread;
    g.strokeStyle = `rgba(${20 + rnd() * 60}, ${10 + rnd() * 18}, ${12 + rnd() * 18}, ${0.25 + rnd() * 0.4})`;
    g.lineWidth = 4 + rnd() * 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + (rnd() - 0.5) * 30, sy + len * 0.6, sx + (rnd() - 0.5) * 40, sy + len);
    g.stroke();
  }

  // craquelure
  g.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  g.lineWidth = 0.6;
  for (let i = 0; i < 26; i++) {
    let x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rnd() - 0.5) * 36; y += (rnd() - 0.5) * 36;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // varnish vignette
  const vin = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
  vin.addColorStop(0, 'rgba(30, 20, 8, 0)');
  vin.addColorStop(1, 'rgba(12, 8, 3, 0.55)');
  g.fillStyle = vin;
  g.fillRect(0, 0, W, H);

  return c;
}

// The unfinished masterpiece in the atelier. Redrawn as ingredients are added.
export function masterpieceCanvas(stage) {
  const W = 256, H = 320;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rnd = mulberry32(500 + stage);

  // raw canvas weave
  g.fillStyle = 'rgb(168, 152, 122)';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120, 106, 82, 0.5)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  // charcoal sketch of a figure — always present
  g.strokeStyle = 'rgba(40, 34, 30, 0.8)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(W / 2, H * 0.36, 42, 58, 0, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(W / 2 - 70, H);
  g.quadraticCurveTo(W / 2 - 66, H * 0.62, W / 2 - 34, H * 0.55);
  g.moveTo(W / 2 + 70, H);
  g.quadraticCurveTo(W / 2 + 66, H * 0.62, W / 2 + 34, H * 0.55);
  g.stroke();

  if (stage >= 1) {
    // blood — the flesh takes color
    g.fillStyle = 'rgba(140, 96, 78, 0.75)';
    g.beginPath();
    g.ellipse(W / 2, H * 0.36, 40, 56, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(96, 16, 18, 0.5)';
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(W / 2 + (rnd() - 0.5) * 90, H * 0.4 + (rnd() - 0.5) * 130, 4 + rnd() * 12, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (stage >= 2) {
    // hair
    g.fillStyle = 'rgb(22, 16, 12)';
    g.beginPath();
    g.ellipse(W / 2, H * 0.36 - 30, 46, 36, 0, Math.PI, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 9; i++) {
      const sx = W / 2 - 44 + rnd() * 88;
      g.strokeStyle = 'rgba(18, 12, 10, 0.9)';
      g.lineWidth = 2 + rnd() * 3;
      g.beginPath();
      g.moveTo(sx, H * 0.28);
      g.quadraticCurveTo(sx + (rnd() - 0.5) * 24, H * 0.6, sx + (rnd() - 0.5) * 40, H * (0.7 + rnd() * 0.3));
      g.stroke();
    }
  }
  if (stage >= 3) {
    // bone — carved features. The face becomes someone's.
    g.fillStyle = 'rgb(8, 5, 6)';
    g.beginPath(); g.ellipse(W / 2 - 17, H * 0.33, 7, 10, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(W / 2 + 17, H * 0.33, 7, 10, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(W / 2, H * 0.47, 9, 14, 0, 0, Math.PI * 2); g.fill();
    // blood tears
    g.fillStyle = 'rgba(110, 12, 16, 0.9)';
    g.fillRect(W / 2 - 19, H * 0.36, 4, 70);
    g.fillRect(W / 2 + 15, H * 0.36, 4, 84);
  }
  return c;
}

// ---------------------------------------------------------------- materials

export function buildMaterials() {
  const floorTex = toTexture(woodFloorTexture(), { repeat: [1, 1] });
  const wallTexRed = toTexture(wallpaperTexture('red'), { repeat: [1.5, 1] });
  const wallTexGreen = toTexture(wallpaperTexture('green'), { repeat: [1.5, 1] });
  const brickTex = toTexture(brickDripTexture());
  const ceilTex = toTexture(ceilingTexture(), { repeat: [2, 2] });

  return {
    floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.05 }),
    wallRed: new THREE.MeshStandardMaterial({ map: wallTexRed, roughness: 0.95 }),
    wallGreen: new THREE.MeshStandardMaterial({ map: wallTexGreen, roughness: 0.95 }),
    brick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.98 }),
    ceiling: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1.0 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.6 }),
    mahogany: new THREE.MeshStandardMaterial({ color: 0x3a2014, roughness: 0.5, metalness: 0.08 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x241209, roughness: 0.62 }),
    gold: new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.42, metalness: 0.85 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xcfc4a8, roughness: 0.55 }),
    wax: new THREE.MeshStandardMaterial({ color: 0xd8cfb0, roughness: 0.4 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8d857a, roughness: 1.0, side: THREE.DoubleSide }),
    blackVoid: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
}
