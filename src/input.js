// 키보드·마우스·터치·게임패드 입력
import { $, h, isTouch, clamp, dist2 } from './util.js';
import { SKILLS } from './data.js';

export class Input {
  constructor(renderer, settings, onUI) {
    this.r = renderer; this.settings = settings; this.onUI = onUI;
    this.keys = new Set(); this.mouse = { x: innerWidth / 2, y: innerHeight / 2, l: false, r: false, moved: false };
    this.acts = []; this.touch = isTouch(); this.enabled = false;
    this.stick = { x: 0, y: 0, id: null }; this.rstick = { x: 0, y: 0, id: null, active: false };
    this.atkHeld = false; this.lastMove = { x: 1, y: 0 }; this.dragAim = null; this.usingPad = false;
    const block = (e) => { if (e.target.closest && e.target.closest('#menu, #dialog, input, textarea, select')) return false; return true; };
    addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      const k = e.code;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k); this.usingPad = false;
      if (k === 'Escape' || k === 'KeyP') return this.onUI('pause');
      if (k === 'KeyC' || k === 'Enter') this.onUI('use');
      if (k === 'Tab' || k === 'KeyI') return this.onUI('inv');
      if (k === 'KeyM') return this.onUI('map');
      if (!this.enabled) return;
      const map = { KeyQ: 's0', KeyE: 's1', KeyR: 's2', KeyF: 's3', Space: 'dash', ShiftLeft: 'dash', KeyG: 'ult', Digit1: 'i0', Digit2: 'i1' };
      if (map[k]) this.acts.push(map[k]);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.l = false; this.atkHeld = false; });
    const scr = $('#screen');
    scr.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.moved = true; this.usingPad = false; });
    scr.addEventListener('mousedown', (e) => { if (this.touch && e.sourceCapabilities?.firesTouchEvents) return; if (e.button === 0) this.mouse.l = true; if (e.button === 2 && this.enabled) this.acts.push('ult'); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    this.buildTouch();
  }

  // ---------- 모바일 버튼 ----------
  buildTouch() {
    const box = $('#tBtns'); box.innerHTML = '';
    const S = this.settings;
    const sc = S.btnSize || 1;
    document.documentElement.style.setProperty('--tS', sc);
    document.documentElement.style.setProperty('--tOp', S.btnOpacity ?? 0.85);
    box.style.width = box.style.height = 260 * sc + 'px';
    const mk = (cls, label, x, y) => { const b = h('div', { class: 'tb ' + cls, style: `right:${x * sc}px;bottom:${y * sc}px` }, h('span', null, label), h('div', { class: 'cd' })); box.append(b); return b; };
    this.tb = {
      atk: mk('atk', '⚔', 0, 0),
      s0: mk('sk', '', 96, 6), s1: mk('sk', '', 92, 74), s2: mk('sk', '', 40, 112), s3: mk('sk', '', -14, 122),
      dash: mk('dash', '', 158, 2), ult: mk('ult', '', 154, 74), i0: mk('item', '', 176, 140), i1: mk('item', '', 128, 160),
      use: mk('use', '', 88, 176),
    };
    this.tb.dash.querySelector('span').textContent = '»';
    this.tb.ult.querySelector('span').textContent = '★';
    this.tb.use.classList.add('hidden');
    const twin = S.aim === 'twin';
    $('#stickR').classList.toggle('hidden', !twin);
    this.tb.atk.classList.toggle('hidden', twin);
    if (twin) { box.style.right = 170 * sc + 'px'; } else box.style.right = '';
    // 이벤트
    const bindBtn = (el, down, up, drag) => {
      el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0]; el.classList.add('pressed'); el._id = t.identifier; el._sx = t.clientX; el._sy = t.clientY; down && down(t); }, { passive: false });
      el.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === el._id && drag) drag(t.clientX - el._sx, t.clientY - el._sy); }, { passive: false });
      const end = (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === el._id) { el.classList.remove('pressed'); el._id = null; up && up(t.clientX - el._sx, t.clientY - el._sy); } };
      el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end, { passive: false });
    };
    bindBtn(this.tb.atk, () => { this.atkHeld = true; }, () => { this.atkHeld = false; this.acts.push('up'); });
    for (const k of ['s0', 's1', 's2', 's3', 'ult']) {
      bindBtn(this.tb[k], () => { this.dragAim = { k, dx: 0, dy: 0, on: false }; },
        (dx, dy) => { const d = this.dragAim; if (d && d.on) this.aimDir = { x: dx, y: dy }; else this.aimDir = null; this.acts.push(k); this.dragAim = null; },
        (dx, dy) => { if (!this.dragAim) return; this.dragAim.dx = dx; this.dragAim.dy = dy; this.dragAim.on = Math.hypot(dx, dy) > 14; });
    }
    bindBtn(this.tb.dash, () => this.acts.push('dash'));
    bindBtn(this.tb.i0, () => this.acts.push('i0'));
    bindBtn(this.tb.i1, () => this.acts.push('i1'));
    bindBtn(this.tb.use, () => this.onUI('use'));
    // 스틱
    const stickL = $('#stickL'), stickR = $('#stickR');
    const touchArea = $('#touch');
    const knob = (el, x, y) => { el.querySelector('.knob').style.transform = `translate(${x * 40}px,${y * 40}px)`; };
    touchArea.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.45 && this.stick.id == null) { this.stick.id = t.identifier; this.stick.cx = t.clientX; this.stick.cy = t.clientY; stickL.style.left = t.clientX - 65 + 'px'; stickL.style.top = t.clientY - 65 + 'px'; stickL.style.bottom = 'auto'; }
        else if (twinOn() && t.clientX >= innerWidth * 0.45 && this.rstick.id == null) { this.rstick.id = t.identifier; this.rstick.cx = t.clientX; this.rstick.cy = t.clientY; stickR.style.left = t.clientX - 65 + 'px'; stickR.style.top = t.clientY - 65 + 'px'; stickR.style.right = 'auto'; stickR.style.bottom = 'auto'; }
      }
      e.preventDefault();
    }, { passive: false });
    const twinOn = () => this.settings.aim === 'twin';
    touchArea.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { let dx = (t.clientX - this.stick.cx) / 50, dy = (t.clientY - this.stick.cy) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } this.stick.x = dx; this.stick.y = dy; knob(stickL, dx, dy); }
        if (t.identifier === this.rstick.id) { let dx = (t.clientX - this.rstick.cx) / 50, dy = (t.clientY - this.rstick.cy) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } this.rstick.x = dx; this.rstick.y = dy; this.rstick.active = m > 0.25; knob(stickR, dx, dy); }
      }
      e.preventDefault();
    }, { passive: false });
    const endT = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; knob(stickL, 0, 0); stickL.style.left = ''; stickL.style.top = ''; stickL.style.bottom = ''; }
        if (t.identifier === this.rstick.id) { this.rstick.id = null; this.rstick.x = this.rstick.y = 0; if (this.rstick.active) this.acts.push('up'); this.rstick.active = false; knob(stickR, 0, 0); stickR.style.left = ''; stickR.style.top = ''; stickR.style.right = ''; stickR.style.bottom = ''; }
      }
    };
    touchArea.addEventListener('touchend', endT); touchArea.addEventListener('touchcancel', endT);
  }

  // 화면 좌표 → 월드 좌표
  toWorld(cx, cy) { const r = this.r; return { x: r.ox + (cx / innerWidth) * r.vw, y: r.oy + (cy / innerHeight) * r.vh + 6 }; }

  // ---------- 매 프레임 ----------
  frame(me, enemies) {
    const inp = { mx: 0, my: 0, ax: 0, ay: 0, atk: false, acts: [] };
    if (!me) { this.acts.length = 0; return inp; }
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (this.stick.id != null) { mx = this.stick.x; my = this.stick.y; }
    // 게임패드
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && [...pads].find((p) => p && p.connected);
    let padAim = null;
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.2 ? 0 : v);
      const lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
      if (lx || ly) { mx = lx; my = ly; this.usingPad = true; }
      if (rx || ry) { padAim = { x: rx, y: ry }; this.usingPad = true; }
      const b = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      this.padPrev = this.padPrev || [];
      const edge = (i) => b(i) && !this.padPrev[i];
      if (edge(0)) this.acts.push('dash'); if (edge(2)) this.acts.push('s0'); if (edge(3)) this.acts.push('s1'); if (edge(1)) this.acts.push('s2'); if (edge(4)) this.acts.push('s3');
      if (edge(5)) this.acts.push('ult'); if (edge(14)) this.acts.push('i0'); if (edge(15)) this.acts.push('i1');
      if (edge(9)) this.onUI('pause'); if (edge(8)) this.onUI('inv'); if (edge(12)) this.onUI('use');
      const rt = gp.buttons[7] && (gp.buttons[7].pressed || gp.buttons[7].value > 0.3);
      if (rt) { this.padAtk = true; this.usingPad = true; } else if (this.padAtk) { this.padAtk = false; this.acts.push('up'); }
      this.padPrev = gp.buttons.map((x) => x.pressed);
    }
    const m = Math.hypot(mx, my);
    if (m > 0.2) this.lastMove = { x: mx / m, y: my / m };
    inp.mx = mx; inp.my = my;

    // 조준
    const auto = () => {
      let best = null, bd = 170 * 170;
      for (const e of enemies) { if (e.hidden || (e.type === 'mimic' && e.st === 'idle')) continue; const d = dist2(e.x, e.y, me.x, me.y); if (d < bd) { bd = d; best = e; } }
      if (best) return { x: best.x, y: best.y - 2 };
      return { x: me.x + this.lastMove.x * 60, y: me.y + this.lastMove.y * 60 };
    };
    let aim;
    if (padAim) aim = { x: me.x + padAim.x * 80, y: me.y + padAim.y * 80 };
    else if (this.usingPad) aim = auto();
    else if (this.touch && this.stick.id != null || (this.touch && !this.mouse.moved)) {
      if (this.settings.aim === 'twin' && this.rstick.active) aim = { x: me.x + this.rstick.x * 80, y: me.y + this.rstick.y * 80 };
      else aim = auto();
    } else aim = this.toWorld(this.mouse.x, this.mouse.y);
    // 드래그 조준 (모바일 스킬)
    if (this.dragAim && this.dragAim.on) { const d = this.dragAim; const L = Math.min(1, Math.hypot(d.dx, d.dy) / 60); const a = Math.atan2(d.dy, d.dx); aim = { x: me.x + Math.cos(a) * (30 + L * 100), y: me.y + Math.sin(a) * (30 + L * 100) }; this.guide = aim; } else this.guide = null;
    if (this.aimDir) { const a = Math.atan2(this.aimDir.y, this.aimDir.x), L = Math.min(1, Math.hypot(this.aimDir.x, this.aimDir.y) / 60); aim = { x: me.x + Math.cos(a) * (30 + L * 100), y: me.y + Math.sin(a) * (30 + L * 100) }; this.aimDir = null; }
    inp.ax = aim.x; inp.ay = aim.y;
    inp.atk = this.enabled && (this.mouse.l || this.atkHeld || this.padAtk || (this.settings.aim === 'twin' && this.rstick.active));
    if (this.enabled) { inp.acts = this.acts.slice(); }
    if (!inp.atk && this.wasAtk && !inp.acts.includes('up')) inp.acts.push('up');
    this.wasAtk = inp.atk;
    this.acts.length = 0;
    return inp;
  }

  // 모바일 버튼 표시 갱신
  updateTouch(me, canUse) {
    if (!this.tb || !me) return;
    for (let i = 0; i < 4; i++) {
      const b = this.tb['s' + i], s = me.skills[i];
      const span = b.querySelector('span');
      if (!s) { span.textContent = ''; b.classList.add('off'); b.style.color = ''; continue; }
      const S = SKILLS[s.id];
      if (span.textContent !== S.sym) span.textContent = S.sym;
      b.style.color = S.color; b.style.borderColor = S.color;
      b.classList.toggle('off', s.cd > 0 || me.mp < S.mana * 0.75);
      b.querySelector('.cd').style.setProperty('--p', s.cd > 0 ? (s.cd / s.cdMax) * 100 + '%' : '0%');
    }
    this.tb.ult.classList.toggle('off', me.ult < 100);
    this.tb.ult.querySelector('.cd').style.setProperty('--p', (100 - me.ult) + '%');
    this.tb.dash.classList.toggle('off', me.dashCharges <= 0);
    for (let i = 0; i < 2; i++) { const it = me.items[i], b = this.tb['i' + i]; b.querySelector('span').textContent = it ? it.n : ''; b.classList.toggle('off', !it); }
    this.tb.use.classList.toggle('hidden', !canUse);
    if (canUse) this.tb.use.querySelector('span').textContent = canUse;
  }
}
