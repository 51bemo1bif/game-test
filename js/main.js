// main.js — bootstraps Canvas of Madness: renderer, game state, main loop.

import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { AudioEngine } from './audio.js';
import { InteractionSystem } from './interact.js';
import { ShiftSystem } from './shifts.js';
import { PostFX } from './shaders.js';
import { UI } from './ui.js';

const canvas = document.getElementById('game');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030203);
scene.fog = new THREE.FogExp2(0x040305, 0.042);
scene.add(new THREE.AmbientLight(0x3a2e42, 2.0));

const camera = new THREE.PerspectiveCamera(
  70, window.innerWidth / window.innerHeight, 0.05, 120
);

// ------------------------------------------------------------- game state

const state = {
  phase: 'title', // title | playing | paused | ending | end
  collected: new Set(),
  sanity: 0,       // spikes to 1 when the house shifts; drives post-fx warp
  endingT: 0,
  beginEnding,
};

const audio = new AudioEngine();
const world = new World(scene);
const player = new Player(camera, world, audio);
const interact = new InteractionSystem(camera, world, audio, state);
const shifts = new ShiftSystem(world, audio, player, state);
const postfx = new PostFX(renderer);

shifts.onShift = () => { state.sanity = 1; };

// debug/testing hook
window.__game = { state, world, player, shifts, audio, interact };

// ---------------------------------------------------------- input / flow

const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');

function lockPointer() {
  canvas.requestPointerLock();
}

startBtn.addEventListener('click', () => {
  audio.init();
  audio.resume();
  UI.hide('title-screen');
  UI.show('hud');
  UI.objective('Collect the Masterpiece Ingredients: 0 / 3');
  UI.setFade(0, 3.5);
  state.phase = 'playing';
  player.enabled = true;
  lockPointer();
  setTimeout(() => {
    UI.subtitle('Finish the painting. It asks for so little: blood, hair, and bone.');
  }, 2500);
});

resumeBtn.addEventListener('click', () => {
  audio.resume();
  lockPointer();
});

restartBtn.addEventListener('click', () => window.location.reload());

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    if (state.phase === 'paused') state.phase = 'playing';
    player.enabled = state.phase === 'playing';
    UI.hide('pause-screen');
  } else if (state.phase === 'playing') {
    state.phase = 'paused';
    player.enabled = false;
    UI.show('pause-screen');
  }
});

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (document.pointerLockElement === canvas && state.phase === 'playing') {
    interact.click();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

// --------------------------------------------------------------- ending

const endCamPos = new THREE.Vector3(0, 1.5, 0.9);
const endLookAt = new THREE.Vector3(0, 1.42, -1.36);
let endScreenShown = false;

function beginEnding() {
  state.phase = 'ending';
  state.endingT = 0;
  player.enabled = false;
  UI.hidePrompt();
  UI.objective('');
  UI.subtitle('Blood for the flesh. Hair for the crown. Bone for the eyes.', 6000);
  audio.endCrescendo();
  world.setMasterpieceStage(3);
}

function updateEnding(dt) {
  state.endingT += dt;
  const t = state.endingT;

  // drift toward the canvas
  camera.position.lerp(endCamPos, 1 - Math.exp(-dt * 1.2));
  const shake = Math.min(1, t / 6) * 0.012;
  const look = endLookAt.clone();
  look.x += (Math.random() - 0.5) * shake;
  look.y += (Math.random() - 0.5) * shake;
  camera.lookAt(look);

  // the finished masterpiece begins to run
  const melt = world.masterpieceMat.uniforms.uMelt;
  melt.value = Math.min(1, Math.max(0, (t - 2.5) / 4.5));
  state.sanity = Math.min(1, t / 5);

  if (t > 6.4 && t - dt <= 6.4) UI.setFade(1, 2.8);
  if (t > 9.5 && !endScreenShown) {
    endScreenShown = true;
    state.phase = 'end';
    document.exitPointerLock();
    UI.hide('hud');
    UI.show('end-screen');
  }
}

// ------------------------------------------------------------ main loop

const clock = new THREE.Clock();
const fwd = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

function animate() {
  requestAnimationFrame(animate);
  window.__frames = (window.__frames || 0) + 1;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (state.phase === 'playing') {
    player.update(dt);
    shifts.update(dt);
    interact.update();
  } else if (state.phase === 'ending') {
    updateEnding(dt);
  } else {
    player.update(0);
  }

  world.update(t, dt, camera.position);

  // sanity decays; shifts spike it
  if (state.phase !== 'ending') {
    state.sanity = Math.max(0, state.sanity - dt * 0.25);
  }
  postfx.material.uniforms.uSanity.value = state.sanity;

  // spatial audio listener follows the camera
  if (audio.started) {
    camera.getWorldDirection(fwd);
    audio.setListener(camera.position, fwd, up);
  }

  postfx.render(scene, camera, t);
}

animate();
