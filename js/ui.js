// ui.js — thin DOM helpers for the HUD.

export const UI = {
  el(id) { return document.getElementById(id); },

  showPrompt(text) {
    const p = this.el('prompt');
    p.textContent = text;
    p.classList.add('visible');
  },

  hidePrompt() {
    this.el('prompt').classList.remove('visible');
  },

  _subTimer: null,
  subtitle(text, holdMs = 4200) {
    const s = this.el('subtitle');
    s.textContent = text;
    s.classList.add('visible');
    clearTimeout(this._subTimer);
    this._subTimer = setTimeout(() => s.classList.remove('visible'), holdMs);
  },

  objective(text) {
    this.el('objective').textContent = text;
  },

  markCollected(id) {
    const slot = this.el(`slot-${id}`);
    if (slot) slot.classList.add('owned');
  },

  setFade(opacity, seconds = 2.5) {
    const f = this.el('fade');
    f.style.transition = `opacity ${seconds}s ease`;
    f.style.opacity = String(opacity);
  },

  show(id) { this.el(id).classList.remove('hidden'); },
  hide(id) { this.el(id).classList.add('hidden'); },
};
