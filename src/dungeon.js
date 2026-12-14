// 던전 생성 (시드 기반) + 미리 그려 둔 레벨 캔버스
import { RNG, shade, mixHex } from './util.js';
import { canvas, propSprite } from './sprites.js';
import { PARTS } from './data.js';

export const TS = 16; // 타일 크기(px)
export const FLOOR = 0, WALL = 1, LAVA = 2;

export function generateLevel(seed, part, floor, kind) {
  const r = RNG(seed);
  const pal = PARTS[part - 1].pal;
  let W, H, grid, rooms;
  if (kind === 'hub') ({ W, H, grid, rooms } = hubLayout());
  else if (kind === 'boss') ({ W, H, grid, rooms } = bossLayout(r, part));
  else ({ W, H, grid, rooms } = caveLayout(r, part, floor));

  const lvl = { seed, part, floor, kind, W, H, grid, rooms, pal, props: [], lights: [], spawns: [], events: [], start: null, exit: null };
  const room0 = rooms[0];
  lvl.start = { x: (room0.cx + 0.5) * TS, y: (room0.cy + 0.5) * TS };

  if (kind === 'cave') {
    // 출구 = 시작점에서 가장 먼 방
    const d = bfs(lvl, room0.cx, room0.cy);
    let best = rooms[1] || room0, bd = -1;
    for (const rm of rooms) { const v = d[rm.cy * W + rm.cx]; if (v > bd) { bd = v; best = rm; } }
    lvl.exit = { x: (best.cx + 0.5) * TS, y: (best.cy + 0.5) * TS, room: best };
    // 적 스폰
    for (const rm of rooms) {
      if (rm === room0) continue;
      const n = Math.max(1, Math.round((rm.w * rm.h) / 26) + (part > 2 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        const p = randomFloorIn(lvl, rm, r);
        if (p) lvl.spawns.push(p);
      }
    }
    // 방 이벤트 (NPC)
    const candidates = rooms.filter((rm) => rm !== room0 && rm !== best);
    r.shuffle(candidates);
    lvl.eventRooms = candidates;
  } else if (kind === 'boss') {
    lvl.exit = { x: (W / 2) * TS, y: 4.5 * TS, room: rooms[0] };
    lvl.start = { x: (W / 2) * TS, y: (H - 4) * TS };
    lvl.bossPos = { x: (W / 2) * TS, y: (H / 2 - 2) * TS };
  }
  decorate(lvl, r);
  return lvl;
}

function makeGrid(W, H, v) { return new Uint8Array(W * H).fill(v); }

function caveLayout(r, part, floor) {
  const W = 50 + part * 2 + floor * 2, H = 44 + part * 2;
  const grid = makeGrid(W, H, WALL);
  const rooms = [];
  const tries = 220;
  const want = 9 + part + floor;
  for (let i = 0; i < tries && rooms.length < want; i++) {
    const w = r.int(6, 13), h = r.int(5, 10);
    const x = r.int(2, W - w - 3), y = r.int(3, H - h - 3);
    if (rooms.some((o) => x < o.x + o.w + 2 && x + w + 2 > o.x && y < o.y + o.h + 2 && y + h + 2 > o.y)) continue;
    rooms.push({ x, y, w, h, cx: (x + w / 2) | 0, cy: (y + h / 2) | 0 });
  }
  // 방을 둥글게 파기
  for (const rm of rooms) {
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
      const nx = (x - rm.x - rm.w / 2 + 0.5) / (rm.w / 2), ny = (y - rm.y - rm.h / 2 + 0.5) / (rm.h / 2);
      if (nx * nx + ny * ny < 1.15 + r() * 0.35) grid[y * W + x] = FLOOR;
    }
  }
  // 연결: x 정렬 후 순서대로 + 여분 몇 개
  const sorted = [...rooms].sort((a, b) => a.cx - b.cx);
  const link = (a, b) => {
    let x = a.cx, y = a.cy;
    const wide = r.chance(0.5) ? 2 : 1;
    const carve = (cx, cy) => { for (let dy = 0; dy <= wide; dy++) for (let dx = 0; dx <= wide; dx++) { const X = cx + dx, Y = cy + dy; if (X > 0 && Y > 1 && X < W - 1 && Y < H - 1) grid[Y * W + X] = FLOOR; } };
    const horizFirst = r.chance(0.5);
    while (x !== b.cx || y !== b.cy) {
      if ((horizFirst && x !== b.cx) || y === b.cy) x += Math.sign(b.cx - x); else y += Math.sign(b.cy - y);
      carve(x, y);
      if (r.chance(0.08)) carve(x + r.int(-1, 1), y + r.int(-1, 1));
    }
  };
  for (let i = 1; i < sorted.length; i++) link(sorted[i - 1], sorted[i]);
  for (let i = 0; i < 2 + part; i++) link(r.pick(rooms), r.pick(rooms));
  // 동굴 질감: 셀룰러 오토마타로 가장자리 다듬기
  for (let it = 0; it < 2; it++) {
    const g2 = grid.slice();
    for (let y = 2; y < H - 2; y++) for (let x = 1; x < W - 1; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (grid[(y + dy) * W + x + dx] === WALL) n++;
      const i = y * W + x;
      if (grid[i] === WALL && n <= 3) g2[i] = FLOOR;
      else if (grid[i] === FLOOR && n >= 7) g2[i] = WALL;
    }
    grid.set(g2);
  }
  // 테두리
  for (let x = 0; x < W; x++) { grid[x] = grid[W + x] = grid[(H - 1) * W + x] = WALL; }
  for (let y = 0; y < H; y++) { grid[y * W] = grid[y * W + W - 1] = WALL; }
  // 용암 웅덩이 (PART4)
  if (part === 4) {
    for (const rm of rooms.slice(2)) {
      if (!r.chance(0.5)) continue;
      const cx = rm.cx + r.int(-2, 2), cy = rm.cy + r.int(-1, 1), rad = r.int(1, 2);
      for (let y = -rad; y <= rad; y++) for (let x = -rad - 1; x <= rad + 1; x++) {
        const i = (cy + y) * W + cx + x;
        if (grid[i] === FLOOR && x * x + y * y * 2 <= rad * rad + 1) grid[i] = LAVA;
      }
    }
  }
  // 도달 불가 영역 제거
  const lv = { W, H, grid };
  const d = bfs(lv, rooms[0].cx, rooms[0].cy);
  for (let i = 0; i < W * H; i++) if (grid[i] !== WALL && d[i] < 0) grid[i] = WALL;
  const live = rooms.filter((rm) => d[rm.cy * W + rm.cx] >= 0);
  return { W, H, grid, rooms: live.length ? live : rooms };
}

function bossLayout(r, part) {
  const W = 34, H = 30;
  const grid = makeGrid(W, H, WALL);
  for (let y = 3; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const nx = (x - W / 2 + 0.5) / (W / 2 - 2.5), ny = (y - H / 2) / (H / 2 - 2.5);
    if (nx * nx + ny * ny < 1.05 + r() * 0.08) grid[y * W + x] = FLOOR;
  }
  // 기둥 4개
  for (const [px, py] of [[9, 9], [W - 10, 9], [9, H - 10], [W - 10, H - 10]]) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) grid[(py + y) * W + px + x] = WALL;
  const room = { x: 3, y: 3, w: W - 6, h: H - 6, cx: W / 2, cy: H / 2 };
  return { W, H, grid, rooms: [{ ...room, cx: W / 2, cy: H - 4 }] };
}

function hubLayout() {
  const W = 34, H = 26;
  const grid = makeGrid(W, H, WALL);
  for (let y = 3; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const nx = (x - W / 2 + 0.5) / (W / 2 - 2), ny = (y - H / 2 + 0.5) / (H / 2 - 2);
    if (Math.abs(nx) ** 3 + Math.abs(ny) ** 3 < 1) grid[y * W + x] = FLOOR;
  }
  return { W, H, grid, rooms: [{ x: 2, y: 2, w: W - 4, h: H - 4, cx: W / 2, cy: H - 6 }] };
}

export function bfs(lvl, sx, sy) {
  const { W, H, grid } = lvl;
  const d = new Int16Array(W * H).fill(-1);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  const s = sy * W + sx;
  if (grid[s] === WALL) return d;
  d[s] = 0; q[qt++] = s;
  while (qh < qt) {
    const i = q[qh++], x = i % W, y = (i / W) | 0;
    const nb = [i - 1, i + 1, i - W, i + W];
    if (x === 0) nb[0] = -1; if (x === W - 1) nb[1] = -1;
    for (const j of nb) if (j >= 0 && j < W * H && d[j] < 0 && grid[j] !== WALL) { d[j] = d[i] + 1; q[qt++] = j; }
  }
  return d;
}

function randomFloorIn(lvl, rm, r) {
  for (let t = 0; t < 30; t++) {
    const x = r.int(rm.x, rm.x + rm.w - 1), y = r.int(rm.y, rm.y + rm.h - 1);
    if (lvl.grid[y * lvl.W + x] === FLOOR && isOpen(lvl, x, y)) return { x: (x + 0.5) * TS, y: (y + 0.5) * TS };
  }
  return null;
}
export function isOpen(lvl, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(lvl, x + dx, y + dy) === WALL) return false;
  return true;
}
export const tileAt = (lvl, x, y) => (x < 0 || y < 0 || x >= lvl.W || y >= lvl.H ? WALL : lvl.grid[y * lvl.W + x]);
export const solidAt = (lvl, px, py) => tileAt(lvl, Math.floor(px / TS), Math.floor(py / TS)) === WALL;

// 원형 충돌체 이동 (벽에 미끄러짐)
export function moveCircle(lvl, e, dx, dy, rad) {
  const tryAxis = (nx, ny) => {
    const x0 = Math.floor((nx - rad) / TS), x1 = Math.floor((nx + rad) / TS);
    const y0 = Math.floor((ny - rad) / TS), y1 = Math.floor((ny + rad) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(lvl, tx, ty) !== WALL) continue;
      const cx = Math.max(tx * TS, Math.min(nx, tx * TS + TS)), cy = Math.max(ty * TS, Math.min(ny, ty * TS + TS));
      if ((nx - cx) ** 2 + (ny - cy) ** 2 < rad * rad) return false;
    }
    return true;
  };
  let hit = false;
  if (dx) { if (tryAxis(e.x + dx, e.y)) e.x += dx; else hit = true; }
  if (dy) { if (tryAxis(e.x, e.y + dy)) e.y += dy; else hit = true; }
  return hit;
}

// 시야 판정 (벽 가림)
export function los(lvl, ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) { const t = i / n; if (solidAt(lvl, ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
  return true;
}

// ---------------- 장식 ----------------
function decorate(lvl, r) {
  const { W, H, grid, pal, part, kind } = lvl;
  const at = (x, y) => tileAt(lvl, x, y);
  let lastTorch = -99;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = at(x, y);
    // 벽 횃불: 아래가 바닥인 벽면
    if (t === WALL && at(x, y + 1) === FLOOR && at(x, y + 2) === FLOOR) {
      if ((x + y * 7) % 5 === 0 && r.chance(kind === 'hub' ? 0.6 : 0.35) && Math.abs(x - lastTorch) > 2) {
        lvl.props.push({ kind: 'torch', x: (x + 0.5) * TS, y: (y + 1) * TS + 2, wall: true });
        lvl.lights.push({ x: (x + 0.5) * TS, y: (y + 1) * TS + 6, r: 70, col: pal.light, flick: r() * 10, i: 1 });
        lastTorch = x;
      }
    }
    if (t !== FLOOR) continue;
    const nearWall = at(x - 1, y) === WALL || at(x + 1, y) === WALL || at(x, y - 1) === WALL || at(x, y + 1) === WALL;
    const px = (x + r.range(0.2, 0.8)) * TS, py = (y + r.range(0.3, 0.9)) * TS;
    if (nearWall && r.chance(0.05)) {
      lvl.props.push({ kind: 'crystal', x: px, y: py, solid: false });
      lvl.lights.push({ x: px, y: py - 4, r: 40, col: pal.accent, flick: r() * 10, i: 0.7, pulse: true });
    } else if (r.chance(part === 3 ? 0.04 : 0.09)) lvl.props.push({ kind: part === 3 ? 'rock' : 'grass', x: px, y: py });
    else if (r.chance(0.025)) {
      const k = part === 2 ? 'mushroom' : part === 1 ? r.pick(['flower', 'bones', 'mushroom']) : part === 3 ? r.pick(['bones', 'rock']) : r.pick(['bones', 'rock']);
      lvl.props.push({ kind: k, x: px, y: py });
      if (k === 'mushroom') lvl.lights.push({ x: px, y: py - 3, r: 26, col: '#ff7bd8', flick: 0, i: 0.5, pulse: true });
    } else if (nearWall && r.chance(0.015) && kind === 'cave') lvl.props.push({ kind: 'barrel', x: px, y: py });
  }
  if (part === 4) for (let i = 0; i < W * H; i++) if (grid[i] === LAVA && r.chance(0.35)) lvl.lights.push({ x: ((i % W) + 0.5) * TS, y: (((i / W) | 0) + 0.5) * TS, r: 46, col: '#ff6b3d', flick: r() * 10, i: 0.8 });
  // 보스방: 기둥 횃불
  if (kind === 'boss') {
    for (const [px, py] of [[10, 10], [W - 9, 10], [10, H - 9], [W - 9, H - 9]]) lvl.lights.push({ x: px * TS, y: py * TS, r: 90, col: pal.light, flick: r() * 10, i: 1.1 });
  }
  lvl.props.sort((a, b) => a.y - b.y);
}

// ---------------- 레벨 그림 미리 그리기 ----------------
export function renderLevel(lvl) {
  const { W, H, grid, pal, seed } = lvl;
  const [c, x] = canvas(W * TS, H * TS + 8);
  const r = RNG(seed ^ 0x9e37);
  const at = (tx, ty) => tileAt(lvl, tx, ty);
  // 바닥
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const t = grid[ty * W + tx];
    if (t === WALL) continue;
    const X = tx * TS, Y = ty * TS;
    if (t === LAVA) {
      x.fillStyle = '#7a1d10'; x.fillRect(X, Y, TS, TS);
      for (let i = 0; i < 10; i++) { x.fillStyle = r.pick(['#ff6b3d', '#ff9f1c', '#c2361a']); x.fillRect(X + r.int(0, 14), Y + r.int(0, 14), r.int(1, 3), r.int(1, 2)); }
      continue;
    }
    const base = pal.floor[(r() * 3) | 0];
    x.fillStyle = base; x.fillRect(X, Y, TS, TS);
    // 돌 타일 / 흙 질감
    if (lvl.kind !== 'cave' || ((tx * 7 + ty * 13) % 11 === 0 && r.chance(0.5))) {
      x.fillStyle = shade(base, 0.08); x.fillRect(X + 1, Y + 1, TS - 2, TS - 2);
      x.fillStyle = shade(base, -0.25); x.fillRect(X, Y + TS - 1, TS, 1); x.fillRect(X + TS - 1, Y, 1, TS);
    }
    for (let i = 0; i < 6; i++) { x.fillStyle = r.chance(0.5) ? shade(base, -0.2) : shade(base, 0.12); x.fillRect(X + r.int(0, 15), Y + r.int(0, 15), 1, 1); }
    if (r.chance(0.12)) { x.fillStyle = pal.moss + '66'; x.fillRect(X + r.int(0, 10), Y + r.int(0, 10), r.int(3, 6), r.int(2, 4)); }
  }
  // 벽 그림자 (바닥 위)
  x.fillStyle = 'rgba(0,0,0,0.35)';
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) if (grid[ty * W + tx] !== WALL && at(tx, ty - 1) === WALL) x.fillRect(tx * TS, ty * TS, TS, 6);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) if (grid[ty * W + tx] !== WALL && at(tx - 1, ty) === WALL) x.fillRect(tx * TS, ty * TS, 3, TS);
  // 벽: 윗면(암석) + 앞면(절벽). 윗면은 10px 위로 올려 높이감을 준다
  const LIFT = 10, FH = 10;
  const front = pal.wall, edge = pal.wallTop;
  const deepCol = shade(pal.wallDark, -0.55);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (grid[ty * W + tx] !== WALL) continue;
    const X = tx * TS, Y = ty * TS - LIFT;
    // 벽에서 바닥까지 거리: 깊은 암반일수록 어둡게
    let near = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(tx + dx, ty + dy) !== WALL) near++;
    const base = near === 0 ? deepCol : shade(pal.wallDark, -0.1 + Math.min(0.15, near * 0.02));
    x.fillStyle = base; x.fillRect(X, Y, TS, TS);
    if (near > 0) {
      for (let i = 0; i < 4; i++) { x.fillStyle = shade(base, 0.18 + r() * 0.12); x.fillRect(X + r.int(0, 12), Y + r.int(0, 12), r.int(2, 5), r.int(2, 4)); }
      for (let i = 0; i < 3; i++) { x.fillStyle = shade(base, -0.35); x.fillRect(X + r.int(0, 14), Y + r.int(0, 14), r.int(1, 3), 1); }
    } else if (r.chance(0.15)) { x.fillStyle = shade(base, 0.25); x.fillRect(X + r.int(2, 12), Y + r.int(2, 12), 2, 2); }
    // 가장자리 테두리 (밝은 윤곽)
    x.fillStyle = edge;
    const n = at(tx, ty - 1) !== WALL, s = at(tx, ty + 1) !== WALL, w = at(tx - 1, ty) !== WALL, e = at(tx + 1, ty) !== WALL;
    if (n) { x.fillRect(X, Y, TS, 2); x.fillStyle = shade(edge, -0.3); x.fillRect(X, Y + 2, TS, 1); x.fillStyle = edge; }
    if (w) x.fillRect(X, Y, 2, TS);
    if (e) x.fillRect(X + TS - 2, Y, 2, TS);
    if (s) { x.fillStyle = shade(edge, 0.15); x.fillRect(X, Y + TS - 2, TS, 2); }
    // 앞면 (절벽)
    if (s) {
      const fy = Y + TS;
      const g = x.createLinearGradient(0, fy, 0, fy + FH);
      g.addColorStop(0, shade(front, 0.1)); g.addColorStop(1, shade(front, -0.45));
      x.fillStyle = g; x.fillRect(X, fy, TS, FH);
      for (let i = 0; i < 4; i++) { x.fillStyle = shade(front, -0.3); x.fillRect(X + r.int(0, 14), fy + r.int(1, FH - 2), r.int(1, 3), r.int(1, 3)); }
      for (let i = 0; i < 2; i++) { x.fillStyle = shade(front, 0.25); x.fillRect(X + r.int(0, 14), fy + r.int(1, 5), r.int(2, 4), 1); }
      if (w) { x.fillStyle = shade(front, -0.25); x.fillRect(X, fy, 1, FH); }
      if (e) { x.fillStyle = shade(front, -0.25); x.fillRect(X + TS - 1, fy, 1, FH); }
      if (r.chance(0.35)) { x.fillStyle = pal.moss; const mx = X + r.int(0, 11); x.fillRect(mx, fy, r.int(3, 5), 2); x.fillRect(mx + 1, fy + 2, 1, r.int(1, 4)); }
    }
  }
  // 고정 소품은 레벨 그림에 굽기 (횃불 제외)
  for (const p of lvl.props) {
    if (p.kind === 'torch') continue;
    const s = propSprite(p.kind, pal, (p.x * 7 + p.y * 3) | 0);
    x.drawImage(s, Math.round(p.x - s.width / 2), Math.round(p.y - s.height));
  }
  lvl.canvas = c;
  // 미니맵 원본
  const [m, mx] = canvas(W, H);
  const id = mx.createImageData(W, H);
  const fc = hexRGB(mixHex(pal.floor[0], '#ffffff', 0.25)), wc = hexRGB(pal.wallDark), lc = [255, 107, 61];
  for (let i = 0; i < W * H; i++) { const col = grid[i] === WALL ? wc : grid[i] === LAVA ? lc : fc; id.data.set([col[0], col[1], col[2], grid[i] === WALL ? 120 : 255], i * 4); }
  mx.putImageData(id, 0, 0);
  lvl.mini = m;
  lvl.seen = new Uint8Array(W * H);
  return c;
}
function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
