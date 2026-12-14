// 렌더러: 장면 → 조명 → 발광 효과 → 후처리
import { SPR, canvas, lightSprite, propSprite } from './sprites.js';
import { TS, renderLevel } from './dungeon.js';
import { Post } from './post.js';
import { JOBS, ENEMIES, BOSSES, SKILLS, NPCS, PARTS, RARITY, RELICS } from './data.js';
import { TAU, clamp, lerp, rand, shade, hexToRgb } from './util.js';
import { audio } from './audio.js';

const QUAL = { high: { parts: 1500, glow: 1, ca: 1, lightScale: 0.5 }, mid: { parts: 800, glow: 0.8, ca: 1, lightScale: 0.5 }, low: { parts: 300, glow: 0, ca: 0, lightScale: 0.34 } };

// 흰색 / 색조 스프라이트 캐시
const tintCache = new WeakMap();
function tinted(spr, col) {
  let m = tintCache.get(spr); if (!m) { m = {}; tintCache.set(spr, m); }
  if (m[col]) return m[col];
  const [c, x] = canvas(spr.width, spr.height);
  x.drawImage(spr, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  return (m[col] = c);
}

export class Renderer {
  constructor(screen, settings) {
    this.screen = screen; this.settings = settings;
    this.post = new Post(screen);
    [this.scene, this.sx] = canvas(480, 270);
    [this.light, this.lx] = canvas(240, 135);
    [this.glow, this.gx] = canvas(240, 135);
    this.cam = { x: 0, y: 0, tx: 0, ty: 0 };
    this.parts = []; this.fx = []; this.nums = []; this.ghosts = [];
    this.shake = 0; this.flash = 0; this.hurt = 0; this.ca = 0; this.gray = 0; this.dark = 0; this.darkTarget = 0;
    this.timeReq = { stop: 0, slow: 0, slowS: 1 };
    this.swing = {}; this.time = 0; this.lvl = null; this.localId = null;
    this.bossSym = null; this.qual = 'high'; this.setQuality(settings.quality);
    this.resize();
  }
  setQuality(q) { this.qualSetting = q; this.qual = q === 'auto' ? (this.autoQ || 'high') : q; this.Q = QUAL[this.qual]; this.resize(); }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1) * (this.qual === 'low' ? 0.75 : 1);
    const W = Math.floor(innerWidth * dpr), H = Math.floor(innerHeight * dpr);
    this.screen.width = W; this.screen.height = H;
    const scale = Math.max(1, Math.round(H / 260));
    this.vw = Math.ceil(W / scale); this.vh = Math.ceil(H / scale);
    this.scene.width = this.vw; this.scene.height = this.vh; this.sx.imageSmoothingEnabled = false;
    const ls = this.Q.lightScale;
    this.light.width = Math.ceil(this.vw * ls); this.light.height = Math.ceil(this.vh * ls);
    this.glow.width = Math.ceil(this.vw / 2); this.glow.height = Math.ceil(this.vh / 2);
    this.lx.imageSmoothingEnabled = true; this.gx.imageSmoothingEnabled = true;
  }
  setLevel(lvl) {
    if (!lvl.canvas) renderLevel(lvl);
    this.lvl = lvl; this.parts.length = 0; this.fx.length = 0; this.nums.length = 0; this.ghosts.length = 0;
    this.darkTarget = 0; this.dark = 0; this.bossSym = null;
    this.torches = lvl.props.filter((p) => p.kind === 'torch');
    this.ambient = PARTS[lvl.part - 1].pal.ambient;
    this.snap = true;
  }
  takeTime() { const r = { ...this.timeReq }; this.timeReq.stop = 0; this.timeReq.slow = 0; return r; }

  // ---------------- 파티클 ----------------
  p(x, y, vx, vy, life, col, size = 1, o) {
    if (this.parts.length >= this.Q.parts) this.parts.shift();
    this.parts.push({ x, y, vx, vy, life, max: life, col, size, g: 0, drag: 0.9, glow: true, z: 0, ...o });
  }
  burst(x, y, col, n, spd, life = 0.5, size = 1, o) {
    for (let i = 0; i < n; i++) { const a = rand() * TAU, s = spd * (0.3 + rand() * 0.7); this.p(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + rand() * 0.6), col, size, o); }
  }
  num(x, y, text, col, big, small) {
    this.nums.push({ x: x + (rand() - 0.5) * 6, y, vy: -60 - (big ? 20 : 0), t: 0, text: String(text), col, big, small });
    if (this.nums.length > 60) this.nums.shift();
  }
  addFx(o) { this.fx.push({ t: 0, ...o }); }
  kick(s) { if (this.settings.shake) this.shake = Math.min(24, this.shake + s); }
  flashA(a) { if (this.settings.flash) this.flash = Math.max(this.flash, a * 0.75); }
  stop(ms) { this.timeReq.stop = Math.max(this.timeReq.stop, ms); }

  // ---------------- 이벤트 → 연출 ----------------
  onEvent(e, view) {
    const me = this.localId;
    const mine = e.pid === me;
    const P = (id) => view.players.find((p) => p.id === id);
    switch (e.t) {
      case 'hit': {
        const big = e.crit || e.big;
        if (this.settings.dmgnum) this.num(e.x, e.y - 4, e.n, e.crit ? '#ffe066' : e.c || '#ffffff', e.crit, e.small);
        const c = e.c || '#ffd6a0';
        this.burst(e.x, e.y + 4, c, e.small ? 3 : big ? 14 : 6, big ? 140 : 90, 0.35, 1);
        this.burst(e.x, e.y + 4, '#ffffff', big ? 4 : 2, 60, 0.15, 1);
        if (!e.small) this.addFx({ k: 'ring', x: e.x, y: e.y + 4, r0: 2, r1: big ? 16 : 9, life: 0.14, c: '#ffffff', w: 2 });
        if (e.stop && !e.small) this.stop(e.crit ? 60 : 30);
        this.kick(e.crit ? 5 : e.boss ? 1.5 : 2);
        if (e.crit) this.ca = Math.max(this.ca, 0.01);
        audio.sfx(e.crit ? 'crit' : 'hit', e.x, e.y);
        break;
      }
      case 'kill': {
        const c = e.c || '#fff';
        this.burst(e.x, e.y, c, e.elite ? 40 : 20, e.elite ? 200 : 140, 0.7, 2, { g: 120 });
        this.burst(e.x, e.y, '#ffffff', 8, 90, 0.3, 1);
        this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 4, r1: e.elite ? 40 : 22, life: 0.25, c, w: 3 });
        this.addFx({ k: 'light', x: e.x, y: e.y, r: 60, c, life: 0.3 });
        this.stop(e.elite ? 120 : 80); this.kick(e.elite ? 10 : 6);
        if (e.elite) { this.flashA(0.3); this.timeReq.slow = 0.4; this.timeReq.slowS = 0.3; }
        if (e.exec) { this.timeReq.slow = 0.3; this.timeReq.slowS = 0.15; this.flashA(0.5); }
        audio.sfx('kill', e.x, e.y);
        break;
      }
      case 'slash': {
        this.addFx({ k: 'slash', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, c: e.c, life: e.big ? 0.18 : 0.13, flip: e.flip, big: e.big });
        this.swing[e.pid] = { t: 0, flip: e.flip };
        audio.sfx(e.big ? 'slashBig' : 'slash', e.x, e.y);
        break;
      }
      case 'swing': this.swing[e.pid] = { t: 0, flip: !this.swing[e.pid]?.flip }; if (P(e.pid)?.job === 'mage') audio.sfx('bolt', 0, 0); break;
      case 'xslash':
        this.addFx({ k: 'xslash', x: e.x, y: e.y, a: e.a, r: e.r, c: e.c, life: 0.22 });
        this.burst(e.x, e.y, e.c, 16, 160, 0.4); this.kick(4); this.ca = Math.max(this.ca, 0.008); audio.sfx('slashBig', e.x, e.y); break;
      case 'cone': this.addFx({ k: 'cone', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, c: e.c, life: 0.35 }); audio.sfx('curse', e.x, e.y); break;
      case 'spike':
        this.addFx({ k: 'spike', x: e.x, y: e.y, c: e.c, life: 0.45, big: e.big });
        this.burst(e.x, e.y, e.c, 10, 120, 0.4, 1, { g: 200 }); this.burst(e.x, e.y, '#8a6a4a', 6, 80, 0.5, 1, { g: 250, glow: false });
        this.kick(e.big ? 6 : 2.5); audio.sfx('spike', e.x, e.y); break;
      case 'boom': {
        const r = e.r || 30;
        this.addFx({ k: 'boom', x: e.x, y: e.y, r, c: e.c, life: e.small ? 0.3 : 0.45 });
        this.addFx({ k: 'light', x: e.x, y: e.y, r: r * 3, c: e.c, life: 0.4 });
        this.burst(e.x, e.y, e.c, e.small ? 14 : 30, r * 6, 0.6, 2, { g: 60 });
        this.burst(e.x, e.y, '#ffffff', e.small ? 4 : 10, r * 4, 0.25, 1);
        if (e.fact) this.addFx({ k: 'text', x: e.x, y: e.y - 10, text: e.fact + '!', c: e.c, life: 0.8, size: 12 + Math.min(10, e.fact * 2) });
        if (!e.small) { this.kick(5); this.stop(40); }
        this.ca = Math.max(this.ca, e.small ? 0.004 : 0.012);
        audio.sfx(e.small ? 'pop' : 'boom', e.x, e.y);
        break;
      }
      case 'spear': this.addFx({ k: 'spear', x: e.x, y: e.y, c: e.c, life: 0.3 }); this.burst(e.x, e.y, e.c, 6, 90, 0.3); this.addFx({ k: 'light', x: e.x, y: e.y, r: 40, c: e.c, life: 0.2 }); audio.sfx('spear', e.x, e.y); break;
      case 'sigmaMark': this.addFx({ k: 'sigma', x: e.x, y: e.y, r: e.r, life: 1.4 }); break;
      case 'exec':
        this.addFx({ k: 'line', x0: e.x0, y0: e.y0, x1: e.x, y1: e.y, c: e.c, life: 0.25, w: 3 });
        if (e.exec) { this.addFx({ k: 'bars', life: 0.6 }); this.addFx({ k: 'text', x: e.x, y: e.y - 14, text: '%', c: e.c, life: 0.7, size: 22 }); this.flashA(0.4); this.kick(10); this.timeReq.slow = 0.35; this.timeReq.slowS = 0.12; }
        audio.sfx('exec', e.x, e.y); break;
      case 'whiff': this.addFx({ k: 'slash', x: e.x, y: e.y, a: e.a, r: 30, arc: 1, c: '#e63946', life: 0.12 }); break;
      case 'rootdraw': this.addFx({ k: 'rootSym', x: e.x, y: e.y, r: e.r, life: 0.6 }); audio.sfx('root', e.x, e.y); break;
      case 'lim': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 4, r1: e.r, life: 0.4, c: '#ffffff', w: 3 }); audio.sfx('lim', 0, 0); break;
      case 'charge': this.addFx({ k: 'charge', pid: e.pid, c: e.c, life: e.dur }); audio.sfx('charge', 0, 0); break;
      case 'wave': this.addFx({ k: 'wave', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, c: e.c, life: 0.45 }); this.kick(8); this.flashA(0.15); this.ca = 0.015; audio.sfx('wave', e.x, e.y); break;
      case 'spin': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: e.r * 0.6, r1: e.r, life: 0.15, c: '#ff8fa3', w: 2 }); this.burst(e.x, e.y, '#ffd6de', 4, 150, 0.25); audio.sfx('slash', e.x, e.y); break;
      case 'equation': this.addFx({ k: 'equation', x: e.x, y: e.y, life: 1.9 }); audio.sfx('equation', 0, 0); break;
      case 'meteor': this.addFx({ k: 'meteor', x: e.x, y: e.y, life: 0.25 }); this.timeLater(0.22, () => this.onEvent({ t: 'boom', x: e.x, y: e.y, r: 28, c: '#ff9f1c' }, view)); break;
      case 'arrowDrop': this.addFx({ k: 'arrowDrop', x: e.x, y: e.y, life: 0.18 }); if (rand() < 0.3) this.burst(e.x, e.y, '#b9e769', 2, 60, 0.2); break;
      case 'divine': this.addFx({ k: 'divine', x: e.x, y: e.y, r: e.r, life: 1 }); this.addFx({ k: 'light', x: e.x, y: e.y, r: 200, c: '#ffd166', life: 1 }); audio.sfx('holy', 0, 0); break;
      case 'ult': this.flashA(0.6); this.kick(6); this.addFx({ k: 'ultText', job: e.job, life: 1.2 }); audio.sfx('ult', 0, 0); break;
      case 'dash': {
        const p = P(e.pid); if (!p) break;
        this.dashGhost(p, e.c); this.burst(p.x, p.y + 4, '#d8c8b0', 5, 50, 0.4, 1, { glow: false });
        audio.sfx('dash', p.x, p.y); break;
      }
      case 'phurt':
        if (mine) { this.hurt = Math.min(1, this.hurt + 0.7); this.kick(7); this.ca = Math.max(this.ca, 0.016); this.stop(50); audio.sfx('hurt', 0, 0); }
        if (e.n && this.settings.dmgnum) this.num(e.x, e.y - 12, e.n, '#ff4d6d', false);
        if (e.x != null) this.burst(e.x, e.y, '#ff4d6d', 8, 100, 0.4);
        break;
      case 'heal': if (this.settings.dmgnum) this.num(e.x, e.y - 14, '+' + e.n, '#80ed99', false, true); for (let i = 0; i < 6; i++) this.p(e.x + (rand() - 0.5) * 12, e.y, 0, -30 - rand() * 30, 0.8, '#80ed99', 1); break;
      case 'pdown': this.burst(e.x, e.y, e.c, 30, 120, 0.8, 2); if (mine) { this.timeReq.slow = 1; this.timeReq.slowS = 0.2; this.flashA(0.4); } audio.sfx('down', 0, 0); break;
      case 'revive': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 4, r1: 40, life: 0.5, c: '#80ed99', w: 3 }); this.burst(e.x, e.y, '#80ed99', 20, 90, 0.8); audio.sfx('holy', 0, 0); break;
      case 'emblem': this.addFx({ k: 'text', x: e.x, y: e.y - 16, text: '0', c: '#ffb703', life: 1.2, size: 26 }); this.burst(e.x, e.y, '#ffb703', 40, 160, 1); audio.sfx('holy', 0, 0); break;
      case 'bounce': this.burst(e.x, e.y, e.c, 4, 70, 0.2); break;
      case 'pop': this.burst(e.x, e.y, e.c, 5, 60, 0.25); break;
      case 'split': this.burst(e.x, e.y, e.c, 8, 100, 0.3); this.addFx({ k: 'text', x: e.x, y: e.y - 6, text: '÷', c: e.c, life: 0.4, size: 12 }); audio.sfx('split', e.x, e.y); break;
      case 'warn': this.addFx({ k: 'warnA', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, life: e.dur }); break;
      case 'warnC': this.addFx({ k: 'warnC', x: e.x, y: e.y, r: e.r, life: e.dur }); break;
      case 'warnL': this.addFx({ k: 'warnL', x: e.x, y: e.y, a: e.a, len: e.len, w: e.w || 4, life: e.dur }); break;
      case 'eslash': this.addFx({ k: 'slash', x: e.x, y: e.y, a: e.a, r: e.r, arc: 2.2, c: e.c, life: 0.15, big: e.big, enemy: true }); audio.sfx('eslash', e.x, e.y); break;
      case 'beam': this.addFx({ k: 'beam', ...e, life: 0.3 }); this.addFx({ k: 'light', x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2, r: 120, c: e.c, life: 0.3 }); this.kick(4); audio.sfx('beam', e.x0, e.y0); break;
      case 'boss': this.kick(8); break;
      case 'phase': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 160, life: 0.7, c: e.c, w: 5 }); this.burst(e.x, e.y, e.c, 50, 220, 1, 2); this.ca = 0.03; break;
      case 'bossDead': this.burst(e.x, e.y, '#ffffff', 80, 300, 1.6, 2, { g: 30 }); for (let i = 0; i < 5; i++) this.timeLater(i * 0.2, () => { this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 120 + i * 30, life: 0.6, c: BOSSES[e.id]?.col || '#fff', w: 4 }); this.kick(8); }); this.addFx({ k: 'symFly', x: e.x, y: e.y, part: e.part, life: 1.8 }); audio.sfx('bossDead', 0, 0); break;
      case 'bsym': this.bossSym = { s: e.s, c: e.c, t: 0.9 }; audio.sfx('sym', 0, 0); break;
      case 'fsym': this.addFx({ k: 'text', x: e.x, y: e.y, text: e.n + '!', c: e.c, life: 0.6, size: 16 + e.n / 2 }); audio.sfx('sym', 0, 0); break;
      case 'portal': this.burst(e.x, e.y, '#70d6ff', 30, 120, 1); break;
      case 'summon': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 12, r1: 2, life: 0.35, c: e.c, w: 2 }); this.burst(e.x, e.y, e.c, 10, 60, 0.5); break;
      case 'emerge': this.burst(e.x, e.y + 3, '#7a5a3a', 12, 90, 0.5, 1, { g: 200, glow: false }); audio.sfx('dig', e.x, e.y); break;
      case 'warp': this.burst(e.x0, e.y0, e.c, 12, 80, 0.4); this.burst(e.x, e.y, e.c, 12, 80, 0.4); this.addFx({ k: 'line', x0: e.x0, y0: e.y0, x1: e.x, y1: e.y, c: e.c, life: 0.2, w: 1 }); break;
      case 'howl': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 6, r1: 90, life: 0.5, c: '#c9d6df', w: 2 }); audio.sfx('howl', e.x, e.y); break;
      case 'mimic': this.addFx({ k: 'text', x: e.x, y: e.y - 14, text: '%!', c: '#e63946', life: 0.7, size: 14 }); this.kick(4); break;
      case 'shieldOn': this.burst(e.x, e.y, '#bde0fe', 8, 50, 0.4); break;
      case 'freeze': this.burst(e.x, e.y, '#bde0fe', 10, 70, 0.5); audio.sfx('freeze', e.x, e.y); break;
      case 'freezeNova': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 6, r1: e.r, life: 0.4, c: '#bde0fe', w: 3 }); this.burst(e.x, e.y, '#e0f4ff', 24, e.r * 3, 0.6); audio.sfx('freeze', e.x, e.y); break;
      case 'markOn': this.addFx({ k: 'text', x: e.x, y: e.y - 14, text: '!', c: '#ff9f1c', life: 0.55, size: 14 }); break;
      case 'plus': this.addFx({ k: 'text', x: e.x + 6, y: e.y - 10, text: '+', c: '#ffe066', life: 0.4, size: 12 }); break;
      case 'reflect': this.addFx({ k: 'ring', x: e.x, y: e.y, r0: 4, r1: 18, life: 0.2, c: '#fff', w: 2 }); break;
      case 'smoke': for (let i = 0; i < 40; i++) this.p(e.x + (rand() - 0.5) * 30, e.y + (rand() - 0.5) * 20, (rand() - 0.5) * 30, -rand() * 20, 2.5, '#6a6a7a', 4, { glow: false, drag: 0.97 }); break;
      case 'coin': if (mine) audio.sfx('coin', 0, 0); this.burst(e.x, e.y, '#ffd166', 3, 40, 0.3); break;
      case 'shardGet': if (mine) audio.sfx('shard', 0, 0); this.burst(e.x, e.y, '#70d6ff', 10, 60, 0.5); break;
      case 'fullshot': this.addFx({ k: 'line', x0: e.x, y0: e.y, x1: e.x + Math.cos(e.a) * 40, y1: e.y + Math.sin(e.a) * 40, c: '#fff3b0', life: 0.12, w: 3 }); this.kick(2); audio.sfx('bow', 0, 0); break;
      case 'cast': { const S = SKILLS[e.s]; this.addFx({ k: 'castSym', pid: e.pid, text: S.sym, c: S.color, life: 0.6 }); if (e.over) this.burst(e.x, e.y, '#c77dff', 14, 90, 0.5); audio.sfx('cast', 0, 0); break; }
      case 'dark': this.darkTarget = e.on ? 1 : 0; break;
      case 'shake': if (!e.pid || mine) this.kick(e.p); break;
      case 'flash': this.flashA(e.a); break;
      case 'slowmo': this.timeReq.slow = Math.max(this.timeReq.slow, e.d); this.timeReq.slowS = e.s; break;
      case 'stop': this.stop(e.ms); break;
      case 'sfx': if (!e.pid || mine) audio.sfx(e.s, 0, 0); break;
    }
  }
  timeLater(t, fn) { this.fx.push({ k: 'later', t: 0, life: t, fn }); }
  dashGhost(p, c) { for (let i = 0; i < 4; i++) this.timeLater(i * 0.035, () => this.ghosts.push({ x: p.x, y: p.y, job: p.job, face: p.face, t: 0, c })); }

  // ---------------- 갱신 ----------------
  update(dt, view) {
    this.time += dt;
    this.shake *= Math.pow(0.0008, dt); if (this.shake < 0.05) this.shake = 0;
    this.flash *= Math.pow(0.002, dt); this.hurt *= Math.pow(0.05, dt); this.ca *= Math.pow(0.01, dt);
    this.dark = lerp(this.dark, this.darkTarget, dt * 2);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt; if (q.life <= 0) { this.parts.splice(i, 1); continue; }
      q.vy += q.g * dt; const d = Math.pow(q.drag, dt * 60); q.vx *= d; q.vy *= d; q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t += dt; if (f.t >= f.life) { this.fx.splice(i, 1); if (f.k === 'later') f.fn(); } }
    for (let i = this.nums.length - 1; i >= 0; i--) { const n = this.nums[i]; n.t += dt; n.y += n.vy * dt; n.vy += 160 * dt; if (n.t > 0.8) this.nums.splice(i, 1); }
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i]; g.t += dt; if (g.t > 0.25) this.ghosts.splice(i, 1); }
    for (const k in this.swing) this.swing[k].t += dt;
    if (this.bossSym) { this.bossSym.t -= dt; if (this.bossSym.t <= 0) this.bossSym = null; }
    // 투사체 꼬리
    if (view) for (const pr of view.projs) {
      if (rand() < (pr.kind === 'ebullet' ? 0.25 : 0.7)) this.p(pr.x, pr.y, -pr.vx * 0.05 + (rand() - 0.5) * 10, -pr.vy * 0.05 + (rand() - 0.5) * 10, 0.25, pr.col, pr.kind === 'inf' ? 2 : 1);
    }
    // 횃불 불씨
    if (this.lvl && rand() < 0.5) for (const t of this.torches) if (rand() < 0.04 && this.onScreen(t.x, t.y, 20)) this.p(t.x + (rand() - 0.5) * 3, t.y - 9, (rand() - 0.5) * 8, -20 - rand() * 20, 0.9, '#ffb45a', 1, { drag: 0.98 });
    // 먼지
    if (this.lvl && rand() < 0.3) { const pal = PARTS[this.lvl.part - 1].pal; this.p(this.cam.x + (rand() - 0.5) * this.vw, this.cam.y + (rand() - 0.5) * this.vh, (rand() - 0.5) * 6, -3 - rand() * 4, 4, pal.dust, 1, { drag: 1, glow: rand() < 0.4, dust: true }); }
  }
  onScreen(x, y, m = 32) { return Math.abs(x - this.cam.x) < this.vw / 2 + m && Math.abs(y - this.cam.y) < this.vh / 2 + m; }

  // ---------------- 그리기 ----------------
  draw(view, dt) {
    const lvl = this.lvl; if (!lvl) return;
    const me = view.players.find((p) => p.id === this.localId) || view.players[0];
    // 카메라
    if (me) {
      const look = 0.15;
      this.cam.tx = me.x + clamp((me.aimX - me.x) * look, -40, 40); this.cam.ty = me.y + clamp((me.aimY - me.y) * look, -30, 30);
      if (this.snap) { this.cam.x = this.cam.tx; this.cam.y = this.cam.ty; this.snap = false; }
      const k = 1 - Math.pow(0.0005, dt); this.cam.x += (this.cam.tx - this.cam.x) * k; this.cam.y += (this.cam.ty - this.cam.y) * k;
    }
    const sh = this.shake * this.shake * 0.04;
    const ox = Math.round(this.cam.x - this.vw / 2 + (rand() - 0.5) * sh * 2), oy = Math.round(this.cam.y - this.vh / 2 + (rand() - 0.5) * sh * 2);
    this.ox = ox; this.oy = oy;
    const x = this.sx;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#05040a'; x.fillRect(0, 0, this.vw, this.vh);
    x.drawImage(lvl.canvas, ox, oy - 6, this.vw, this.vh, 0, -6, this.vw, this.vh);
    x.translate(-ox, -oy);

    this.drawGround(x, view);
    // 정렬 그리기
    const list = [];
    for (const t of this.torches) if (this.onScreen(t.x, t.y)) list.push({ y: t.y - 14, f: () => this.drawTorch(x, t) });
    for (const k of view.pickups) if (this.onScreen(k.x, k.y)) list.push({ y: k.y, f: () => this.drawPickup(x, k) });
    for (const n of view.npcs) if (this.onScreen(n.x, n.y)) list.push({ y: n.y, f: () => this.drawNpc(x, n) });
    for (const e of view.enemies) if (this.onScreen(e.x, e.y, 60)) list.push({ y: e.y, f: () => this.drawEnemy(x, e) });
    for (const p of view.players) list.push({ y: p.y, f: () => this.drawPlayer(x, p, view) });
    if (view.hubCore) list.push({ y: view.hubCore.y, f: () => this.drawCore(x, view.hubCore) });
    if (view.lift) list.push({ y: view.lift.y - 10, f: () => this.drawLift(x, view.lift) });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.f();
    for (const g of this.ghosts) { const s = SPR.hero[g.job][0]; x.globalAlpha = 0.45 * (1 - g.t / 0.25); this.spr(x, tinted(s, g.c), g.x, g.y, g.face); }
    x.globalAlpha = 1;

    // 조명
    this.drawLights(view, me);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'multiply';
    x.imageSmoothingEnabled = true;
    x.drawImage(this.light, 0, 0, this.vw, this.vh);
    x.imageSmoothingEnabled = false;
    x.globalCompositeOperation = 'source-over';
    x.translate(-ox, -oy);

    // 빛나는 것들 (조명 이후, 어둡게 안 됨)
    this.drawProjs(x, view);
    this.drawFx(x, view, false);
    this.drawParts(x);
    this.drawOverheads(x, view);
    this.drawNums(x);
    x.setTransform(1, 0, 0, 1, 0, 0);
    this.drawScreenFx(x, view);

    // 글로우 캔버스
    let glow = null;
    if (this.Q.glow > 0) {
      const g = this.gx; glow = this.glow;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, this.glow.width, this.glow.height);
      g.setTransform(0.5, 0, 0, 0.5, -ox * 0.5, -oy * 0.5); g.globalCompositeOperation = 'lighter';
      this.drawGlowSources(g, view);
      this.drawProjs(g, view, true);
      this.drawFx(g, view, true);
      this.drawParts(g, true);
    }
    // 흑백: 리밋 브레이크 안 / 쓰러짐
    let gray = 0;
    if (me) { for (const a of view.areas) if (a.kind === 'lim' && (a.x - me.x) ** 2 + (a.y - me.y) ** 2 < a.r * a.r) gray = 0.75; if (me.down) gray = 0.9; }
    this.gray = lerp(this.gray, gray, Math.min(1, dt * 8));
    this.post.draw(this.scene, glow, { flash: this.flash, ca: this.Q.ca ? this.ca + 0.0015 : 0, hurt: this.hurt * 0.55 + (me && me.hp < me.maxhp * 0.25 && !me.down ? 0.18 + Math.sin(this.time * 6) * 0.08 : 0), gray: this.gray, time: this.time, glow: this.Q.glow * 0.9, vig: 0.55 });
  }

  spr(x, s, px, py, flip, sc = 1) {
    const w = s.width * sc, h = s.height * sc;
    if (flip < 0) { x.save(); x.translate(Math.round(px), 0); x.scale(-1, 1); x.drawImage(s, Math.round(-w / 2), Math.round(py - h), w, h); x.restore(); }
    else x.drawImage(s, Math.round(px - w / 2), Math.round(py - h), w, h);
  }
  shadow(x, px, py, r) { x.fillStyle = 'rgba(0,0,0,0.38)'; x.beginPath(); x.ellipse(px, py, r, r * 0.45, 0, 0, TAU); x.fill(); }

  drawTorch(x, t) {
    const s = propSprite('torch', this.lvl.pal, 1, 'torch');
    x.drawImage(s, Math.round(t.x - 4), Math.round(t.y - 14));
    const f = Math.sin(this.time * 18 + t.x) > 0;
    x.fillStyle = f ? '#ffd166' : '#ff9f1c'; x.fillRect(Math.round(t.x - 1), Math.round(t.y - 15 - (f ? 1 : 0)), 2, 3);
  }

  drawGround(x, view) {
    const t = this.time;
    // 포탈
    if (view.portal) {
      const p = view.portal;
      for (let i = 0; i < 3; i++) { x.strokeStyle = ['#70d6ff', '#c77dff', '#ffffff'][i]; x.lineWidth = 2; x.beginPath(); x.ellipse(p.x, p.y, 14 - i * 4 + Math.sin(t * 4 + i) * 1.5, (14 - i * 4) * 0.55, 0, 0, TAU); x.stroke(); }
      x.fillStyle = '#1a3a5a'; x.beginPath(); x.ellipse(p.x, p.y, 8, 4.4, 0, 0, TAU); x.fill();
      if (rand() < 0.5) this.p(p.x + (rand() - 0.5) * 22, p.y + (rand() - 0.5) * 10, 0, -30 - rand() * 30, 0.8, rand() < 0.5 ? '#70d6ff' : '#c77dff', 1);
    }
    for (const a of view.areas) {
      const al = Math.min(1, a.life * 3, a.t * 6);
      x.globalAlpha = al;
      if (a.kind === 'root') {
        x.fillStyle = 'rgba(80,237,153,0.15)'; x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.fill();
        x.strokeStyle = '#80ed99'; x.lineWidth = 1; x.setLineDash([3, 3]); x.lineDashOffset = -t * 10; x.stroke(); x.setLineDash([]);
        for (let i = 0; i < 10; i++) { const an = i * 0.63 + Math.sin(t * 2 + i) * 0.1, d = a.r * (0.3 + ((i * 37) % 7) / 10); x.strokeStyle = '#3fa86a'; x.beginPath(); x.moveTo(a.x + Math.cos(an) * d, a.y + Math.sin(an) * d + 3); x.lineTo(a.x + Math.cos(an) * d + Math.sin(t * 3 + i) * 2, a.y + Math.sin(an) * d - 4); x.stroke(); }
      } else if (a.kind === 'poison' || a.kind === 'ppoison') {
        x.fillStyle = a.kind === 'poison' ? 'rgba(224,122,216,0.25)' : 'rgba(128,237,153,0.22)'; x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.fill();
        if (rand() < 0.3) this.p(a.x + (rand() - 0.5) * a.r * 1.6, a.y + (rand() - 0.5) * a.r, 0, -15, 0.8, a.c, 2, { glow: false });
      } else if (a.kind === 'fire') {
        if (a.delay != null && !a.fired) { x.globalAlpha = 1; continue; }
        x.fillStyle = 'rgba(255,107,61,0.3)'; x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.fill();
        if (rand() < 0.4) this.p(a.x + (rand() - 0.5) * a.r * 1.5, a.y + (rand() - 0.5) * a.r, 0, -30 - rand() * 20, 0.5, rand() < 0.5 ? '#ff9f1c' : '#ff6b3d', 1);
      } else if (a.kind === 'zone') {
        x.fillStyle = a.mul < 1 ? 'rgba(112,214,255,0.12)' : 'rgba(255,77,109,0.12)'; x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.fill();
        x.strokeStyle = a.c; x.lineWidth = 1; x.setLineDash([4, 4]); x.lineDashOffset = t * (a.mul < 1 ? 5 : -20); x.stroke(); x.setLineDash([]);
      } else if (a.kind === 'lim') {
        x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1; x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.stroke();
        for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU; x.fillStyle = '#fff'; x.fillRect(a.x + Math.cos(an) * (a.r - 4) - 1, a.y + Math.sin(an) * (a.r - 4) - 1, 2, 2); }
        const h = -t * 0.4; x.strokeStyle = '#ffffffaa'; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(a.x + Math.cos(h) * a.r * 0.8, a.y + Math.sin(h) * a.r * 0.8); x.stroke();
      } else if (a.kind === 'rain') {
        x.strokeStyle = '#b9e769'; x.lineWidth = 1; x.setLineDash([2, 3]); x.beginPath(); x.arc(a.x, a.y, a.r, 0, TAU); x.stroke(); x.setLineDash([]);
      }
      x.globalAlpha = 1;
    }
    // 아이템 바닥 빛
  }

  drawPickup(x, k) {
    const bob = Math.sin(this.time * 4 + k.id) * 1.5;
    if (k.kind === 'gold') { x.fillStyle = '#ffd166'; x.fillRect(Math.round(k.x - 1), Math.round(k.y - 3 + bob), 3, 3); x.fillStyle = '#fff3b0'; x.fillRect(Math.round(k.x - 1), Math.round(k.y - 3 + bob), 1, 1); return; }
    if (k.kind === 'shard') { x.fillStyle = '#70d6ff'; x.beginPath(); x.moveTo(k.x, k.y - 7 + bob); x.lineTo(k.x + 3, k.y - 3 + bob); x.lineTo(k.x, k.y + 1 + bob); x.lineTo(k.x - 3, k.y - 3 + bob); x.fill(); return; }
    const o = k.o;
    this.shadow(x, k.x, k.y + 2, 5);
    const col = itemColor(o);
    x.fillStyle = col; x.strokeStyle = '#0d0a14';
    x.beginPath(); x.arc(k.x, k.y - 6 + bob, 6, 0, TAU); x.fill(); x.lineWidth = 1; x.stroke();
    x.fillStyle = '#0d0a14'; x.font = '9px G9'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(itemGlyph(o), k.x, k.y - 6 + bob);
    if (rand() < 0.1) this.p(k.x + (rand() - 0.5) * 8, k.y - 6, 0, -20, 0.7, col, 1);
  }

  drawNpc(x, n) {
    const s = SPR.npc[n.npc][((this.time * 2 + n.id) | 0) % 2];
    this.shadow(x, n.x, n.y + 1, 6);
    if (n.npc === 'echo') x.globalAlpha = 0.55 + Math.sin(this.time * 3) * 0.15;
    if (n.rescue) { x.globalAlpha = 1; x.strokeStyle = '#8a8a9a'; x.lineWidth = 1; for (let i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(n.x + i * 6, n.y - 22); x.lineTo(n.x + i * 6, n.y + 2); x.stroke(); } }
    this.spr(x, s, n.x, n.y + 2, 1);
    x.globalAlpha = 1;
  }

  drawCore(x, c) {
    const t = this.time, lit = c.lit;
    this.shadow(x, c.x, c.y + 4, 22);
    x.fillStyle = '#2b2a48'; x.beginPath(); x.ellipse(c.x, c.y, 22, 12, 0, 0, TAU); x.fill();
    x.fillStyle = '#3d3a6b'; x.fillRect(c.x - 18, c.y - 30, 36, 30);
    x.fillStyle = '#4e4a85'; x.fillRect(c.x - 18, c.y - 30, 36, 3);
    for (let i = 0; i < 5; i++) {
      const on = i < lit;
      x.strokeStyle = on ? ['#7fb069', '#5ef2c2', '#a9d6ff', '#ff6b3d', '#ffe9a8'][i] : '#1b1a2e';
      x.lineWidth = 2; x.beginPath(); x.ellipse(c.x, c.y - 44, 10 + i * 4, (10 + i * 4) * 0.4, t * (on ? 0.5 + i * 0.2 : 0) + i, 0, TAU); x.stroke();
    }
    x.fillStyle = lit ? '#ffe9a8' : '#3a3a5a'; x.beginPath(); x.arc(c.x, c.y - 44, 7 + (lit ? Math.sin(t * 3) : 0), 0, TAU); x.fill();
    x.fillStyle = '#ffffff'; if (lit) x.fillRect(c.x - 2, c.y - 47, 2, 2);
  }
  drawLift(x, l) {
    x.fillStyle = '#2a2a3a'; x.fillRect(l.x - 16, l.y - 10, 32, 20);
    x.fillStyle = '#4a4a6a'; x.fillRect(l.x - 16, l.y - 10, 32, 3);
    x.strokeStyle = '#70d6ff'; x.lineWidth = 1; x.strokeRect(l.x - 13.5, l.y - 6.5, 27, 14);
    const t = this.time; for (let i = 0; i < 3; i++) { x.fillStyle = `rgba(112,214,255,${0.3 + 0.3 * Math.sin(t * 4 - i)})`; x.fillRect(l.x - 2, l.y - 4 + i * 4, 4, 2); }
  }

  drawPlayer(x, p, view) {
    const J = JOBS[p.job];
    if (p.down) {
      this.shadow(x, p.x, p.y + 1, 6);
      x.save(); x.translate(Math.round(p.x), Math.round(p.y - 3)); x.rotate(Math.PI / 2 * (p.face || 1)); x.globalAlpha = 0.7; x.drawImage(tinted(SPR.hero[p.job][0], '#5a5a6a'), -8, -10); x.restore(); x.globalAlpha = 1;
      if (p.reviveT > 0) { x.strokeStyle = '#80ed99'; x.lineWidth = 2; x.beginPath(); x.arc(p.x, p.y - 4, 12, -Math.PI / 2, -Math.PI / 2 + TAU * (p.reviveT / 3)); x.stroke(); }
      return;
    }
    const moving = p.moving;
    const frame = moving ? 1 + (((this.time * 9) | 0) % 2) : 0;
    const bob = moving ? (((this.time * 9) | 0) % 2) : Math.round(Math.sin(this.time * 2.5) * 0.5);
    this.shadow(x, p.x, p.y + 1, 6);
    let s = SPR.hero[p.job][frame];
    const blink = p.invuln > 0 && !p.dashT && ((this.time * 20) | 0) % 2 === 0 && p.invuln < 1.4;
    if (p.hurtT > 0.12) s = tinted(SPR.hero[p.job][frame], '#ffffff');
    const sw = this.swing[p.id];
    const aim = Math.atan2(p.aimY - p.y, p.aimX - p.x);
    const behind = Math.sin(aim) < -0.3;
    const drawW = () => this.drawWeapon(x, p, aim, sw);
    if (behind) drawW();
    x.globalAlpha = blink ? 0.45 : 1;
    if (p.channel === 'storm' || p.spinning) { x.save(); x.translate(p.x, p.y - 9); x.rotate(this.time * 25); x.drawImage(s, -8, -10); x.restore(); }
    else this.spr(x, s, p.x, p.y + 2 - bob * 0, p.face);
    x.globalAlpha = 1;
    if (!behind) drawW();
    // 보호막
    if (p.shield > 0) { x.strokeStyle = 'rgba(255,241,176,0.7)'; x.lineWidth = 1; x.beginPath(); x.arc(p.x, p.y - 8, 11, 0, TAU); x.stroke(); }
    // 차지 표시
    if (p.charging) { const max = p.chargeMax || 0.8, c = clamp(p.chargeT / max, 0, 1); x.fillStyle = '#000a'; x.fillRect(p.x - 8, p.y + 4, 16, 3); x.fillStyle = c >= 1 ? '#fff3b0' : '#b9e769'; x.fillRect(p.x - 8, p.y + 4, 16 * c, 3); }
  }
  drawWeapon(x, p, aim, sw) {
    const tier = p.wt ?? 0;
    const s = SPR.weapon[p.job + tier];
    x.save();
    x.translate(Math.round(p.x + Math.cos(aim) * 3), Math.round(p.y - 7 + Math.sin(aim) * 2));
    let a = aim;
    if (p.job === 'sword' || p.job === 'priest') {
      if (sw && sw.t < 0.16) { const k = sw.t / 0.16; a = aim + (sw.flip ? 1 : -1) * lerp(-1.6, 1.4, 1 - Math.pow(1 - k, 3)); }
      else a = aim + (p.face < 0 ? -0.6 : 0.6) * (Math.cos(aim) < 0 ? -1 : 1) * 0.6;
      x.rotate(a);
      if (Math.cos(a) < 0) x.scale(1, -1);
      x.drawImage(s, -2, -s.height / 2);
    } else if (p.job === 'mage') {
      x.rotate(a); if (Math.cos(a) < 0) x.scale(1, -1);
      const rec = sw && sw.t < 0.1 ? -2 : 0;
      x.drawImage(s, rec, -s.height / 2);
    } else {
      x.rotate(a);
      const c = p.charging ? clamp(p.chargeT / (p.chargeMax || 0.8), 0, 1) : 0;
      x.drawImage(s, 2, -s.height / 2);
      if (c > 0) { x.fillStyle = c >= 1 ? '#fff3b0' : '#e0e0e0'; x.fillRect(4 - c * 5, -0.5, 10, 1); x.fillStyle = '#c0c0c0'; x.fillRect(12 - c * 5, -1, 2, 2); }
    }
    x.restore();
  }

  drawEnemy(x, e) {
    if (e.hidden) {
      x.fillStyle = '#4a3a2a'; x.beginPath(); x.ellipse(e.x, e.y, 7, 3, 0, 0, TAU); x.fill();
      if (rand() < 0.3) this.p(e.x + (rand() - 0.5) * 8, e.y, (rand() - 0.5) * 20, -20, 0.4, '#7a5a3a', 1, { g: 120, glow: false });
      return;
    }
    if (e.type === 'mimic' && e.st === 'idle') { const s = propSprite('chest', this.lvl.pal, 1, 'chest'); this.shadow(x, e.x, e.y + 1, 7); x.drawImage(s, Math.round(e.x - 7), Math.round(e.y - 11)); return; }
    const frame = ((this.time * 4 + e.id * 0.37) | 0) % 2;
    let s, sc = e.scale || 1;
    if (e.boss) s = SPR.boss[e.boss][frame];
    else s = SPR.enemy[e.type][frame];
    const fly = e.fly ? 6 + Math.sin(this.time * 6 + e.id) * 2 : 0;
    this.shadow(x, e.x, e.y + 1, (e.boss ? e.r * 0.9 : e.r) * sc);
    if (e.hitF > 0) s = tinted(s, '#ffffff');
    else if (e.freeze > 0) s = tinted(s, '#bde0fe');
    if (e.elite) { x.globalAlpha = 0.6; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.save(); x.translate(dx, dy); this.spr(x, tinted(s, '#ffd166'), e.x, e.y + 2 - fly, e.face, sc * (e.elite ? 1.3 : 1)); x.restore(); } x.globalAlpha = 1; }
    if (e.clone) x.globalAlpha = 1;
    this.spr(x, s, e.x, e.y + 2 - fly, e.boss ? 1 : e.face, sc * (e.elite ? 1.3 : 1));
    // 상태 아이콘
    const top = e.y - s.height * sc * (e.elite ? 1.3 : 1) - fly;
    x.font = '9px G9'; x.textAlign = 'center'; x.textBaseline = 'bottom';
    if (e.curse > 0) { x.fillStyle = '#8ecae6'; x.fillText('−', e.x - 5, top); }
    if (e.mark || e.markChain) { x.fillStyle = '#ff9f1c'; x.fillText('!', e.x + 5, top); }
    if (e.shield > 0) { x.strokeStyle = '#bde0fe'; x.lineWidth = 1; x.beginPath(); x.arc(e.x, e.y - e.r, e.r + 3, 0, TAU); x.stroke(); }
    if (e.root > 0) { x.strokeStyle = '#3fa86a'; x.lineWidth = 1; for (let i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(e.x + i * 4, e.y + 2); x.quadraticCurveTo(e.x + i * 6, e.y - 4, e.x + i * 3, e.y - 8); x.stroke(); } }
    // 체력바
    if (!e.boss && e.hp < e.maxhp) { const w = Math.max(12, e.r * 2); x.fillStyle = '#000a'; x.fillRect(Math.round(e.x - w / 2) - 1, Math.round(top - 4), w + 2, 3); x.fillStyle = e.elite ? '#ffd166' : '#ff4d6d'; x.fillRect(Math.round(e.x - w / 2), Math.round(top - 3), Math.max(0, w * e.hp / e.maxhp), 1); }
    if (e.boss && this.bossSym && !e.clone) { x.font = '22px G11B'; x.fillStyle = this.bossSym.c; x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeText(this.bossSym.s, e.x, top - 4); x.fillText(this.bossSym.s, e.x, top - 4); }
  }

  drawProjs(x, view, glow) {
    for (const pr of view.projs) {
      if (!this.onScreen(pr.x, pr.y)) continue;
      const a = Math.atan2(pr.vy, pr.vx);
      if (pr.kind === 'arrow' || pr.kind === 'ice') {
        x.strokeStyle = pr.col; x.lineWidth = glow ? 3 : 1; x.beginPath(); x.moveTo(pr.x - Math.cos(a) * 8, pr.y - Math.sin(a) * 8); x.lineTo(pr.x, pr.y); x.stroke();
        if (!glow) { x.fillStyle = '#ffffff'; x.fillRect(Math.round(pr.x - 1), Math.round(pr.y - 1), 2, 2); }
      } else if (pr.kind === 'ebullet') {
        const r = pr.r;
        if (glow) { x.fillStyle = pr.col; x.beginPath(); x.arc(pr.x, pr.y, r + 3, 0, TAU); x.fill(); }
        else { x.fillStyle = '#1b0f1e'; x.beginPath(); x.arc(pr.x, pr.y, r + 1, 0, TAU); x.fill(); x.fillStyle = pr.col; x.beginPath(); x.arc(pr.x, pr.y, r, 0, TAU); x.fill(); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(pr.x, pr.y, r * 0.45, 0, TAU); x.fill(); }
      } else {
        const r = pr.r;
        x.fillStyle = pr.col; x.beginPath(); x.arc(pr.x, pr.y, r + (glow ? 3 : 0), 0, TAU); x.fill();
        if (!glow) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(pr.x, pr.y, r * 0.5, 0, TAU); x.fill(); }
        if (!glow && pr.kind === 'divide') { x.fillStyle = '#0d0a14'; x.font = '8px G9'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('÷', pr.x, pr.y); }
        if (!glow && pr.kind === 'inf') { x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= 16; i++) { const t = (i / 16) * TAU + this.time * 4; const px = pr.x + Math.cos(t) * 9, py = pr.y + Math.sin(2 * t) * 4; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
      }
    }
    // 파이 서클 칼날
    for (const ar of view.areas) if (ar.kind === 'pi') {
      for (let k = 0; k < ar.n; k++) {
        const an = ar.t * 5 + (k / ar.n) * TAU, bx = ar.x + Math.cos(an) * ar.r, by = ar.y - 6 + Math.sin(an) * ar.r * 0.8;
        x.save(); x.translate(bx, by); x.rotate(an + this.time * 12);
        x.fillStyle = glow ? ar.c : '#ffffff'; x.fillRect(-5, -1, 10, 2); x.fillStyle = ar.c; x.fillRect(-1, -5, 2, 10);
        x.restore();
      }
    }
  }

  drawFx(x, view, glow) {
    for (const f of this.fx) {
      const k = f.t / f.life, inv = 1 - k;
      switch (f.k) {
        case 'slash': {
          const sweep = Math.min(1, k * 2.4);
          const a0 = f.a - f.arc / 2, a1 = a0 + f.arc * sweep;
          const [aa, bb] = f.flip ? [f.a + f.arc / 2 - f.arc * sweep, f.a + f.arc / 2] : [a0, a1];
          x.globalAlpha = inv;
          x.fillStyle = f.c;
          x.beginPath(); x.arc(f.x, f.y - 6, f.r, aa, bb); x.arc(f.x, f.y - 6, f.r * (f.big ? 0.45 : 0.6), bb, aa, true); x.fill();
          if (!glow) { x.strokeStyle = '#ffffff'; x.lineWidth = f.big ? 2 : 1; x.beginPath(); x.arc(f.x, f.y - 6, f.r, aa, bb); x.stroke(); }
          x.globalAlpha = 1; break;
        }
        case 'xslash': {
          x.globalAlpha = inv; x.strokeStyle = glow ? f.c : '#ffffff'; x.lineWidth = (glow ? 6 : 3) * inv + 1;
          for (const s of [-0.785, 0.785]) { const ang = f.a + s, L = f.r * Math.min(1, k * 4); x.beginPath(); x.moveTo(f.x - Math.cos(ang) * L, f.y - 6 - Math.sin(ang) * L); x.lineTo(f.x + Math.cos(ang) * L, f.y - 6 + Math.sin(ang) * L); x.stroke(); }
          x.globalAlpha = 1; break;
        }
        case 'cone': x.globalAlpha = 0.35 * inv; x.fillStyle = f.c; x.beginPath(); x.moveTo(f.x, f.y - 6); x.arc(f.x, f.y - 6, f.r * Math.min(1, k * 3), f.a - f.arc / 2, f.a + f.arc / 2); x.fill(); x.globalAlpha = 1; break;
        case 'ring': x.globalAlpha = inv; x.strokeStyle = f.c; x.lineWidth = f.w * inv + (glow ? 2 : 0.5); x.beginPath(); x.arc(f.x, f.y, Math.max(0.5, lerp(f.r0, f.r1, 1 - Math.pow(1 - k, 2))), 0, TAU); x.stroke(); x.globalAlpha = 1; break;
        case 'boom': { const r = f.r * (0.4 + 0.6 * (1 - Math.pow(1 - k, 3))); x.globalAlpha = inv; x.fillStyle = k < 0.15 ? '#ffffff' : f.c; x.beginPath(); x.arc(f.x, f.y, r * (k < 0.15 ? 0.8 : 1), 0, TAU); x.fill(); if (!glow) { x.fillStyle = '#05040a'; x.globalAlpha = inv * 0.6; x.beginPath(); x.arc(f.x, f.y, r * k, 0, TAU); x.fill(); } x.globalAlpha = 1; break; }
        case 'spike': { const h = (f.big ? 26 : 16) * Math.min(1, k * 6) * (k > 0.6 ? (1 - k) / 0.4 : 1); x.fillStyle = glow ? f.c : '#e8d8c0'; x.beginPath(); x.moveTo(f.x - 5, f.y); x.lineTo(f.x, f.y - h); x.lineTo(f.x + 5, f.y); x.fill(); if (!glow) { x.fillStyle = f.c; x.beginPath(); x.moveTo(f.x, f.y); x.lineTo(f.x, f.y - h); x.lineTo(f.x + 5, f.y); x.fill(); } break; }
        case 'spear': { const y0 = f.y - 120 * (1 - Math.min(1, k * 3)); x.strokeStyle = glow ? f.c : '#ffffff'; x.lineWidth = glow ? 4 : 2; x.globalAlpha = k > 0.33 ? (1 - k) * 1.5 : 1; x.beginPath(); x.moveTo(f.x, y0 - 22); x.lineTo(f.x, y0); x.stroke(); x.globalAlpha = 1; break; }
        case 'sigma': if (!glow) { x.globalAlpha = Math.min(1, inv * 2) * 0.7; x.strokeStyle = '#a0c4ff'; x.lineWidth = 1; x.beginPath(); x.arc(f.x, f.y, f.r, 0, TAU); x.stroke(); x.font = '20px G11B'; x.fillStyle = '#a0c4ff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Σ', f.x, f.y); x.globalAlpha = 1; } break;
        case 'line': x.globalAlpha = inv; x.strokeStyle = glow ? f.c : '#ffffff'; x.lineWidth = f.w * (glow ? 2 : 1); x.beginPath(); x.moveTo(f.x0, f.y0 - 6); x.lineTo(f.x1, f.y1 - 6); x.stroke(); x.globalAlpha = 1; break;
        case 'rootSym': { x.globalAlpha = inv; x.strokeStyle = '#80ed99'; x.lineWidth = glow ? 4 : 2; const r = f.r, p = Math.min(1, k * 3); x.beginPath(); x.moveTo(f.x - r, f.y); x.lineTo(f.x - r * 0.7, f.y - 2); if (p > 0.3) x.lineTo(f.x - r * 0.4, f.y + r * 0.4); if (p > 0.6) x.lineTo(f.x - r * 0.1, f.y - r * 0.6); if (p > 0.9) x.lineTo(f.x + r, f.y - r * 0.6); x.stroke(); x.globalAlpha = 1; break; }
        case 'charge': { const p = view.players.find((q) => q.id === f.pid); if (!p) break; for (let i = 0; i < 3; i++) { const an = rand() * TAU, d = 30 * inv + 4; if (!glow && rand() < 0.5) this.p(p.x + Math.cos(an) * d, p.y - 6 + Math.sin(an) * d, -Math.cos(an) * 60, -Math.sin(an) * 60, 0.25, f.c, 1); } x.globalAlpha = 0.6; x.strokeStyle = f.c; x.lineWidth = 1; x.beginPath(); x.arc(p.x, p.y - 6, 4 + 20 * inv, 0, TAU); x.stroke(); x.globalAlpha = 1; break; }
        case 'wave': { const r = f.r * (1 - Math.pow(1 - k, 2)); x.globalAlpha = inv; x.strokeStyle = glow ? f.c : '#fff3b0'; x.lineWidth = glow ? 10 : 4; x.beginPath(); x.arc(f.x, f.y - 6, Math.max(1, r), f.a - f.arc / 2, f.a + f.arc / 2); x.stroke(); x.fillStyle = f.c; x.globalAlpha = inv * 0.25; x.beginPath(); x.moveTo(f.x, f.y - 6); x.arc(f.x, f.y - 6, Math.max(1, r), f.a - f.arc / 2, f.a + f.arc / 2); x.fill(); x.globalAlpha = 1; break; }
        case 'equation': if (!glow) { x.globalAlpha = Math.min(1, inv * 3, k * 5); x.font = '14px G11B'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffd166'; x.strokeStyle = '#000'; x.lineWidth = 3; const s = 'Σ x² ÷ π = ∞'; const n = Math.ceil(s.length * Math.min(1, k * 2.5)); x.strokeText(s.slice(0, n), f.x, f.y - 60); x.fillText(s.slice(0, n), f.x, f.y - 60); x.globalAlpha = 1; } else { x.fillStyle = '#ff9f1c'; x.globalAlpha = 0.4 * inv; x.fillRect(f.x - 60, f.y - 68, 120, 16); x.globalAlpha = 1; } break;
        case 'meteor': { const y0 = f.y - 140 * inv, x0 = f.x - 60 * inv; x.strokeStyle = glow ? '#ff9f1c' : '#fff3c4'; x.lineWidth = glow ? 8 : 4; x.beginPath(); x.moveTo(x0 - 20, y0 - 34); x.lineTo(x0, y0); x.stroke(); x.fillStyle = '#ff6b3d'; x.beginPath(); x.arc(x0, y0, 5, 0, TAU); x.fill(); break; }
        case 'arrowDrop': { const y0 = f.y - 50 * inv; x.strokeStyle = glow ? '#b9e769' : '#ffffff'; x.lineWidth = 1; x.beginPath(); x.moveTo(f.x, y0 - 10); x.lineTo(f.x, y0); x.stroke(); break; }
        case 'divine': { x.globalAlpha = inv; x.strokeStyle = '#ffd166'; x.lineWidth = glow ? 8 : 3; x.beginPath(); x.arc(f.x, f.y, f.r * Math.min(1, k * 3), 0, TAU); x.stroke(); x.fillStyle = '#fff3b0'; x.globalAlpha = inv * 0.5; x.fillRect(f.x - 10 * inv, f.y - 200, 20 * inv, 200); x.globalAlpha = 1; break; }
        case 'warnA': if (!glow) { x.fillStyle = `rgba(255,40,70,${0.15 + 0.25 * k})`; x.beginPath(); x.moveTo(f.x, f.y); x.arc(f.x, f.y, f.r, f.a - f.arc / 2, f.a + f.arc / 2); x.fill(); x.strokeStyle = '#ff4d6d'; x.lineWidth = 1; x.stroke(); } break;
        case 'warnC': if (!glow) { x.fillStyle = `rgba(255,40,70,${0.12 + 0.2 * k})`; x.beginPath(); x.arc(f.x, f.y, f.r, 0, TAU); x.fill(); x.strokeStyle = '#ff4d6d'; x.lineWidth = 1; x.beginPath(); x.arc(f.x, f.y, f.r * k, 0, TAU); x.stroke(); x.beginPath(); x.arc(f.x, f.y, f.r, 0, TAU); x.stroke(); } break;
        case 'warnL': if (!glow) { x.save(); x.translate(f.x, f.y); x.rotate(f.a); x.fillStyle = `rgba(255,40,70,${0.12 + 0.25 * k})`; x.fillRect(0, -f.w / 2, f.len, f.w); x.fillStyle = '#ff4d6d'; x.fillRect(0, -0.5, f.len * k, 1); x.restore(); } break;
        case 'beam': { x.globalAlpha = inv; x.strokeStyle = glow ? f.c : '#ffffff'; x.lineWidth = (glow ? 14 : f.w) * inv + 1; x.beginPath(); x.moveTo(f.x0, f.y0 - 6); x.lineTo(f.x1, f.y1 - 6); x.stroke(); x.globalAlpha = 1; break; }
        case 'text': if (!glow) { x.globalAlpha = Math.min(1, inv * 2); x.font = f.size + 'px G11B'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#000'; x.lineWidth = 3; const yy = f.y - k * 14; x.strokeText(f.text, f.x, yy); x.fillStyle = f.c; x.fillText(f.text, f.x, yy); x.globalAlpha = 1; } else { x.fillStyle = f.c; x.globalAlpha = inv * 0.6; x.beginPath(); x.arc(f.x, f.y - k * 14, f.size * 0.6, 0, TAU); x.fill(); x.globalAlpha = 1; } break;
        case 'castSym': { const p = view.players.find((q) => q.id === f.pid); if (!p || glow) break; x.globalAlpha = Math.min(1, inv * 2); x.font = '12px G11B'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeText(f.text, p.x, p.y - 26 - k * 8); x.fillStyle = f.c; x.fillText(f.text, p.x, p.y - 26 - k * 8); x.globalAlpha = 1; break; }
        case 'symFly': if (!glow) { x.globalAlpha = Math.min(1, inv * 2); x.font = '28px G11B'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffe9a8'; x.strokeStyle = '#000'; x.lineWidth = 4; const syms = PARTS[f.part - 1].syms.join(' ') || '∅'; x.strokeText(syms, f.x, f.y - 30 - k * 40); x.fillText(syms, f.x, f.y - 30 - k * 40); x.globalAlpha = 1; } break;
      }
    }
  }

  drawParts(x, glow) {
    for (const q of this.parts) {
      if (glow && !q.glow) continue;
      if (q.dust && glow) continue;
      const a = Math.min(1, q.life / q.max * 1.5);
      x.globalAlpha = q.dust ? 0.5 * Math.min(1, q.life) : a;
      x.fillStyle = q.col;
      const s = glow ? q.size + 1 : q.size;
      x.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
    }
    x.globalAlpha = 1;
  }

  drawOverheads(x, view) {
    x.font = '9px G9'; x.textAlign = 'center'; x.textBaseline = 'bottom';
    for (const p of view.players) {
      if (view.players.length > 1 && p.id !== this.localId) { x.fillStyle = '#000'; x.fillText(p.name, p.x + 1, p.y - 24); x.fillStyle = JOBS[p.job].color; x.fillText(p.name, p.x, p.y - 25); const w = 16; x.fillStyle = '#000a'; x.fillRect(p.x - w / 2 - 1, p.y - 23, w + 2, 3); x.fillStyle = '#ff4d6d'; x.fillRect(p.x - w / 2, p.y - 22, w * Math.max(0, p.hp / p.maxhp), 1); }
    }
    // NPC 머리 위 표시
    for (const n of view.npcs) { if (!this.onScreen(n.x, n.y)) continue; const b = Math.sin(this.time * 4) * 1.5; x.fillStyle = NPCS[n.npc].col; x.fillText(n.rescue ? '!' : '•', n.x, n.y - 22 + b); }
  }

  drawNums(x) {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const n of this.nums) {
      const sc = n.t < 0.08 ? 1.6 - n.t * 7 : 1;
      x.globalAlpha = Math.min(1, (0.8 - n.t) * 4);
      x.font = (n.big ? 14 : n.small ? 9 : 11) * sc + 'px ' + (n.big ? 'G11B' : 'G9');
      x.lineWidth = 3; x.strokeStyle = '#0d0a14'; x.strokeText(n.text, Math.round(n.x), Math.round(n.y)); x.fillStyle = n.col; x.fillText(n.text, Math.round(n.x), Math.round(n.y));
    }
    x.globalAlpha = 1;
  }

  drawScreenFx(x, view) {
    for (const f of this.fx) {
      if (f.k === 'bars') { const h = Math.min(1, f.t * 10, (f.life - f.t) * 6) * this.vh * 0.1; x.fillStyle = '#000'; x.fillRect(0, 0, this.vw, h); x.fillRect(0, this.vh - h, this.vw, h); }
    }
  }

  drawLights(view, me) {
    const L = this.lx, ls = this.light.width / this.vw;
    const amb = this.ambient;
    const dk = 1 - this.dark * 0.85;
    L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'source-over';
    L.fillStyle = `rgb(${amb[0] * dk | 0},${amb[1] * dk | 0},${amb[2] * dk | 0})`; L.fillRect(0, 0, this.light.width, this.light.height);
    L.setTransform(ls, 0, 0, ls, -this.ox * ls, -this.oy * ls);
    L.globalCompositeOperation = 'lighter';
    const t = this.time;
    const put = (lx, ly, r, col, i = 1) => { if (!this.onScreen(lx, ly, r)) return; L.globalAlpha = Math.min(1, i); L.drawImage(lightSprite(col), lx - r, ly - r, r * 2, r * 2); };
    for (const l of this.lvl.lights) { const fl = l.pulse ? 0.8 + Math.sin(t * 2 + l.flick) * 0.2 : 0.88 + Math.sin(t * 13 + l.flick) * 0.06 + Math.sin(t * 7.3 + l.flick * 2) * 0.06; put(l.x, l.y, l.r * fl, l.col, l.i * (this.dark ? dk + 0.3 : 1)); }
    for (const p of view.players) { if (p.down) { put(p.x, p.y, 40, '#808090', 0.6); continue; } const r = 105 * (p.light || 1); put(p.x, p.y - 6, r, '#ffe8c8', 0.95); put(p.x, p.y - 6, r * 0.45, '#ffffff', 0.5); }
    for (const pr of view.projs) put(pr.x, pr.y, pr.kind === 'ebullet' ? 22 : 30, pr.col, 0.8);
    for (const f of this.fx) if (f.k === 'light') put(f.x, f.y, f.r * (1 - f.t / f.life * 0.5), f.c, 1 - f.t / f.life);
    for (const a of view.areas) { if (a.kind === 'flare') put(a.x, a.y, 200, '#ff9f8a', Math.min(1, a.life)); else if (a.kind === 'fire') put(a.x, a.y, 30, '#ff6b3d', 0.7); else if (a.kind === 'root') put(a.x, a.y, a.r * 1.4, '#80ed99', 0.5); else if (a.kind === 'pi') put(a.x, a.y, 50, a.c, 0.6); else if (a.kind === 'lim') put(a.x, a.y, a.r, '#c0c0d0', 0.3); }
    if (view.portal) put(view.portal.x, view.portal.y, 80, '#70d6ff', 1);
    for (const e of view.enemies) { if (e.boss) put(e.x, e.y - 10, 90, BOSSES[e.boss].col, 0.7); else if (e.elite) put(e.x, e.y, 34, '#ffd166', 0.6); else if (e.type === 'magma' || e.type === 'eye' || e.type === 'spore') put(e.x, e.y, 30, ENEMIES[e.type].col, 0.6); }
    for (const k of view.pickups) if (k.kind === 'item') put(k.x, k.y - 6, 30, itemColor(k.o), 0.6); else if (k.kind === 'shard') put(k.x, k.y, 20, '#70d6ff', 0.6);
    for (const n of view.npcs) put(n.x, n.y - 8, 40, NPCS[n.npc].col, 0.5);
    if (view.hubCore) put(view.hubCore.x, view.hubCore.y - 40, 80 + view.hubCore.lit * 30, '#ffe9a8', 0.4 + view.hubCore.lit * 0.15);
    if (view.lift) put(view.lift.x, view.lift.y, 50, '#70d6ff', 0.7);
    L.globalAlpha = 1;
  }

  drawGlowSources(g, view) {
    const t = this.time;
    const dot = (x, y, r, c, a = 1) => { if (!this.onScreen(x, y, r)) return; g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    for (const l of this.lvl.lights) dot(l.x, l.y - 2, l.r > 60 ? 4 : 3, l.col, 0.8 + Math.sin(t * 9 + l.flick) * 0.2);
    for (const k of view.pickups) if (k.kind === 'item') dot(k.x, k.y - 6, 7, itemColor(k.o), 0.7); else if (k.kind === 'gold') dot(k.x, k.y - 2, 2, '#ffd166', 0.6); else dot(k.x, k.y - 3, 4, '#70d6ff', 0.8);
    if (view.portal) dot(view.portal.x, view.portal.y, 14, '#70d6ff', 0.7 + Math.sin(t * 4) * 0.2);
    for (const e of view.enemies) if (e.elite) dot(e.x, e.y - e.r, e.r * 1.4, '#ffb703', 0.35); else if (e.boss) dot(e.x, e.y - e.r, e.r, BOSSES[e.boss].col, 0.25);
    for (const a of view.areas) if (a.kind === 'fire') dot(a.x, a.y, a.r, '#ff6b3d', 0.5); else if (a.kind === 'zone') dot(a.x, a.y, a.r, a.c, 0.15);
    if (view.hubCore && view.hubCore.lit) dot(view.hubCore.x, view.hubCore.y - 44, 10, '#ffe9a8', 0.9);
    for (const p of view.players) if (p.ult >= 100 && !p.down) dot(p.x, p.y - 8, 8, '#ffb703', 0.3 + Math.sin(t * 8) * 0.15);
    g.globalAlpha = 1;
  }
}

export function itemColor(o) {
  if (o.kind === 'skill') return SKILLS[o.ref].color;
  if (o.kind === 'relic') return RARITY[RELICS[o.ref].r].c;
  if (o.kind === 'weapon') return '#ff9f1c';
  if (o.kind === 'armor') return '#a9d6ff';
  if (o.kind === 'cons') return '#ff8fa3';
  return '#ffd166';
}
export function itemGlyph(o) {
  if (o.kind === 'skill') return SKILLS[o.ref].sym.length > 1 ? SKILLS[o.ref].sym[0] : SKILLS[o.ref].sym;
  return { relic: '◆', weapon: '†', armor: '▣', cons: '♥', gold: '$' }[o.kind] || '?';
}
