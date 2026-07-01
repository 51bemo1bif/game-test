// interact.js — centre-screen raycast: doors, ingredient pickups, painting
// inspection, and the easel that ends the game.

import * as THREE from 'three';
import { UI } from './ui.js';

const REACH = 2.7;

export class InteractionSystem {
  constructor(camera, world, audio, state) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.state = state; // shared game state from main.js
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = REACH;
    this.current = null;
  }

  _findInteract(obj) {
    let o = obj;
    while (o) {
      if (o.userData && o.userData.interact && !o.userData.interact.disabled) {
        return o.userData.interact;
      }
      o = o.parent;
    }
    return null;
  }

  update() {
    if (this.state.phase !== 'playing') {
      UI.hidePrompt();
      this.current = null;
      return;
    }
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    const hits = this.raycaster.intersectObjects(this.world.interactables, true);
    let found = null;
    for (const h of hits) {
      found = this._findInteract(h.object);
      if (found) break;
    }
    this.current = found;
    if (!found) { UI.hidePrompt(); return; }

    switch (found.type) {
      case 'door': {
        const d = found.door;
        if (d.locked) UI.showPrompt('Locked. The house decides when.');
        else UI.showPrompt(d.open ? 'Close the door' : 'Open the door');
        break;
      }
      case 'item':
        UI.showPrompt(`Take the ${found.label}`);
        break;
      case 'painting':
        UI.showPrompt('Inspect the painting');
        break;
      case 'easel':
        UI.showPrompt(this.state.collected.size >= 3
          ? 'Complete the masterpiece'
          : 'The canvas waits. It is not yet time.');
        break;
    }
  }

  click() {
    if (this.state.phase !== 'playing' || !this.current) return;
    const it = this.current;

    switch (it.type) {
      case 'door': {
        const d = it.door;
        if (d.locked) {
          this.audio.creak(d.pos, 0.6);
          UI.subtitle('It will not move.');
          return;
        }
        d.open = !d.open;
        d.targetAngle = d.open ? 1.9 : 0;
        this.audio.doorCreak(d.pos);
        break;
      }

      case 'item': {
        const item = this.world.items.find((i) => i.id === it.id);
        if (!item || item.collected) return;
        item.collected = true;
        item.group.visible = false;
        it.disabled = true;
        this.state.collected.add(it.id);
        UI.markCollected(it.id);
        this.audio.pickup();
        this.world.setMasterpieceStage(this.state.collected.size);

        const lines = {
          blood: 'Blood — still warm. Whose? The house declines to say.',
          hair: 'A lock of hair, tied with ribbon. It smells of turpentine.',
          chisel: 'A chisel carved from bone. It fits your hand exactly.',
        };
        UI.subtitle(lines[it.id] || 'Taken.');

        const n = this.state.collected.size;
        if (n >= 3) {
          UI.objective('Return to the atelier. Finish it.');
          this.audio.heartbeat(3);
        } else {
          UI.objective(`Masterpiece ingredients: ${n} / 3`);
        }
        break;
      }

      case 'painting':
        this.audio.whisper();
        UI.subtitle(it.text || 'Paint, older than it should be.');
        break;

      case 'easel':
        if (this.state.collected.size >= 3) {
          this.state.beginEnding();
        } else {
          this.audio.creak(null, 0.5);
          UI.subtitle('The sketch stares back, unfinished. It needs blood, hair, and bone.');
        }
        break;
    }
  }
}
