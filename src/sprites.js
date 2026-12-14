// 코드로 그리는 오리지널 픽셀아트 (붓 도구 방식)
import { RNG, shade } from './util.js';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return [c, x];
}

// 픽셀 붓
class Brush {
  constructor(w, h) { [this.c, this.x] = canvas(w, h); this.w = w; this.h = h; }
  p(x, y, col) { this.x.fillStyle = col; this.x.fillRect(x | 0, y | 0, 1, 1); return this; }
  r(x, y, w, h, col) { this.x.fillStyle = col; this.x.fillRect(x | 0, y | 0, w | 0, h | 0); return this; }
  disc(cx, cy, rad, col) {
    this.x.fillStyle = col;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + rad * 0.8) this.x.fillRect((cx + x) | 0, (cy + y) | 0, 1, 1);
    return this;
  }
  ell(cx, cy, rx, ry, col) {
    this.x.fillStyle = col;
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx + 0.6) + (y * y) / (ry * ry + 0.6) <= 1) this.x.fillRect((cx + x) | 0, (cy + y) | 0, 1, 1);
    return this;
  }
  line(x0, y0, x1, y1, col) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) { this.p(x0, y0, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  }
  // 불투명 픽셀 둘레에 외곽선
  outline(col = '#0d0a14') {
    const d = this.x.getImageData(0, 0, this.w, this.h), a = d.data, w = this.w, hh = this.h;
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < hh && a[(y * w + x) * 4 + 3] > 0;
    const pts = [];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) pts.push(x, y);
    this.x.fillStyle = col;
    for (let i = 0; i < pts.length; i += 2) this.x.fillRect(pts[i], pts[i + 1], 1, 1);
    return this;
  }
  // 아래쪽 절반 어둡게 (입체감)
  shadeBottom(f = 0.25) {
    this.x.globalCompositeOperation = 'source-atop';
    const g = this.x.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${f})`);
    this.x.fillStyle = g; this.x.fillRect(0, 0, this.w, this.h);
    this.x.globalCompositeOperation = 'source-over';
    return this;
  }
}

const SKIN = '#f2c8a0', SKIN_D = '#c9966f', EYE = '#1b1424';

// ---------------- 플레이어 ----------------
function drawHero(job, frame, hurt) {
  const b = new Brush(16, 20);
  const leg = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const J = {
    sword: { body: '#b8c0cc', body2: '#7d8796', trim: '#e63946', hair: '#5a3a2a' },
    mage: { body: '#6a3fb0', body2: '#47287a', trim: '#ffd166', hair: '#3d2466' },
    archer: { body: '#4f8a3a', body2: '#335c27', trim: '#c08b4a', hair: '#8a5a2a' },
    priest: { body: '#f1ece0', body2: '#c7bfae', trim: '#ffd166', hair: '#e8c070' },
  }[job];
  // 다리
  b.r(5, 15 + Math.max(0, leg), 2, 3 - Math.max(0, leg), '#3a2a3e').r(9, 15 + Math.max(0, -leg), 2, 3 - Math.max(0, -leg), '#3a2a3e');
  b.r(5, 18, 2, 1, '#22182a').r(9, 18, 2, 1, '#22182a');
  // 몸통
  if (job === 'mage' || job === 'priest') { b.r(4, 9, 8, 7, J.body).r(4, 14, 8, 2, J.body2).r(7, 9, 2, 7, J.trim); }
  else { b.r(4, 9, 8, 6, J.body).r(4, 13, 8, 2, J.body2); }
  if (job === 'sword') { b.r(4, 9, 8, 1, J.trim).r(3, 10, 1, 3, J.body2).r(12, 10, 1, 3, J.body2).r(5, 12, 6, 1, '#5a4a3a'); }
  if (job === 'archer') { b.r(4, 12, 8, 1, J.trim).r(11, 8, 2, 6, '#8a5a2a').p(12, 7, '#e0e0e0').p(11, 7, '#e0e0e0'); }
  // 머리
  b.r(5, 3, 6, 6, SKIN).r(5, 8, 6, 1, SKIN_D);
  b.p(9, 5, EYE).p(9, 6, EYE).p(7, 5, EYE).p(7, 6, EYE);
  if (hurt) { b.p(9, 5, '#fff').p(7, 5, '#fff'); }
  // 머리 장식
  if (job === 'sword') { b.r(4, 2, 8, 3, J.hair).r(4, 2, 2, 5, J.hair).r(10, 3, 2, 1, J.hair); b.r(4, 2, 8, 1, '#7a5a40'); }
  if (job === 'mage') { b.r(3, 3, 10, 2, J.body2).r(5, 1, 6, 2, J.body).r(6, 0, 4, 1, J.body).r(9, -1, 2, 2, J.body).p(6, 2, J.trim); }
  if (job === 'archer') { b.r(4, 2, 8, 3, J.body2).r(4, 2, 2, 6, J.body2).r(5, 2, 6, 1, J.body); }
  if (job === 'priest') { b.r(4, 2, 8, 2, J.hair).r(4, 2, 2, 5, J.hair).r(11, 3, 1, 3, J.hair); }
  b.outline().shadeBottom(0.2);
  if (job === 'priest') { b.r(5, 0, 6, 1, '#fff3b0'); }
  return b.c;
}

// ---------------- 무기 (오른쪽을 향함, 손잡이가 왼쪽) ----------------
function drawWeapon(job, tier) {
  const t = Math.min(4, tier);
  const metal = ['#b8b8c0', '#c9c4b8', '#9fe0b0', '#bfe6ff', '#ffe08a'][t];
  if (job === 'sword') {
    const b = new Brush(18, 7);
    b.r(0, 3, 4, 1, '#5a3a2a').r(3, 1, 1, 5, '#8a6a4a').r(4, 2, 12, 3, metal).r(4, 2, 12, 1, shade(metal, 0.4)).r(16, 3, 1, 1, metal);
    if (t >= 3) b.r(6, 3, 8, 1, shade(metal, 0.6));
    return b.outline().c;
  }
  if (job === 'mage') {
    const b = new Brush(18, 8);
    b.r(0, 4, 13, 1, '#6a4a2a').r(0, 3, 13, 1, '#8a6a42');
    const gem = ['#c77dff', '#ff7b3a', '#70d6ff', '#bde0fe', '#ffe066'][t];
    b.disc(15, 3, 2, gem).p(14, 2, '#fff');
    return b.outline().c;
  }
  if (job === 'archer') {
    const b = new Brush(8, 18);
    const wood = ['#8a5a2a', '#9a6a32', '#4f8a3a', '#a9d6ff', '#ffd166'][t];
    for (let y = 1; y < 17; y++) { const x = Math.round(2 + Math.sin((y / 16) * Math.PI) * 4); b.p(x, y, wood); }
    b.line(2, 1, 2, 16, '#e8e8e8');
    return b.outline().c;
  }
  const b = new Brush(16, 9);
  b.r(0, 4, 9, 1, '#7a5a3a').r(0, 3, 9, 1, '#9a7a5a');
  const head = ['#a08060', '#ffd166', '#80ed99', '#ffe8a3', '#fff3c4'][t];
  b.r(9, 1, 5, 7, head).r(9, 1, 5, 1, shade(head, 0.4)).p(14, 4, head);
  return b.outline().c;
}

// ---------------- 적 ----------------
function drawEnemy(id, col, frame) {
  const D = shade(col, -0.35), Lc = shade(col, 0.35);
  let b;
  switch (id) {
    case 'slime': case 'slimelet': {
      const s = id === 'slime' ? 1 : 0.65, W = Math.round(16 * s), H = Math.round(14 * s);
      b = new Brush(W + 2, H + 2);
      const squash = frame ? 1 : 0;
      b.ell(W / 2 + 1, H / 2 + 2 + squash, W / 2 - 1 + squash, H / 2 - 2 - squash, col);
      b.ell(W / 2 + 1, H / 2 + 3 + squash, W / 2 - 2, H / 4, D);
      b.r(W / 2 - 2, H / 2, 1, 2, EYE).r(W / 2 + 3, H / 2, 1, 2, EYE).p(W / 2 - 1, H / 2 - 2, Lc).p(W / 2 - 2, H / 2 - 1, '#fff');
      break;
    }
    case 'bat': {
      b = new Brush(18, 12);
      const up = frame ? -3 : 1;
      b.ell(9, 6, 3, 3, col).r(7, 5, 1, 1, '#ff4d6d').r(10, 5, 1, 1, '#ff4d6d');
      b.line(6, 6, 1, 6 + up, D).line(6, 7, 1, 6 + up, D).line(2, 6 + up, 5, 8, D);
      b.line(12, 6, 17, 6 + up, D).line(12, 7, 17, 6 + up, D).line(16, 6 + up, 13, 8, D);
      b.p(8, 2, col).p(10, 2, col);
      break;
    }
    case 'goblin': {
      b = new Brush(16, 18);
      b.r(5, 13 + frame, 2, 4 - frame, '#3a2a2a').r(9, 13 + (1 - frame), 2, 4 - (1 - frame), '#3a2a2a');
      b.r(4, 8, 8, 6, '#6b4a2a').r(4, 8, 8, 1, '#8a6a3a');
      b.ell(8, 5, 4, 4, col).r(2, 4, 2, 1, col).r(12, 4, 2, 1, col);
      b.p(6, 5, '#ffd166').p(10, 5, '#ffd166').r(7, 7, 3, 1, D);
      b.r(12, 9, 1, 6, '#8a6a4a').r(12, 8, 3, 2, '#9aa0a6');
      break;
    }
    case 'totem': {
      b = new Brush(14, 20);
      b.r(3, 2, 8, 17, col).r(3, 2, 8, 1, Lc).r(3, 17, 8, 2, D);
      b.r(4, 5, 2, 2, '#1b1424').r(8, 5, 2, 2, '#1b1424').r(5, 9, 4, 1, '#1b1424');
      b.r(2, 11, 10, 2, '#7fb069').r(6, 13, 2, 3, '#ffd166');
      if (frame) b.p(4, 5, '#ffd166').p(8, 5, '#ffd166');
      break;
    }
    case 'crawler': {
      b = new Brush(18, 12);
      b.ell(9, 7, 7, 4, col).ell(9, 8, 6, 2, D);
      for (let i = 0; i < 4; i++) b.line(4 + i * 3, 10, 3 + i * 3 + frame, 11, D);
      b.p(14, 6, '#ffd166').p(15, 6, '#ffd166').line(15, 4, 17, 2, Lc).line(13, 4, 14, 1, Lc);
      break;
    }
    case 'spore': {
      b = new Brush(18, 18);
      b.r(7, 10, 5, 7, '#efe6d8').r(7, 16, 5, 1, '#c7bfae');
      b.ell(9, 7, 8, 5 - frame, col).ell(9, 9, 7, 1, D);
      b.p(5, 5, '#fff').p(11, 4, '#fff').p(13, 7, '#fff').p(7, 8, '#fff');
      b.p(8, 12, EYE).p(10, 12, EYE);
      break;
    }
    case 'golem': {
      b = new Brush(22, 22);
      b.r(4, 6, 14, 12, col).r(4, 6, 14, 2, Lc).r(4, 16, 14, 2, D);
      b.r(1, 8 + frame, 3, 7, D).r(18, 8 + (1 - frame), 3, 7, D);
      b.r(6, 18, 4, 3, D).r(12, 18, 4, 3, D);
      b.r(7, 9, 3, 2, '#5ef2c2').r(12, 9, 3, 2, '#5ef2c2').r(8, 13, 6, 1, '#2a2a2a');
      b.r(9, 2, 4, 4, Lc);
      break;
    }
    case 'spinner': {
      b = new Brush(18, 18);
      b.disc(9, 9, 6, col).disc(9, 9, 3, D).disc(9, 9, 1, '#fff');
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + frame * 0.5; b.p(9 + Math.cos(a) * 8, 9 + Math.sin(a) * 8, Lc); b.p(9 + Math.cos(a) * 7, 9 + Math.sin(a) * 7, col); }
      break;
    }
    case 'wailer': {
      b = new Brush(18, 20);
      b.ell(9, 9, 6, 7, col).r(3, 13, 12, 5, col);
      for (let i = 0; i < 4; i++) b.r(3 + i * 3, 18 - ((i + frame) % 2), 2, 1, col);
      b.r(6, 7, 2, 3, EYE).r(10, 7, 2, 3, EYE).ell(9, 13, 2, 2 + frame, EYE);
      break;
    }
    case 'sequencer': {
      b = new Brush(18, 18);
      b.r(5, 2, 8, 14, col).r(5, 2, 8, 2, Lc).r(5, 14, 8, 2, D);
      for (let i = 0; i < 4; i++) b.r(7, 5 + i * 2, 4, 1, i <= frame * 3 ? '#fff' : D);
      b.r(2, 7, 3, 4, Lc).r(13, 7, 3, 4, Lc);
      break;
    }
    case 'mimic': {
      b = new Brush(18, 16);
      b.r(2, 6, 14, 9, '#8a5a2a').r(2, 6, 14, 1, '#c08b4a').r(2, 10, 14, 1, '#5a3a1a').r(8, 9, 2, 3, '#ffd166');
      if (frame) { b.r(2, 2, 14, 4, '#8a5a2a').r(3, 6, 12, 1, '#ff4d6d'); for (let i = 0; i < 6; i++) b.p(3 + i * 2, 5, '#fff'); }
      else b.r(2, 4, 14, 2, '#8a5a2a');
      break;
    }
    case 'summoner': {
      b = new Brush(16, 20);
      b.r(4, 8, 8, 10, col).r(4, 16, 8, 2, D).ell(8, 5, 4, 4, D).p(6, 5, '#bde0fe').p(10, 5, '#bde0fe');
      b.r(13, 3, 1, 14, '#e0f4ff').disc(13, 3, 2, '#bde0fe');
      if (frame) b.p(13, 0, '#fff');
      break;
    }
    case 'warper': {
      b = new Brush(16, 20);
      b.ell(8, 10, 5, 8, col).ell(8, 10, 3, 6, D).disc(8, 7, 2, '#fff').p(8, 7, EYE);
      b.p(2, 4 + frame * 2, Lc).p(14, 6 - frame * 2, Lc).p(3, 16, Lc).p(13, 15, Lc);
      break;
    }
    case 'shade': {
      b = new Brush(16, 18);
      b.ell(8, 8, 6, 7, col);
      for (let i = 0; i < 5; i++) b.r(2 + i * 3, 14 + ((i + frame) % 2) * 2, 2, 2, col);
      b.r(5, 6, 2, 2, '#ff4d6d').r(10, 6, 2, 2, '#ff4d6d');
      break;
    }
    case 'magma': {
      b = new Brush(20, 16);
      b.ell(10, 9, 8, 6, '#3a1d1d').ell(10, 8, 7, 5, col);
      b.line(5, 8, 9, 11, '#ffd166').line(11, 5, 15, 9, '#ffd166').p(10, 8, '#fff3c4');
      b.p(7, 6, EYE).p(13, 6, EYE);
      if (frame) b.p(4, 3, '#ff9f1c').p(16, 2, '#ff9f1c');
      break;
    }
    case 'eye': {
      b = new Brush(18, 18);
      b.disc(9, 9, 7, '#2a1030').disc(9, 9, 6, '#f1e9ff').disc(9 + frame, 9, 3, col).disc(9 + frame, 9, 1, EYE).p(8 + frame, 7, '#fff');
      for (let i = 0; i < 5; i++) b.line(3 + i * 3, 15, 2 + i * 3 + frame, 17, '#5e548e');
      break;
    }
    default: b = new Brush(12, 12); b.disc(6, 6, 5, col);
  }
  return b.outline().shadeBottom(0.25).c;
}

// ---------------- 보스 ----------------
function drawBoss(id, col, frame) {
  const D = shade(col, -0.4), Lc = shade(col, 0.4);
  let b;
  if (id === 'counter') {
    b = new Brush(40, 44);
    b.r(8, 12, 24, 22, col).r(8, 12, 24, 3, Lc).r(8, 31, 24, 3, D);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) b.disc(13 + c * 5, 18 + r * 4, 1, (r + c + frame) % 3 ? '#5a3a2a' : '#ffd166');
    b.r(2, 16 + frame, 6, 12, D).r(32, 16 + (1 - frame), 6, 12, D).r(1, 26 + frame, 8, 5, Lc).r(31, 26 + (1 - frame), 8, 5, Lc);
    b.r(12, 34, 6, 8, D).r(22, 34, 6, 8, D);
    b.r(12, 2, 16, 10, Lc).r(15, 5, 3, 3, '#ff4d6d').r(22, 5, 3, 3, '#ff4d6d').r(16, 9, 8, 1, D);
  } else if (id === 'mother') {
    b = new Brush(48, 48);
    b.r(20, 22, 8, 24, '#5a3a2a').r(18, 40, 12, 6, '#4a2a1a');
    for (let i = 0; i < 6; i++) b.line(24, 42, 6 + i * 7, 47, '#4a2a1a');
    b.ell(24, 16, 20, 14, D).ell(24, 14, 18, 12, col).ell(18, 10, 6, 4, Lc).ell(32, 12, 5, 3, Lc);
    b.r(18, 22, 3, 3, '#fff3c4').r(27, 22, 3, 3, '#fff3c4').p(19, 23, EYE).p(28, 23, EYE);
    for (let i = 0; i < 7; i++) b.disc(8 + i * 5 + (frame ? 1 : 0), 6 + (i % 3) * 7, 1, '#ffafcc');
  } else if (id === 'glacier') {
    b = new Brush(52, 40);
    b.ell(26, 22, 16, 11, col).ell(26, 24, 14, 7, D);
    b.ell(44, 14 - frame, 7, 6, col).r(46, 12 - frame, 2, 2, '#1b4a7a').line(50, 18 - frame, 52, 19 - frame, '#fff');
    b.r(12, 30, 5, 8, D).r(22, 31, 5, 8, D).r(30, 31, 5, 8, D).r(38, 30, 5, 8, D);
    for (let i = 0; i < 6; i++) b.line(14 + i * 4, 12, 13 + i * 4, 6 - (i % 2) * 3, '#e0f4ff');
    b.line(10, 22, 1, 30 + frame * 2, D).line(10, 24, 2, 32, D);
    b.line(30, 14, 20, 2 + frame * 3, Lc).line(32, 14, 40, 3 + frame * 3, Lc);
  } else if (id === 'worm') {
    b = new Brush(48, 48);
    for (let i = 0; i < 5; i++) { const a = i * 0.9 + frame * 0.3; b.disc(24 + Math.cos(a) * (6 + i * 3), 30 + Math.sin(a) * 6 - i, 7 - i, i % 2 ? D : col); }
    b.disc(24, 16, 11, col).disc(24, 18, 7, '#1a0b14');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.p(24 + Math.cos(a) * 6, 18 + Math.sin(a) * 6, '#fff3c4'); }
    b.disc(17, 10, 2, '#ffd166').disc(31, 10, 2, '#ffd166');
    for (let i = 0; i < 6; i++) b.p(6 + i * 7, 4 + (i % 2) * 3, '#c77dff');
  } else {
    // 널: 깨진 코어 모양의 존재
    b = new Brush(40, 44);
    b.disc(20, 20, 15, '#2b2a48').disc(20, 20, 12, D).disc(20, 20, 9, '#100f1e');
    b.r(19, 6, 2, 28, col).r(6, 19, 28, 2, col);
    b.disc(20, 20, 4, frame ? '#fff' : col).disc(20, 20, 2, '#100f1e');
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.p(20 + Math.cos(a) * 17, 20 + Math.sin(a) * 17, Lc); }
    b.r(14, 36, 12, 2, D).r(17, 38, 6, 4, D);
  }
  return b.outline().shadeBottom(0.3).c;
}

// ---------------- NPC ----------------
function drawNpc(id, frame) {
  const b = new Brush(18, 20);
  const bob = frame;
  switch (id) {
    case 'shift':
      b.r(4, 6 - bob, 10, 9, '#9fb3c8').r(4, 6 - bob, 10, 2, '#cfe0f0').r(6, 9 - bob, 6, 3, '#1b2a3a').p(7, 10 - bob, '#70d6ff').p(10, 10 - bob, '#70d6ff');
      b.r(8, 2 - bob, 2, 4, '#9fb3c8').disc(9, 2 - bob, 1, '#ff4d6d').r(6, 15, 6, 3, '#5a6b7c').r(5, 18, 8, 1, '#3a4b5c');
      break;
    case 'anvil':
      b.r(4, 10, 10, 7, '#8a4a2a').r(4, 15, 10, 2, '#5a3a2a').r(5, 4, 8, 6, SKIN).r(4, 8, 10, 6, '#c08b4a').r(5, 3, 8, 2, '#5a3a2a');
      b.p(7, 6, EYE).p(11, 6, EYE).r(14, 9 + bob, 2, 7, '#7a5a3a').r(13, 8 + bob, 4, 3, '#9aa0a6').r(5, 17, 3, 2, '#3a2a2a').r(10, 17, 3, 2, '#3a2a2a');
      break;
    case 'tangent':
      b.r(5, 9, 8, 9, '#e8e8f0').r(5, 16, 8, 2, '#c0c0d0').r(8, 9, 2, 9, '#c77dff').r(5, 3, 8, 6, SKIN).r(4, 2, 10, 3, '#4a3a6a');
      b.r(6, 5, 3, 2, '#70d6ff').r(9, 5, 3, 2, '#70d6ff').p(8, 5, '#333').r(13, 11 + bob, 3, 4, '#ffd166');
      break;
    case 'register':
      b.ell(9, 13, 6, 5, '#f0a050').ell(9, 7 - bob, 5, 4, '#f0a050').r(4, 2 - bob, 2, 3, '#f0a050').r(12, 2 - bob, 2, 3, '#f0a050');
      b.p(7, 7 - bob, EYE).p(11, 7 - bob, EYE).p(9, 9 - bob, '#ff8fa3').r(4, 12, 10, 2, '#4a3a8a').r(15, 14, 2, 4, '#f0a050');
      break;
    case 'moss':
      b.disc(9, 10 - bob, 4, '#80ed99').disc(9, 10 - bob, 2, '#e8ffe8').p(8, 10 - bob, EYE).p(10, 10 - bob, EYE);
      b.ell(4, 7 - bob, 3, 2, '#c8ffe0').ell(14, 7 - bob, 3, 2, '#c8ffe0');
      break;
    case 'gambler':
      b.r(4, 9, 10, 9, '#3a1d2f').r(4, 9, 10, 1, '#e63946').r(5, 3, 8, 6, '#f1e9ff').r(5, 6, 8, 1, '#1b1424').p(7, 5, '#e63946').p(11, 5, '#e63946');
      b.r(3, 1, 12, 2, '#1b1424').r(6, 0, 6, 1, '#1b1424').r(14, 12 + bob, 3, 3, '#fff').p(15, 13 + bob, '#e63946');
      break;
    case 'echo':
      b.ell(9, 9 - bob, 5, 6, '#bde0fe').r(4, 12 - bob, 10, 5, '#bde0fe');
      for (let i = 0; i < 4; i++) b.r(4 + i * 3, 17 - ((i + bob) % 2), 2, 1, '#bde0fe');
      b.p(7, 8 - bob, '#3a4a6a').p(11, 8 - bob, '#3a4a6a');
      break;
  }
  b.outline();
  if (id === 'echo') { b.x.globalAlpha = 1; }
  return b.c;
}

// ---------------- 소품 ----------------
function drawProp(kind, pal, seed) {
  const r = RNG(seed);
  let b;
  switch (kind) {
    case 'torch': b = new Brush(8, 12); b.r(3, 5, 2, 7, '#6b4a2a').r(2, 4, 4, 2, '#3a2a1a').disc(4, 2, 2, '#ffb45a').p(4, 1, '#fff3c4'); break;
    case 'crystal': {
      b = new Brush(12, 14); const c = pal.accent;
      b.line(6, 1, 6, 12, c).line(5, 3, 5, 12, c).line(7, 3, 7, 12, shade(c, -0.25)).line(3, 6, 3, 12, c).line(2, 8, 2, 12, shade(c, -0.25)).line(9, 5, 9, 12, shade(c, -0.25)).line(10, 7, 10, 12, c);
      b.p(6, 2, '#fff').p(3, 7, '#fff').p(9, 6, '#fff');
      break;
    }
    case 'mushroom': { b = new Brush(12, 12); const c = r.pick(['#ff7b9c', '#ffb45a', '#c77dff', '#5ef2c2']); b.r(5, 6, 2, 5, '#efe6d8').ell(6, 5, 5, 3, c).p(4, 4, '#fff').p(8, 3, '#fff'); break; }
    case 'grass': { b = new Brush(10, 8); const c = pal.moss; for (let i = 0; i < 5; i++) b.line(1 + i * 2, 7, 1 + i * 2 + r.int(-1, 1), 2 + r.int(0, 3), i % 2 ? c : shade(c, 0.25)); return b.c; }
    case 'rock': { b = new Brush(12, 9); b.ell(6, 5, 5, 3, shade(pal.wall, 0.1)).ell(5, 4, 3, 2, shade(pal.wall, 0.3)); break; }
    case 'bones': { b = new Brush(12, 8); b.line(1, 6, 9, 3, '#e8e0d0').disc(1, 6, 1, '#e8e0d0').disc(9, 3, 1, '#e8e0d0').ell(8, 6, 2, 1, '#d8d0c0'); break; }
    case 'barrel': { b = new Brush(12, 14); b.r(2, 2, 8, 11, '#8a5a2a').r(2, 4, 8, 1, '#4a3a2a').r(2, 10, 8, 1, '#4a3a2a').r(2, 2, 8, 1, '#a87a42'); break; }
    case 'chest': { b = new Brush(14, 12); b.r(1, 3, 12, 8, '#8a5a2a').r(1, 3, 12, 2, '#c08b4a').r(1, 6, 12, 1, '#5a3a1a').r(6, 5, 2, 3, '#ffd166'); break; }
    case 'flower': { b = new Brush(8, 8); const c = r.pick(['#ffafcc', '#ffd166', '#bde0fe', '#ff7b9c']); b.line(4, 7, 4, 3, pal.moss).p(3, 2, c).p(5, 2, c).p(4, 1, c).p(4, 3, c).p(4, 2, '#fff3c4'); return b.c; }
    case 'pillar': { b = new Brush(14, 26); b.r(3, 2, 8, 22, shade(pal.wall, 0.15)).r(3, 2, 8, 2, pal.wallTop).r(2, 22, 10, 3, pal.wall).r(5, 6, 1, 14, shade(pal.wall, 0.35)); break; }
    case 'statue': { b = new Brush(16, 24); b.r(3, 18, 10, 5, shade(pal.wall, 0.1)).ell(8, 12, 4, 6, shade(pal.wall, 0.3)).disc(8, 5, 3, shade(pal.wall, 0.35)).p(7, 5, pal.accent).p(9, 5, pal.accent); break; }
    case 'lava': { b = new Brush(12, 6); b.ell(6, 3, 5, 2, '#ff6b3d').p(5, 2, '#ffd166'); return b.c; }
    default: b = new Brush(8, 8); b.disc(4, 4, 3, '#fff');
  }
  return b.outline().c;
}

// ---------------- 아이콘 (카드/HUD용) ----------------
function drawIcon(kind, col) {
  const b = new Brush(14, 14);
  switch (kind) {
    case 'sword': b.line(2, 11, 11, 2, '#d8d8e0').line(3, 11, 12, 2, '#a0a0b0').line(2, 8, 5, 11, '#c08b4a').r(1, 11, 2, 2, '#6b4a2a'); break;
    case 'mage': b.line(3, 12, 9, 4, '#8a6a42').disc(10, 3, 2, col).p(9, 2, '#fff'); break;
    case 'archer': for (let y = 1; y < 13; y++) b.p(Math.round(4 + Math.sin((y / 12) * Math.PI) * 5), y, '#c08b4a'); b.line(4, 1, 4, 12, '#e8e8e8'); break;
    case 'priest': b.line(2, 12, 8, 6, '#9a7a5a').r(7, 2, 5, 6, col).r(7, 2, 5, 1, '#fff3c4'); break;
    case 'head': b.ell(7, 7, 5, 4, col).r(2, 8, 10, 2, shade(col, -0.3)).p(5, 5, '#fff'); break;
    case 'body': b.r(3, 2, 8, 10, col).r(1, 3, 2, 4, shade(col, -0.2)).r(11, 3, 2, 4, shade(col, -0.2)).r(6, 2, 2, 2, '#1b1424'); break;
    case 'feet': b.r(2, 3, 4, 7, col).r(2, 9, 6, 3, shade(col, -0.25)).r(8, 3, 4, 7, col).r(8, 9, 5, 3, shade(col, -0.25)); break;
    case 'relic': b.disc(7, 7, 5, col).disc(7, 7, 3, shade(col, 0.3)).p(5, 5, '#fff').p(6, 4, '#fff'); break;
    case 'potR': case 'potB': case 'potH': {
      const c = kind === 'potR' ? '#ff4d6d' : kind === 'potB' ? '#4cc9f0' : '#ff9f1c';
      b.r(6, 1, 2, 3, '#c0b090').disc(7, 8, 4, '#dfe7ff').disc(7, 9, 3, c).p(5, 7, '#fff'); break;
    }
    case 'bomb': b.disc(7, 8, 4, '#4a4a5a').line(9, 4, 11, 2, '#c08b4a').p(11, 1, '#ffd166').p(5, 6, '#9a9aaa'); break;
    case 'flare': b.r(6, 5, 2, 8, '#e63946').disc(7, 4, 2, '#ffd166').p(7, 3, '#fff'); break;
    case 'vial': b.r(5, 2, 4, 10, '#bde0fe').r(5, 7, 4, 5, '#70d6ff').r(5, 1, 4, 1, '#9aa0a6'); break;
    case 'tonic': b.r(4, 4, 6, 8, '#80ed99').r(5, 2, 4, 2, '#c0b090').p(5, 6, '#fff'); break;
    case 'chip': b.r(3, 3, 8, 8, '#2a2a3a').r(4, 4, 6, 6, '#70d6ff'); for (let i = 0; i < 3; i++) { b.p(2, 4 + i * 3, '#ffd166').p(11, 4 + i * 3, '#ffd166'); } break;
    case 'scroll': b.r(3, 3, 8, 8, '#f1e6c8').r(2, 2, 10, 2, '#c08b4a').r(2, 10, 10, 2, '#c08b4a').line(5, 6, 9, 6, '#a08060').line(5, 8, 8, 8, '#a08060'); break;
    case 'cube': b.r(3, 4, 8, 8, '#c77dff').r(3, 4, 8, 2, '#e0b0ff').p(5, 7, '#fff').p(8, 9, '#fff'); break;
    case 'gold': b.disc(7, 7, 5, '#ffd166').disc(7, 7, 3, '#ffb703').p(5, 5, '#fff'); break;
    default: b.disc(7, 7, 5, col);
  }
  return b.outline().c;
}

// ---------------- 캐시 ----------------
export const SPR = { hero: {}, weapon: {}, enemy: {}, boss: {}, npc: {}, icon: {}, prop: {} };
export function buildSprites(ENEMIES, BOSSES) {
  for (const job of ['sword', 'mage', 'archer', 'priest']) {
    SPR.hero[job] = [0, 1, 2].map((f) => drawHero(job, f));
    SPR.hero[job + '_hurt'] = drawHero(job, 0, true);
    for (let t = 0; t <= 4; t++) SPR.weapon[job + t] = drawWeapon(job, t);
  }
  for (const id in ENEMIES) SPR.enemy[id] = [0, 1].map((f) => drawEnemy(id, ENEMIES[id].col, f));
  for (const id in BOSSES) SPR.boss[id] = [0, 1].map((f) => drawBoss(id, BOSSES[id].col, f));
  for (const id of ['shift', 'anvil', 'tangent', 'register', 'moss', 'gambler', 'echo']) SPR.npc[id] = [0, 1].map((f) => drawNpc(id, f));
}
export function propSprite(kind, pal, seed, key) {
  const k = key || kind + pal.accent + (seed % 4);
  return SPR.prop[k] || (SPR.prop[k] = drawProp(kind, pal, seed % 4 + 1));
}
const iconURL = {};
export function icon(kind, col = '#c77dff') {
  const k = kind + col;
  if (!SPR.icon[k]) SPR.icon[k] = drawIcon(kind, col);
  return SPR.icon[k];
}
export function iconImg(kind, col) {
  const k = kind + col;
  if (!iconURL[k]) iconURL[k] = icon(kind, col).toDataURL();
  const im = new Image(); im.src = iconURL[k]; im.style.cssText = 'width:36px;height:36px;image-rendering:pixelated';
  return im;
}

// 빛 그라디언트 스프라이트 (색상별 캐시)
const lightCache = {};
export function lightSprite(color) {
  if (lightCache[color]) return lightCache[color];
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color); g.addColorStop(0.25, color + 'cc'); g.addColorStop(0.6, color + '44'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (lightCache[color] = c);
}
