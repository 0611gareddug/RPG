// 게임 시뮬레이션: 싱글에서는 내 기기, 멀티에서는 방장 기기에서만 돌아간다.
import { JOBS, SKILLS, WEAPONS, ARMORS, ARMOR_SETS, ARMOR_AFFIX, RELICS, CONSUMABLES, ENEMIES, BOSSES, BOSS_BY_PART, PARTS, BASE_SKILL_POOL, RARITY, LINES } from './data.js';
import { generateLevel, moveCircle, tileAt, TS, WALL, LAVA, los, bfs } from './dungeon.js';
import { RNG, TAU, clamp, dist2, angTo, angDiff, rand } from './util.js';

const KO = (o) => o;
let NID = 1;
const nid = () => NID++;

export function makeInput() {
  return { mx: 0, my: 0, ax: 0, ay: 0, atk: false, acts: [], x: 0, y: 0 };
}

// ---------------- 플레이어 ----------------
export function newPlayer(id, name, job, meta) {
  const J = JOBS[job];
  const p = {
    id, name, job, meta, x: 0, y: 0, r: 5, face: 1, aim: 0, aimX: 0, aimY: 0,
    hp: J.hp, maxhp: J.hp, mp: J.mp, maxmp: J.mp, ult: 0, shield: 0,
    dashCd: 0, dashCharges: 1, dashT: 0, dashVX: 0, dashVY: 0, invuln: 0, guardT: 0,
    gold: 0, shards: 0, weapon: { id: 'w_' + (job === 'archer' ? 'arch' : job === 'priest' ? 'pri' : job) + '0', up: 0 },
    armor: { head: null, body: null, feet: null }, relics: {},
    skills: [{ id: J.start, lv: 1, cd: 0 }, null, null, null], items: [null, null],
    buffs: {}, down: false, reviveT: 0, unhitT: 0, comboN: 0, comboT: 0, comboStacks: 0, atkCd: 0, chargeT: 0, charging: false,
    plusHits: 0, killCount: 0, freeSkill: false, primeN: 0, emblemUsed: false, bonusMaxHp: 0,
    channel: null, spin: 0, moving: false, hurtT: 0,
    stats: { kills: 0, maxHit: 0, dmg: 0 },
  };
  // 시작 물품 (허브 상점에서 산 것) + 영구 강화 시작 포션
  const tree = meta?.tree || {};
  if (tree.pot) addItem(p, 'c_red', tree.pot);
  if (meta?.starters) for (const k in meta.starters) if (meta.starters[k] > 0) addItem(p, k, meta.starters[k]);
  recalc(p, true);
  return p;
}

function addItem(p, id, n = 1) {
  for (const it of p.items) if (it && it.id === id) { it.n = Math.min(5, it.n + n); return true; }
  for (let i = 0; i < 2; i++) if (!p.items[i]) { p.items[i] = { id, n: Math.min(5, n) }; return true; }
  return false;
}

export function weaponTier(p) { return WEAPONS[p.weapon.id].tier; }
export function weaponTrait(p) { return WEAPONS[p.weapon.id].trait; }
function setCount(p, set) { let n = 0; for (const s of ['head', 'body', 'feet']) if (p.armor[s] && ARMORS[p.armor[s].id].set === set) n++; return n; }
export const relic = (p, id) => p.relics[id] || 0;

export function recalc(p, fill) {
  const J = JOBS[p.job], t = p.meta?.tree || {};
  let hp = J.hp + (t.hp || 0) * 8 + relic(p, 'r_ring') * 20 + p.bonusMaxHp;
  let mp = J.mp + (t.mp || 0) * 10 - (relic(p, 'r_oc') ? 30 : 0);
  let def = (t.def || 0) * 2, crit = 0.05 + (t.crit || 0) * 0.03 + relic(p, 'r_dice') * 0.07;
  let spd = 1, cdr = relic(p, 'r_glass') ? 0.12 : 0, mreg = 4 + (t.mreg || 0) * 0.5, light = 1 + relic(p, 'r_lantern') * 0.3, sdmg = 1 + (relic(p, 'r_oc') ? 0.35 : 0), dashcd = 0;
  for (const s of ['head', 'body', 'feet']) {
    const a = p.armor[s]; if (!a) continue;
    const A = ARMORS[a.id]; def += A.def;
    const b = A.bonus || {};
    if (b.light) light += b.light; if (b.spd) spd += b.spd; if (b.mreg) mreg *= 1 + b.mreg; if (b.crit) crit += b.crit; if (b.sdmg) sdmg += b.sdmg; if (b.dashcd) dashcd += b.dashcd;
    for (const af of a.affix || []) { const AF = ARMOR_AFFIX[af]; if (AF.k === 'hp') hp += AF.v; if (AF.k === 'mp') mp += AF.v; if (AF.k === 'crit') crit += AF.v; if (AF.k === 'spd') spd += AF.v; if (AF.k === 'cdr') cdr += AF.v; }
  }
  if (weaponTrait(p) === 'bright') light += 0.3;
  if (p.buffs.speed > 0) spd += 0.3;
  const ohp = p.maxhp, omp = p.maxmp;
  p.maxhp = Math.round(hp); p.maxmp = Math.max(20, Math.round(mp));
  if (fill) { p.hp = p.maxhp; p.mp = p.maxmp; }
  else { p.hp = Math.min(p.maxhp, p.hp + Math.max(0, p.maxhp - ohp)); p.mp = Math.min(p.maxmp, p.mp + Math.max(0, p.maxmp - omp)); }
  p.def = def; p.crit = Math.min(0.8, crit); p.spdMul = spd; p.cdr = Math.min(0.5, cdr); p.mreg = mreg; p.light = light; p.sdmg = sdmg;
  p.dashMax = relic(p, 'r_twin') ? 2 : 1; p.dashCdMax = 1.2 * (1 - dashcd);
  p.sets = { miner: setCount(p, 'miner') >= 3, ranger: setCount(p, 'ranger') >= 3, frost: setCount(p, 'frost') >= 3, void: setCount(p, 'void') >= 3 };
}

export function power(p) {
  const W = WEAPONS[p.weapon.id];
  let v = W.atk * (1 + 0.1 * p.weapon.up) * (1 + ((p.meta?.tree?.atk) || 0) * 0.04);
  if (relic(p, 'r_cannon')) v *= 1.5;
  if (relic(p, 'r_berserk') && p.hp < p.maxhp * 0.5) v *= 1.25;
  if (W.trait === 'combo') v *= 1 + Math.min(0.4, p.comboStacks * 0.02);
  return v;
}

// 플레이어 이동 (클라이언트 예측에도 사용)
export function stepMovement(lvl, p, inp, dt) {
  if (p.down) return;
  if (p.dashT > 0) {
    p.dashT -= dt;
    moveCircle(lvl, p, p.dashVX * dt, p.dashVY * dt, p.r);
    return;
  }
  let mx = inp.mx, my = inp.my;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  let spd = JOBS[p.job].speed * (p.spdMul || 1);
  if (p.charging) spd *= 0.55;
  if (p.channel) spd *= 0.35;
  if (p.zoneMul) spd *= p.zoneMul;
  moveCircle(lvl, p, mx * spd * dt, my * spd * dt, p.r);
  p.moving = m > 0.1;
  if (Math.abs(inp.ax - p.x) > 1) p.face = inp.ax < p.x ? -1 : 1;
}
export function startDash(p, inp) {
  let dx = inp.mx, dy = inp.my;
  if (Math.hypot(dx, dy) < 0.1) { const a = Math.atan2(inp.ay - p.y, inp.ax - p.x); dx = Math.cos(a); dy = Math.sin(a); }
  const m = Math.hypot(dx, dy) || 1;
  p.dashT = 0.16; p.dashVX = (dx / m) * 300; p.dashVY = (dy / m) * 300;
}

// ================================================================
export class Sim {
  constructor() {
    this.players = new Map();
    this.enemies = []; this.projs = []; this.areas = []; this.pickups = []; this.npcs = []; this.timers = [];
    this.events = [];
    this.time = 0; this.lvl = null; this.part = 1; this.floor = 1; this.kind = 'cave';
    this.phase = 'play'; this.rewards = new Map(); this.adv = false; this.multi = false;
    this.runSeed = (Math.random() * 1e9) | 0; this.runTime = 0;
    this.flow = null; this.flowT = 0; this.boss = null; this.cleared = false; this.portal = null; this.flags = {};
  }
  ev(e) { this.events.push(e); }
  toast(text, c, pid, big) { this.ev({ t: 'toast', text, c, pid, big }); }

  // ---------- 런 시작 ----------
  startRun(list, adv) {
    this.adv = !!adv;
    this.players.clear();
    for (const it of list) this.players.set(it.id, newPlayer(it.id, it.name, it.job, it.meta));
    this.multi = list.length > 1;
    this.runTime = 0; this.flags = { echo: {} };
    this.loadFloor(1, 1);
  }
  startHub(id, job, meta) {
    this.players.clear();
    this.players.set(id, newPlayer(id, '', job, meta));
    this.loadLevel(generateLevel(1234, 1, 0, 'hub'));
    this.kind = 'hub';
  }
  loadFloor(part, floor) {
    this.part = part; this.floor = floor;
    const kind = floor === 4 || part === 5 ? 'boss' : 'cave';
    const seed = (this.runSeed + part * 1000 + floor * 37) >>> 0;
    this.loadLevel(generateLevel(seed, part, floor, kind));
    this.kind = kind;
    this.ev({ t: 'level', seed, part, floor, kind });
    if (kind === 'cave') this.populate();
    else this.timers.push({ at: this.time + 1.4, fn: () => this.spawnBoss() });
    const C = PARTS[part - 1].concept;
    if (floor === 1 || kind === 'boss') this.toast(part === 5 ? C : { ko: `PART${part} · ${C.ko}`, en: `PART${part} · ${C.en}` }, '#c77dff', null, true);
  }
  loadLevel(lvl) {
    this.lvl = lvl; this.enemies = []; this.projs = []; this.areas = []; this.pickups = []; this.npcs = []; this.timers = [];
    this.boss = null; this.cleared = false; this.portal = null; this.phase = 'play'; this.rewards.clear();
    let i = 0;
    for (const p of this.players.values()) {
      p.x = lvl.start.x + (i % 2) * 14 - 7; p.y = lvl.start.y + ((i / 2) | 0) * 14; i++;
      p.dashT = 0; p.channel = null; p.charging = false;
      if (p.down) { p.down = false; p.hp = Math.round(p.maxhp * 0.3); }
    }
    this.flow = null;
  }

  // ---------- 적 배치 ----------
  populate() {
    const r = RNG(this.lvl.seed ^ 0x51ab);
    const pool = Object.keys(ENEMIES).filter((k) => ENEMIES[k].part === this.part && !ENEMIES[k].noDrop);
    const prev = this.part > 1 ? Object.keys(ENEMIES).filter((k) => ENEMIES[k].part === this.part - 1 && !ENEMIES[k].noDrop) : [];
    for (const s of this.lvl.spawns) {
      let type = r.chance(0.18) && prev.length ? r.pick(prev) : r.pick(pool);
      if (type === 'mimic' && r.chance(0.5)) type = 'wailer';
      this.spawnEnemy(type, s.x, s.y, r.chance(0.05 + this.floor * 0.01));
    }
    // 방 이벤트 NPC
    const rooms = this.lvl.eventRooms || [];
    const place = (npc, extra) => { const rm = rooms.shift(); if (!rm) return; this.npcs.push({ id: nid(), npc, x: (rm.cx + 0.5) * TS, y: (rm.cy + 0.5) * TS, ...extra }); };
    const anyMeta = [...this.players.values()][0].meta || {};
    if (this.part === 1 && this.floor === 2 && !anyMeta.flags?.anvil) place('anvil', { rescue: true });
    if (this.floor >= 2) {
      const opts = ['shop', 'rest'];
      if (this.part >= 2) opts.push('gambler');
      if (anyMeta.flags?.anvil) opts.push('anvil');
      const pick = opts[(r() * opts.length) | 0];
      place(pick === 'shop' ? 'register' : pick === 'rest' ? 'moss' : pick, pick === 'shop' ? { stock: this.makeStock(r) } : {});
      if (this.floor === 3 && r.chance(0.6)) place(opts.filter((o) => o !== pick)[0] === 'shop' ? 'register' : 'moss', { stock: this.makeStock(r) });
    }
    if (this.floor === 3) place('echo', { part: this.part });
  }
  makeStock(r) {
    const cons = Object.keys(CONSUMABLES).filter((k) => !CONSUMABLES[k].minPart || CONSUMABLES[k].minPart <= this.part);
    const st = [];
    for (let i = 0; i < 3; i++) { const id = r.pick(cons); st.push({ kind: 'cons', ref: id, price: CONSUMABLES[id].price, sold: false }); }
    const rl = this.rollRelic(r, 0);
    st.push({ kind: 'relic', ref: rl, price: [90, 150, 0, 260][RELICS[rl].r], sold: false });
    st.push({ kind: 'skill', ref: r.pick(this.skillPool(null)), price: 70 + this.part * 15, sold: false });
    return st;
  }

  spawnEnemy(type, x, y, elite, extra) {
    const E = ENEMIES[type];
    const hpMul = (1 + (this.floor - 1) * 0.15) * (this.adv ? 1.6 : 1) * (1 + (this.players.size - 1) * 0.6) * (elite ? 3 : 1);
    const e = {
      id: nid(), type, x, y, vx: 0, vy: 0, r: E.r * (elite ? 1.3 : 1), hp: E.hp * hpMul, maxhp: E.hp * hpMul,
      dmg: E.dmg * (this.adv ? 1.3 : 1) * (elite ? 1.3 : 1), spd: E.spd, ai: E.ai, atk: E.atk, fly: !!E.fly, elite: !!elite,
      t: rand() * 2, cd: 1 + rand() * 1.5, st: 'idle', aggro: false, slow: 0, root: 0, freeze: 0, stun: 0, curse: 0, mark: 0, burn: 0, poison: 0, frostN: 0,
      shield: 0, scale: 1, hitF: 0, tscale: 1, face: 1, hidden: E.ai === 'burrow', seq: 0, buff: 0, kbx: 0, kby: 0, contactCd: 0, ...extra,
    };
    this.enemies.push(e);
    return e;
  }

  spawnBoss() {
    const id = BOSS_BY_PART[this.part];
    const B = BOSSES[id];
    const mul = (this.adv ? 1.6 : 1) * (1 + (this.players.size - 1) * 0.6);
    const pos = this.lvl.bossPos;
    const b = this.spawnEnemy('slime', pos.x, pos.y, false, {
      boss: id, type: 'boss', r: B.r, hp: B.hp * mul, maxhp: B.hp * mul, dmg: B.dmg * (this.adv ? 1.3 : 1), spd: 38, ai: 'boss', atk: 'boss', phase: 1, pat: 0, patT: 2, sym: null, aggro: true, hidden: false,
    });
    this.boss = b;
    this.ev({ t: 'boss', id, name: B.name, line: B.line });
    this.ev({ t: 'shake', p: 8 }); this.ev({ t: 'sfx', s: 'boss' });
    return b;
  }

  // ---------- 스킬·보상 풀 ----------
  skillPool(p) {
    const unl = new Set(BASE_SKILL_POOL);
    for (const pl of p ? [p] : this.players.values()) for (const s of pl.meta?.unlocked || []) unl.add(s);
    const bonus = rand() < 0.05 ? 1 : 0;
    return [...unl].filter((s) => SKILLS[s] && SKILLS[s].part <= Math.min(4, this.part) + bonus);
  }
  rollRelic(r, bonus) {
    const roll = r() + bonus;
    const rar = roll > 0.93 ? 3 : roll > 0.6 ? 1 : 0;
    const ids = Object.keys(RELICS).filter((k) => RELICS[k].r === rar);
    return ids[(r() * ids.length) | 0];
  }
  rollArmor(r) {
    const parts = Math.min(4, this.part);
    const set = Object.keys(ARMOR_SETS).filter((s) => ARMOR_SETS[s].part <= parts && ARMOR_SETS[s].part >= parts - 1);
    const s = set[(r() * set.length) | 0];
    const ids = Object.keys(ARMORS).filter((k) => ARMORS[k].set === s);
    const id = ids[(r() * ids.length) | 0];
    const q = r() < 0.12 ? 2 : r() < 0.35 ? 1 : 0;
    const affix = []; while (affix.length < q) { const a = (r() * ARMOR_AFFIX.length) | 0; if (!affix.includes(a)) affix.push(a); }
    return { id, affix };
  }
  rollWeapon(r, job, bonus) {
    const tier = clamp(Math.round(this.part - 0.3 + r() * 0.8 + bonus), 1, this.part >= 4 && bonus > 0 ? 4 : 3);
    const pre = { sword: 'w_sword', mage: 'w_mage', archer: 'w_arch', priest: 'w_pri' }[job];
    return pre + tier;
  }
  makeRewards(p, bossBonus) {
    const r = RNG((Math.random() * 1e9) | 0);
    const n = p.meta?.tree?.pick ? 4 : 3;
    const out = [];
    const kinds = ['skill', 'skill', 'weapon', 'armor', 'relic', 'relic', 'cons', 'gold'];
    const pool = this.skillPool(p);
    let guard = 0;
    while (out.length < n && guard++ < 50) {
      const k = kinds[(r() * kinds.length) | 0];
      let o;
      if (k === 'skill') o = { kind: 'skill', ref: pool[(r() * pool.length) | 0] };
      else if (k === 'weapon') { const w = this.rollWeapon(r, p.job, bossBonus ? 1 : 0); if (WEAPONS[w].tier <= weaponTier(p)) continue; o = { kind: 'weapon', ref: w }; }
      else if (k === 'armor') { const a = this.rollArmor(r); o = { kind: 'armor', ref: a.id, affix: a.affix }; }
      else if (k === 'relic') o = { kind: 'relic', ref: this.rollRelic(r, bossBonus ? 0.35 : 0) };
      else if (k === 'cons') { const ks = Object.keys(CONSUMABLES).filter((c) => !CONSUMABLES[c].minPart || CONSUMABLES[c].minPart <= this.part); o = { kind: 'cons', ref: ks[(r() * ks.length) | 0], n: 2 }; }
      else o = { kind: 'gold', n: 40 + this.part * 25 };
      if (out.some((x) => x.kind === o.kind && x.ref === o.ref)) continue;
      out.push(o);
    }
    return out;
  }

  // 아이템 적용 (보상·상점·줍기 공용). slot: 스킬 교체 칸
  grant(p, o, slot) {
    if (o.kind === 'skill' && !SKILLS[o.ref]) return false;
    if (o.kind === 'skill') {
      const have = p.skills.findIndex((s) => s && s.id === o.ref);
      if (have >= 0) { const s = p.skills[have]; s.lv = Math.min(3, s.lv + 1); this.toast(SKILLS[o.ref].sym + ' Lv' + s.lv, SKILLS[o.ref].color, p.id); }
      else {
        let i = slot != null ? slot : p.skills.findIndex((s) => !s);
        if (i < 0) return false;
        p.skills[i] = { id: o.ref, lv: 1, cd: 0 };
      }
    } else if (o.kind === 'weapon') { if (WEAPONS[o.ref].job !== p.job) { this.toast('wrong_job', '#ff4d6d', p.id); return false; } p.weapon = { id: o.ref, up: 0 }; }
    else if (o.kind === 'armor') { p.armor[ARMORS[o.ref].slot] = { id: o.ref, affix: o.affix || [] }; }
    else if (o.kind === 'relic') { p.relics[o.ref] = (p.relics[o.ref] || 0) + 1; }
    else if (o.kind === 'cons') { if (!addItem(p, o.ref, o.n || 1)) return false; }
    else if (o.kind === 'gold') { p.gold += o.n; }
    recalc(p);
    this.ev({ t: 'sfx', s: 'pickup', pid: p.id });
    return true;
  }

  // ---------- 명령 (UI 동작: 보상 선택, 상점 등) ----------
  command(pid, c) {
    const p = this.players.get(pid); if (!p) return;
    if (c.cmd === 'reward') {
      const opts = this.rewards.get(pid); if (!opts || opts.done) return;
      if (c.reroll) { const it = p.items.find((x) => x && x.id === 'c_reroll'); if (!it) return; this.useItemSlot(p, p.items.indexOf(it), true); this.rewards.set(pid, { list: this.makeRewards(p, this.kind === 'boss') }); this.ev({ t: 'rewards', pid, list: this.rewards.get(pid).list }); return; }
      if (c.idx >= 0) { const o = opts.list[c.idx]; if (o) this.grant(p, o, c.slot); }
      else p.gold += 30;
      opts.done = true;
      this.checkRewardsDone();
    } else if (c.cmd === 'buy') {
      const n = this.npcs.find((x) => x.id === c.npc); if (!n || !n.stock) return;
      const it = n.stock[c.idx]; if (!it || it.sold) return;
      if (p.gold < it.price) { this.toast('no_gold', '#ff4d6d', pid); return; }
      const o = { kind: it.kind, ref: it.ref, n: 1 };
      if (!this.grant(p, o, c.slot)) return;
      p.gold -= it.price; it.sold = true;
      this.ev({ t: 'shop', pid, npc: n.id, stock: n.stock });
    } else if (c.cmd === 'rest') {
      const n = this.npcs.find((x) => x.id === c.npc); if (!n || n.used?.[pid]) return;
      n.used = n.used || {}; n.used[pid] = 1;
      if (c.opt === 0) { this.heal(p, p.maxhp * 0.6); } else { p.bonusMaxHp += 15; recalc(p); p.hp += 15; }
      this.ev({ t: 'sfx', s: 'heal', pid });
    } else if (c.cmd === 'gamble') {
      const n = this.npcs.find((x) => x.id === c.npc); if (!n) return;
      if (c.opt === 0) { if (p.gold < 80) { this.toast('no_gold', '#ff4d6d', pid); return; } p.gold -= 80; }
      else { if (p.hp <= p.maxhp * 0.26) return; p.hp -= p.maxhp * 0.25; }
      if (rand() < 0.45) { const id = this.rollRelic(rand, 0.15); this.grant(p, { kind: 'relic', ref: id }); this.ev({ t: 'gamble', pid, win: id }); }
      else this.ev({ t: 'gamble', pid, win: null });
    } else if (c.cmd === 'upgrade') {
      const cost = [60, 110, 170][p.weapon.up];
      if (cost == null) return;
      if (p.gold < cost) { this.toast('no_gold', '#ff4d6d', pid); return; }
      p.gold -= cost; p.weapon.up++;
      this.ev({ t: 'sfx', s: 'anvil', pid }); this.ev({ t: 'shake', p: 4, pid });
      this.toast(LINES.anvil_up, '#ff9f1c', pid);
    } else if (c.cmd === 'rescue') {
      const n = this.npcs.find((x) => x.id === c.npc); if (!n) return;
      this.npcs.splice(this.npcs.indexOf(n), 1);
      this.ev({ t: 'rescued', npc: n.npc });
    } else if (c.cmd === 'take') {
      const k = this.pickups.find((x) => x.id === c.id); if (!k || dist2(k.x, k.y, p.x, p.y) > 30 * 30) return;
      if (!this.grant(p, k.o, c.slot)) return;
      this.pickups.splice(this.pickups.indexOf(k), 1);
    }
  }
  checkRewardsDone() {
    for (const p of this.players.values()) { const r = this.rewards.get(p.id); if (r && !r.done) return; }
    this.rewards.clear();
    this.nextFloor();
  }
  nextFloor() {
    let { part, floor } = this;
    if (part === 5) return;
    if (floor === 4) { part++; floor = 1; if (part === 5) floor = 1; } else floor++;
    if (part === 5) { this.loadFloor(5, 1); return; }
    this.loadFloor(part, floor);
  }

  // ================= 업데이트 =================
  update(dt, inputs, remoteIds) {
    this.time += dt; this.runTime += dt;
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= this.time);
      if (due.length) { this.timers = this.timers.filter((t) => t.at > this.time); for (const t of due) t.fn(); }
    }
    if (this.phase !== 'play') return;
    // 흐름장 (적 길찾기)
    this.flowT -= dt;
    if (this.flowT <= 0 && this.kind !== 'hub') { this.buildFlow(); this.flowT = 0.35; }

    for (const p of this.players.values()) this.updatePlayer(p, inputs.get(p.id) || makeInput(), dt, remoteIds && remoteIds.has(p.id));
    this.updateEnemies(dt);
    this.updateProjs(dt);
    this.updateAreas(dt);
    this.updatePickups(dt);
    this.checkFloor();
  }

  buildFlow() {
    const lvl = this.lvl, W = lvl.W, H = lvl.H;
    const d = this.flow && this.flow.length === W * H ? this.flow : new Int16Array(W * H);
    d.fill(-1);
    const q = new Int32Array(W * H); let qh = 0, qt = 0;
    for (const p of this.players.values()) {
      if (p.down || p.buffs.smoke > 0) continue;
      const i = Math.floor(p.y / TS) * W + Math.floor(p.x / TS);
      if (i >= 0 && i < W * H && d[i] < 0) { d[i] = 0; q[qt++] = i; }
    }
    while (qh < qt) {
      const i = q[qh++]; if (d[i] > 60) continue;
      const x = i % W;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const j of nb) if (j >= 0 && j < W * H && d[j] < 0 && lvl.grid[j] !== WALL) { d[j] = d[i] + 1; q[qt++] = j; }
    }
    this.flow = d;
  }

  // ---------- 플레이어 ----------
  updatePlayer(p, inp, dt, remote) {
    p.wt = weaponTier(p); p.chargeMax = weaponTrait(p) === 'quick' ? 0.64 : 0.8; p.spinning = p.channel?.kind === 'storm';
    // 버프 타이머
    for (const k in p.buffs) if (p.buffs[k] > 0) { p.buffs[k] -= dt; if (p.buffs[k] <= 0) { delete p.buffs[k]; if (k === 'speed') recalc(p); } }
    if (p.down) {
      // 부활: 살아 있는 아군이 가까이 서 있으면
      let near = false;
      for (const o of this.players.values()) if (o !== p && !o.down && dist2(o.x, o.y, p.x, p.y) < 24 * 24) { near = true; if (weaponTrait(o) === 'revive') p.reviveT += dt; }
      p.reviveT = near ? p.reviveT + dt : Math.max(0, p.reviveT - dt);
      if (p.reviveT >= 3) { p.down = false; p.reviveT = 0; p.hp = p.maxhp * 0.3; p.invuln = 1.5; this.ev({ t: 'revive', x: p.x, y: p.y, pid: p.id }); }
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt); p.guardT = Math.max(0, p.guardT - dt); p.hurtT = Math.max(0, p.hurtT - dt);
    p.atkCd -= dt; p.comboT -= dt; if (p.comboT <= 0) { p.comboN = 0; if (p.comboT < -1.2) p.comboStacks = 0; }
    p.unhitT += dt;
    const regenMul = (this.limFor(p) && p.skills.some((s) => s && s.id === 'lim' && s.lv >= 3)) ? 1.3 : 1;
    p.mp = Math.min(p.maxmp, p.mp + p.mreg * dt);
    if (p.sets.ranger && p.unhitT > 3) p.hp = Math.min(p.maxhp, p.hp + 2 * dt);
    for (const s of p.skills) if (s && s.cd > 0) s.cd -= dt * regenMul;
    if (p.dashCharges < p.dashMax) { p.dashCd -= dt; if (p.dashCd <= 0) { p.dashCharges++; p.dashCd = p.dashCdMax; } }
    // 헤일로 (성직자 패시브)
    if (p.job === 'priest') for (const o of this.players.values()) if (!o.down && dist2(o.x, o.y, p.x, p.y) < 70 * 70) o.hp = Math.min(o.maxhp, o.hp + dt);

    p.aimX = inp.ax; p.aimY = inp.ay; p.aim = Math.atan2(inp.ay - p.y, inp.ax - p.x);
    // 지대 효과 (보스 시간 구역)
    p.zoneMul = 1;
    for (const a of this.areas) if (a.kind === 'zone' && dist2(a.x, a.y, p.x, p.y) < a.r * a.r) p.zoneMul = a.mul;

    const wasDash = p.dashT > 0;
    if (remote) { // 원격 플레이어: 위치는 클라이언트가 보냄
      if (Number.isFinite(inp.x) && dist2(inp.x, inp.y, p.x, p.y) < 160 * 160) { p.moving = dist2(inp.x, inp.y, p.x, p.y) > 0.05; p.x = inp.x; p.y = inp.y; }
      if (Math.abs(inp.ax - p.x) > 1) p.face = inp.ax < p.x ? -1 : 1;
      if (p.dashT > 0) p.dashT -= dt;
    } else stepMovement(this.lvl, p, inp, dt);

    // 용암
    const tile = tileAt(this.lvl, Math.floor(p.x / TS), Math.floor(p.y / TS));
    if (tile === LAVA && p.dashT <= 0) { p.lavaT = (p.lavaT || 0) - dt; if (p.lavaT <= 0) { p.lavaT = 0.5; this.hurtPlayer(p, 8 + this.part * 3, null, true); } }
    // 보이드 세트: 대시 잔상 피해
    if (wasDash && p.sets.void) this.areaHit(p, p.x, p.y, 12, power(p) * 0.4, { noCrit: true, once: 'void' + p.id + ((this.time * 10) | 0) });

    // 채널링 (인티그럴, 블레이드 스톰)
    if (p.channel) this.updateChannel(p, dt);

    // 행동
    const acts = inp.acts || [];
    for (const a of acts) {
      if (a === 'dash' && p.dashCharges > 0 && p.dashT <= 0 && !p.channel) {
        p.dashCharges--; if (p.dashCharges < p.dashMax && p.dashCd <= 0) p.dashCd = p.dashCdMax;
        if (!remote) startDash(p, inp); else p.dashT = 0.16;
        p.invuln = Math.max(p.invuln, 0.18); p.guardT = 0.46;
        this.ev({ t: 'dash', pid: p.id, x: p.x, y: p.y, a: Math.atan2(p.dashVY || inp.my, p.dashVX || inp.mx), c: JOBS[p.job].color });
        if (relic(p, 'r_plug')) this.timers.push({ at: this.time + 0.17, fn: () => { this.areaHit(p, p.x, p.y, 26, power(p) * 0.8, {}); this.ev({ t: 'boom', x: p.x, y: p.y, r: 26, c: '#70d6ff', small: true }); } });
      } else if (a[0] === 's') this.castSkill(p, +a[1], inp);
      else if (a === 'ult') this.castUlt(p, inp);
      else if (a[0] === 'i') this.useItemSlot(p, +a[1]);
      else if (a === 'up') this.basicRelease(p, inp);
    }
    // 기본공격
    if (p.dashT <= 0 && !p.channel) {
      if (p.job === 'archer') {
        if (inp.atk && p.atkCd <= 0) { if (!p.charging) { p.charging = true; p.chargeT = 0; } p.chargeT += dt; }
        else if (!inp.atk && p.charging) this.basicRelease(p, inp);
      } else if (inp.atk && p.atkCd <= 0) this.basicAttack(p, inp);
    }
  }

  limFor(p) { for (const a of this.areas) if (a.kind === 'lim' && a.owner === p.id) return true; return false; }

  basicAttack(p, inp) {
    const pw = power(p), a = p.aim, tr = weaponTrait(p);
    this.ev({ t: 'swing', pid: p.id });
    if (p.job === 'sword') {
      p.comboN = (p.comboN % 3) + 1; p.comboT = 0.7;
      const third = p.comboN === 3;
      p.atkCd = third ? 0.42 : 0.24;
      const hit = this.arcHit(p, p.x, p.y, a, 30, 1.9, pw * (third ? 1.5 : 1), { kb: third ? 140 : 40, basic: true });
      this.ev({ t: 'slash', x: p.x, y: p.y, a, r: 30, arc: 1.9, c: third ? '#ffffff' : '#ffd6de', flip: p.comboN === 2, big: third, pid: p.id });
      if (hit && tr === 'combo') p.comboStacks = Math.min(20, p.comboStacks + hit);
      if (third && tr === 'shards') for (let i = -1; i <= 1; i++) this.shoot(p, p.x, p.y, a + i * 0.3, 200, pw * 0.4, { r: 3, life: 0.35, kind: 'shard', col: '#c9a27a' });
      // 대시 중 대시 공격 연계용 전진
      if (!p.moving) { const st = 4; moveCircle(this.lvl, p, Math.cos(a) * st, Math.sin(a) * st, p.r); }
    } else if (p.job === 'mage') {
      p.atkCd = 0.38;
      const big = tr === 'bigBolt' ? 1.5 : 1;
      const shots = tr === 'tri' ? [-0.22, 0, 0.22] : [0];
      for (const o of shots) this.shoot(p, p.x, p.y - 2, a + o, 210, pw * (shots.length > 1 ? 0.7 : 1), { r: 4 * big, life: 1.1, bounce: 1, kind: 'bolt', col: '#c77dff', burn: tr === 'burn', basic: true });
    } else if (p.job === 'priest') {
      p.atkCd = 0.4;
      const hit = this.arcHit(p, p.x, p.y, a, 26, 1.6, pw * 1.1, { kb: 60, basic: true });
      this.ev({ t: 'slash', x: p.x, y: p.y, a, r: 26, arc: 1.6, c: '#fff3b0', pid: p.id, holy: true });
      if (hit) for (const o of this.players.values()) if (!o.down && dist2(o.x, o.y, p.x, p.y) < 60 * 60) this.heal(o, 2 * hit, p);
      if (hit && tr === 'shield') for (const o of this.players.values()) if (!o.down && dist2(o.x, o.y, p.x, p.y) < 60 * 60) o.shield = Math.min(30, o.shield + 5);
    }
  }
  basicRelease(p, inp) {
    if (p.job !== 'archer' || !p.charging) return;
    const max = weaponTrait(p) === 'quick' ? 0.64 : 0.8;
    const c = clamp(p.chargeT / max, 0, 1);
    p.charging = false; p.chargeT = 0; p.atkCd = 0.18;
    const pw = power(p) * (0.55 + c * 1.3);
    const full = c >= 1;
    this.shoot(p, p.x, p.y - 2, p.aim, 240 + c * 180, pw, { r: 3, life: 1, pierce: full ? 99 : 0, kind: 'arrow', col: full ? '#fff3b0' : '#e0e0e0', basic: true, homing: weaponTrait(p) === 'homing', poison: full && weaponTrait(p) === 'poisonArrow', full });
    if (full) this.ev({ t: 'fullshot', pid: p.id, x: p.x, y: p.y, a: p.aim });
  }

  // ---------- 스킬 ----------
  castSkill(p, i, inp) {
    const s = p.skills[i]; if (!s || s.cd > 0 || p.channel || p.dashT > 0) return;
    const S = SKILLS[s.id];
    let cost = S.mana * (weaponTrait(p) === 'cheap' ? 0.75 : 1);
    if (p.freeSkill) cost = 0;
    if (p.mp < cost) {
      if (relic(p, 'r_ink') && p.hp > cost - p.mp + 1) { p.hp -= cost - p.mp; p.mp = 0; this.ev({ t: 'phurt', pid: p.id, n: 0 }); }
      else { this.ev({ t: 'nomana', pid: p.id }); return; }
    } else p.mp -= cost;
    if (p.freeSkill) p.freeSkill = false;
    const over = p.job === 'mage' && p.mp + cost >= p.maxmp - 0.5;
    s.cd = S.cd * (1 - p.cdr); s.cdMax = s.cd;
    const mul = power(p) * p.sdmg * (over ? 1.3 : 1) * (1 + (s.lv - 1) * 0.15);
    const rad = relic(p, 'r_golden') ? 1.16 : 1;
    const a = p.aim, ax = inp.ax, ay = inp.ay;
    const reach = Math.min(130, Math.hypot(ax - p.x, ay - p.y));
    const tx = p.x + Math.cos(a) * reach, ty = p.y + Math.sin(a) * reach;
    const src = { skill: s.id, pid: p.id };
    this.ev({ t: 'cast', pid: p.id, s: s.id, x: p.x, y: p.y, a, over });
    switch (s.id) {
      case 'plus': p.plusHits = 3; p.plusLv = s.lv; break;
      case 'minus': {
        const hit = this.arcHit(p, p.x, p.y, a, 70 * rad, 1.3, mul * S.pow, { curse: 5, spread: s.lv >= 3, ...src });
        this.ev({ t: 'cone', x: p.x, y: p.y, a, r: 70 * rad, arc: 1.3, c: S.color });
        break;
      }
      case 'times': {
        const doX = () => {
          this.arcHit(p, p.x, p.y, a, 48 * rad, 2.1, mul * S.pow, { kb: 90, ...src });
          this.arcHit(p, p.x, p.y, a, 48 * rad, 2.1, mul * S.pow * 0.6, { ...src, skipStop: true });
          this.ev({ t: 'xslash', x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 20, a, r: 34 * rad, c: S.color });
        };
        doX(); if (s.lv >= 3) this.timers.push({ at: this.time + 0.22, fn: doX });
        break;
      }
      case 'divide':
        this.shoot(p, p.x, p.y - 2, a, 230, mul * S.pow, { r: 5, life: 1.2, kind: 'divide', col: S.color, split: s.lv >= 3 ? 2 : 1, ...src });
        break;
      case 'power': {
        const n = s.lv >= 3 ? 5 : 3;
        for (let k = 0; k < n; k++) this.timers.push({ at: this.time + k * 0.1, fn: () => {
          const d = 24 + k * 22, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          const last = s.lv >= 3 && k === n - 1;
          this.areaHit(p, x, y, (last ? 30 : 15) * rad, mul * S.pow * (last ? 1.6 : 1), { stun: 0.5, kb: 30, ...src });
          this.ev({ t: 'spike', x, y, c: S.color, big: last });
          if (last) this.ev({ t: 'boom', x, y, r: 30, c: S.color });
        } });
        break;
      }
      case 'root':
        this.areas.push({ id: nid(), kind: 'root', team: 'p', owner: p.id, x: tx, y: ty, r: (s.lv >= 3 ? 60 : 40) * rad, life: 4, t: 0, tick: 0, dmg: mul * S.pow, hitOnce: new Set(), c: S.color, ...src });
        this.ev({ t: 'rootdraw', x: tx, y: ty, r: (s.lv >= 3 ? 60 : 40) * rad });
        break;
      case 'pi':
        this.areas.push({ id: nid(), kind: 'pi', team: 'p', owner: p.id, x: p.x, y: p.y, r: 28 * rad, life: 6, t: 0, n: s.lv >= 3 ? 5 : 3, dmg: mul * S.pow, cdMap: new Map(), c: S.color, ...src });
        break;
      case 'fact':
        this.shoot(p, p.x, p.y - 2, a, 260, mul * 0.3, { r: 4, life: 0.8, kind: 'mark', col: S.color, mark: { dmg: mul * S.pow, chain: s.lv >= 3 ? 7 : 4, rad }, ...src });
        break;
      case 'sigma': {
        const n = s.lv >= 3 ? 16 : 10;
        this.ev({ t: 'sigmaMark', x: tx, y: ty, r: 42 * rad });
        for (let k = 0; k < n; k++) this.timers.push({ at: this.time + 0.25 + k * 0.09, fn: () => {
          const ang = rand() * TAU, d = Math.sqrt(rand()) * 40 * rad, x = tx + Math.cos(ang) * d, y = ty + Math.sin(ang) * d;
          this.areaHit(p, x, y, 13 * rad, mul * S.pow, { ...src, skipStop: k % 3 !== 0 });
          this.ev({ t: 'spear', x, y, c: S.color });
        } });
        break;
      }
      case 'pct': {
        const th = s.lv >= 3 ? 0.35 : 0.25;
        let best = null, bd = 1e9;
        for (const e of this.enemies) { if (e.hidden) continue; const d = dist2(e.x, e.y, p.x, p.y); if (d > 130 * 130) continue; if (Math.abs(angDiff(a, angTo(p.x, p.y, e.x, e.y))) > 0.9) continue; const sc = d * (e.hp / e.maxhp < th ? 0.3 : 1); if (sc < bd) { bd = sc; best = e; } }
        if (best) {
          const x0 = p.x, y0 = p.y, ang = angTo(p.x, p.y, best.x, best.y), dd = Math.sqrt(dist2(p.x, p.y, best.x, best.y)) - best.r - 6;
          moveCircle(this.lvl, p, Math.cos(ang) * dd, Math.sin(ang) * dd, p.r);
          p.invuln = Math.max(p.invuln, 0.3);
          const exec = !best.boss && best.hp / best.maxhp < th;
          this.ev({ t: 'exec', x0, y0, x: best.x, y: best.y, c: S.color, exec, pid: p.id });
          if (exec) { this.hitEnemy(best, best.hp + 1, p, { forceCrit: true, ...src, exec: true }); }
          else this.hitEnemy(best, mul * S.pow * (best.boss && best.hp / best.maxhp < th ? 2 : 1), p, { forceCrit: true, ...src });
        } else this.ev({ t: 'whiff', x: p.x, y: p.y, a });
        break;
      }
      case 'inf':
        for (let k = 0; k < (s.lv >= 3 ? 2 : 1); k++) this.shoot(p, p.x, p.y - 2, a + k * 0.5, 190, mul * S.pow, { r: 6 * rad, life: 5, bounce: 999, pierce: 999, kind: 'inf', col: S.color, hitCd: 0.25, ...src });
        break;
      case 'lim':
        this.areas.push({ id: nid(), kind: 'lim', team: 'p', owner: p.id, x: p.x, y: p.y, r: 95 * rad, life: 3, t: 0, c: S.color, follow: true });
        this.ev({ t: 'lim', x: p.x, y: p.y, r: 95 * rad, pid: p.id });
        break;
      case 'integ':
        p.channel = { kind: 'integ', t: 0, dur: 0.8, taken: 0, a, mul: mul * S.pow, lv: s.lv, rad };
        this.ev({ t: 'charge', pid: p.id, c: S.color, dur: 0.8 });
        break;
    }
    if (p.job === 'mage') p.ult = Math.min(100, p.ult + 3 * this.ultMul(p));
  }
  ultMul(p) { return relic(p, 'r_frag') ? 1.4 : 1; }

  updateChannel(p, dt) {
    const c = p.channel; c.t += dt;
    if (c.kind === 'integ' && c.t >= c.dur) {
      const fire = (k) => {
        const pw = c.mul + c.taken * 2.5;
        this.arcHit(p, p.x, p.y, p.aim, 140 * c.rad, 1.1, pw, { kb: 120, skill: 'integ', pid: p.id });
        this.ev({ t: 'wave', x: p.x, y: p.y, a: p.aim, r: 140 * c.rad, arc: 1.1, c: SKILLS.integ.color });
      };
      fire(0); if (c.lv >= 3) this.timers.push({ at: this.time + 0.3, fn: () => fire(1) });
      p.channel = null;
    } else if (c.kind === 'storm') {
      c.tick -= dt; p.spin += dt * 20;
      if (c.tick <= 0) { c.tick = 0.15; this.areaHit(p, p.x, p.y, 36, power(p) * 0.8, { ult: true, skipStop: true }); this.ev({ t: 'spin', pid: p.id, x: p.x, y: p.y, r: 36 }); }
      if (c.t >= 2) { this.areaHit(p, p.x, p.y, 72, power(p) * 3, { ult: true, kb: 200 }); this.ev({ t: 'boom', x: p.x, y: p.y, r: 72, c: '#ff8fa3' }); this.ev({ t: 'shake', p: 10 }); this.ev({ t: 'flash', a: 0.5 }); p.channel = null; }
    }
  }

  castUlt(p, inp) {
    if (p.ult < 100 || p.channel) return;
    p.ult = 0;
    const tx = inp.ax, ty = inp.ay;
    this.ev({ t: 'ult', pid: p.id, job: p.job, x: p.x, y: p.y });
    this.ev({ t: 'slowmo', d: 0.35, s: 0.25 }); this.ev({ t: 'flash', a: 0.6 });
    if (p.job === 'sword') { p.channel = { kind: 'storm', t: 0, tick: 0 }; p.invuln = 2; }
    else if (p.job === 'mage') {
      this.ev({ t: 'equation', x: tx, y: ty });
      for (let k = 0; k < 9; k++) this.timers.push({ at: this.time + 0.8 + k * 0.14, fn: () => {
        const ang = rand() * TAU, d = Math.sqrt(rand()) * 80, x = tx + Math.cos(ang) * d, y = ty + Math.sin(ang) * d;
        this.areaHit(p, x, y, 28, power(p) * 2.5, { ult: true, kb: 80 });
        this.ev({ t: 'meteor', x, y }); this.ev({ t: 'shake', p: 5 });
      } });
    } else if (p.job === 'archer') {
      this.areas.push({ id: nid(), kind: 'rain', team: 'p', owner: p.id, x: tx, y: ty, r: 60, life: 3, t: 0, tick: 0, dmg: power(p) * 0.55, c: '#b9e769' });
    } else {
      for (const o of this.players.values()) if (dist2(o.x, o.y, p.x, p.y) < 95 * 95) { if (o.down) { o.down = false; o.reviveT = 0; o.hp = 1; } o.invuln = 2; this.heal(o, o.maxhp * 0.4, p); }
      this.areaHit(p, p.x, p.y, 95, power(p) * 1.5, { ult: true, kb: 180 });
      this.ev({ t: 'divine', x: p.x, y: p.y, r: 95 });
    }
  }

  useItemSlot(p, i, silent) {
    const it = p.items[i]; if (!it) return;
    const id = it.id;
    if (id === 'c_reroll' && !silent) return; // 보상 화면에서만
    const pot = 1 + relic(p, 'r_pouch') * 0.25;
    if (id === 'c_red') this.heal(p, p.maxhp * 0.35 * pot);
    else if (id === 'c_high') this.heal(p, p.maxhp * 0.7 * pot);
    else if (id === 'c_blue') p.mp = Math.min(p.maxmp, p.mp + p.maxmp * 0.5 * pot);
    else if (id === 'c_smoke') { p.buffs.smoke = 3; for (const e of this.enemies) if (dist2(e.x, e.y, p.x, p.y) < 160 * 160) e.aggro = false; this.ev({ t: 'smoke', x: p.x, y: p.y }); }
    else if (id === 'c_flare') { this.areas.push({ id: nid(), kind: 'flare', team: 'p', owner: p.id, x: p.aimX, y: p.aimY, r: 0, life: 20, t: 0 }); }
    else if (id === 'c_frozen') { for (const e of this.enemies) if (dist2(e.x, e.y, p.x, p.y) < 90 * 90) e.freeze = e.boss ? 0.6 : 2; this.ev({ t: 'freezeNova', x: p.x, y: p.y, r: 90 }); }
    else if (id === 'c_speed') { p.buffs.speed = 10; recalc(p); }
    else if (id === 'c_cool') { for (const s of p.skills) if (s) s.cd = 0; }
    else if (id === 'c_revive') {
      let best = null, bd = 1e12;
      for (const o of this.players.values()) if (o.down) { const d = dist2(o.x, o.y, p.x, p.y); if (d < bd) { bd = d; best = o; } }
      if (!best) return;
      best.down = false; best.hp = best.maxhp * 0.5; best.invuln = 1.5; this.ev({ t: 'revive', x: best.x, y: best.y, pid: best.id });
    }
    it.n--; if (it.n <= 0) p.items[i] = null;
    this.ev({ t: 'sfx', s: 'potion', pid: p.id });
  }

  heal(p, n, by) {
    if (p.down) return;
    if (by && weaponTrait(by) === 'healUp') n *= 1.2;
    const before = p.hp; p.hp = Math.min(p.maxhp, p.hp + n);
    const got = p.hp - before;
    if (got >= 1) this.ev({ t: 'heal', x: p.x, y: p.y, n: Math.round(got) });
    if (by && by.job === 'priest') by.ult = Math.min(100, by.ult + (got / 4) * this.ultMul(by));
  }

  // ---------- 판정 ----------
  arcHit(p, x, y, a, r, arc, dmg, o) {
    let n = 0;
    for (const e of this.enemies) {
      if (e.hidden || e.hp <= 0) continue;
      const d = Math.sqrt(dist2(x, y, e.x, e.y));
      if (d > r + e.r) continue;
      if (d > e.r && Math.abs(angDiff(a, angTo(x, y, e.x, e.y))) > arc / 2 + Math.atan2(e.r, d)) continue;
      this.hitEnemy(e, dmg, p, o, angTo(x, y, e.x, e.y)); n++;
    }
    return n;
  }
  areaHit(p, x, y, r, dmg, o) {
    let n = 0;
    for (const e of this.enemies) {
      if (e.hidden || e.hp <= 0) continue;
      if (dist2(x, y, e.x, e.y) > (r + e.r) ** 2) continue;
      if (o.once) { e.onceSet = e.onceSet || new Set(); if (e.onceSet.has(o.once)) continue; e.onceSet.add(o.once); }
      this.hitEnemy(e, dmg, p, o, angTo(x, y, e.x, e.y)); n++;
    }
    return n;
  }

  hitEnemy(e, dmg, p, o = {}, ang) {
    if (e.hp <= 0) return;
    if (e.clone) { this.killEnemy(e, p, o); return; }
    if (e.ai === 'mimic' && e.st === 'idle') { e.st = 'wake'; e.aggro = true; }
    let crit = o.forceCrit || (!o.noCrit && rand() < (p ? p.crit + (p.job === 'archer' && p.unhitT > 3 ? 0.2 : 0) : 0));
    let d = dmg;
    if (crit) d *= 1.75;
    if (e.curse > 0) d *= 1.3;
    if (p && relic(p, 'r_lantern')) d *= 1.05;
    if (p && relic(p, 'r_prime')) { p.primeN = (p.primeN % 7) + 1; if ([2, 3, 5, 7].includes(p.primeN)) d *= 1.25; }
    if (e.boss && this.boss && this.boss.shieldUp) d *= 0.25;
    d *= 0.9 + rand() * 0.2;
    if (e.shield > 0) { const s = Math.min(e.shield, d); e.shield -= s; d -= s; }
    e.hp -= d; e.hitF = 0.12; e.aggro = true;
    if (e.ai === 'still' && e.type === 'totem') e.cd = Math.max(e.cd, 0.5);
    if (e.grow) {}
    if (ENEMIES[e.type]?.grow) e.scale = Math.min(1.45, e.scale + 0.03);
    // 넉백
    if (o.kb && !e.boss && ang != null) { const k = o.kb / (e.elite ? 2 : 1); e.kbx += Math.cos(ang) * k; e.kby += Math.sin(ang) * k; }
    if (o.stun) e.stun = Math.max(e.stun, e.boss ? 0 : o.stun);
    if (o.curse) { e.curse = o.curse; e.curseSpread = o.spread; }
    if (o.burn) e.burn = 3;
    if (p) {
      const tr = weaponTrait(p);
      if (o.basic && tr === 'rootHit' && p.comboN === 3) e.root = 0.5;
      if (o.basic && tr === 'frost') { e.frostN = (e.frostN || 0) + 1; e.slow = 1.5; if (e.frostN >= 3) { e.freeze = e.boss ? 0.3 : 1.2; e.frostN = 0; this.ev({ t: 'freeze', x: e.x, y: e.y }); } }
      if (crit && tr === 'iceCrit' && o.basic) for (const s of [-0.4, 0.4]) this.shoot(p, e.x, e.y, (ang || 0) + s, 220, power(p) * 0.5, { r: 3, life: 0.5, kind: 'ice', col: '#bde0fe', noCritChain: true });
      // 플러스 스트라이크 추가타
      if (o.basic && p.plusHits > 0) { p.plusHits--; const n = p.plusLv >= 3 ? 2 : 1; for (let k = 0; k < n; k++) this.timers.push({ at: this.time + 0.07 * (k + 1), fn: () => { if (e.hp > 0) { this.dealRaw(e, power(p) * SKILLS.plus.pow * p.sdmg, p, '#ffe066'); this.ev({ t: 'plus', x: e.x, y: e.y }); } } }); }
      p.stats.dmg += d; p.stats.maxHit = Math.max(p.stats.maxHit, Math.round(d));
      p.ult = Math.min(100, p.ult + (0.6 + (crit && p.job === 'archer' ? 4 : 0) + (o.skill && p.job === 'mage' ? 1.5 : 0)) * this.ultMul(p));
    }
    this.ev({ t: 'hit', x: e.x, y: e.y - e.r, n: Math.round(d), crit, c: o.skill ? SKILLS[o.skill]?.color : null, id: e.id, big: !!o.ult || crit, stop: !o.skipStop, boss: !!e.boss, pid: p?.id });
    if (e.hp <= 0) this.killEnemy(e, p, o);
  }
  dealRaw(e, d, p, c) {
    if (e.hp <= 0) return;
    e.hp -= d; e.hitF = 0.1;
    if (p) p.stats.dmg += d;
    this.ev({ t: 'hit', x: e.x, y: e.y - e.r, n: Math.round(d), c, id: e.id, small: true });
    if (e.hp <= 0) this.killEnemy(e, p, {});
  }

  killEnemy(e, p, o) {
    e.hp = 0;
    const i = this.enemies.indexOf(e); if (i >= 0) this.enemies.splice(i, 1);
    if (e.clone) { this.ev({ t: 'kill', x: e.x, y: e.y, c: '#5ef2c2', id: e.id }); this.areaHitPlayers(e.x, e.y, 30, e.dmg * 0.6); this.ev({ t: 'boom', x: e.x, y: e.y, r: 30, c: '#5ef2c2' }); return; }
    const E = ENEMIES[e.type];
    this.ev({ t: 'kill', x: e.x, y: e.y, c: e.boss ? BOSSES[e.boss].col : E.col, elite: e.elite, boss: e.boss, id: e.id, exec: o.exec });
    if (p) {
      p.stats.kills++;
      if (p.job === 'sword') p.ult = Math.min(100, p.ult + 5 * this.ultMul(p));
      if (relic(p, 'r_count')) { p.killCount++; if (p.killCount >= 10) { p.killCount = 0; p.freeSkill = true; this.toast('0 MP', '#4cc9f0', p.id); } }
    }
    // 저주 전염
    if (e.curse > 0 && e.curseSpread) for (const o2 of this.enemies) if (dist2(o2.x, o2.y, e.x, e.y) < 50 * 50) { o2.curse = 5; o2.curseSpread = true; }
    // 분열
    if (E?.split) for (let k = 0; k < 2; k++) this.spawnEnemy(E.split, e.x + (k ? 6 : -6), e.y, false, { aggro: true });
    if (E?.deathPoison) this.areas.push({ id: nid(), kind: 'poison', team: 'e', x: e.x, y: e.y, r: 26, life: 3, t: 0, tick: 0, dmg: e.dmg * 0.4, c: '#e07ad8' });
    // 팩토리얼 연쇄
    if (e.markChain) this.factBoom(e.x, e.y, e.markChain, p);
    if (e.boss) { this.onBossDead(e, p); return; }
    // 드랍
    if (!E?.noDrop) this.drop(e, p);
  }

  factBoom(x, y, m, p) {
    if (m.left <= 0) return;
    const r = 34 * m.rad * (1 + (m.n || 0) * 0.12);
    this.timers.push({ at: this.time + 0.12, fn: () => {
      this.ev({ t: 'boom', x, y, r, c: SKILLS.fact.color, fact: (m.n || 0) + 1 });
      this.ev({ t: 'shake', p: 3 + (m.n || 0) });
      let next = null, bd = 90 * 90;
      for (const o of this.enemies) { const d = dist2(o.x, o.y, x, y); if (d < bd && !o.hidden) { bd = d; next = o; } }
      for (const o of [...this.enemies]) if (!o.hidden && dist2(o.x, o.y, x, y) < (r + o.r) ** 2) { o.markChain = { ...m, left: m.left - 1, n: (m.n || 0) + 1 }; this.hitEnemy(o, m.dmg * (1 + (m.n || 0) * 0.15), p, { skill: 'fact', kb: 60, stop: true }, angTo(x, y, o.x, o.y)); if (o.hp > 0) o.markChain = null; }
    } });
  }

  drop(e, p) {
    const part = this.part;
    const goldN = (e.elite ? 6 : 1) + (rand() < 0.5 ? 1 : 0);
    for (let k = 0; k < goldN; k++) this.pickups.push({ id: nid(), kind: 'gold', n: 2 + part * 2, x: e.x + (rand() - 0.5) * 10, y: e.y + (rand() - 0.5) * 10, vx: (rand() - 0.5) * 80, vy: (rand() - 0.5) * 80, t: 0 });
    if (e.elite) this.pickups.push({ id: nid(), kind: 'shard', n: 3, x: e.x, y: e.y, vx: 0, vy: -40, t: 0 });
    const r = rand();
    let o = null;
    if (e.elite) {
      const k = rand();
      const anyP = p || [...this.players.values()][0];
      const pool = this.skillPool(anyP);
      o = k < 0.4 ? { kind: 'skill', ref: pool[(rand() * pool.length) | 0] } : k < 0.65 ? { kind: 'relic', ref: this.rollRelic(rand, 0.1) } : k < 0.85 ? (() => { const a = this.rollArmor(rand); return { kind: 'armor', ref: a.id, affix: a.affix }; })() : { kind: 'weapon', ref: this.rollWeapon(rand, anyP.job, 0) };
    } else if (r < 0.035) o = { kind: 'cons', ref: rand() < 0.6 ? 'c_red' : 'c_blue', n: 1 };
    else if (r < 0.065) { const anyP = p || [...this.players.values()][0]; const pool = this.skillPool(anyP); o = { kind: 'skill', ref: pool[(rand() * pool.length) | 0] }; }
    else if (r < 0.075) { const a = this.rollArmor(rand); o = { kind: 'armor', ref: a.id, affix: a.affix }; }
    else if (r < 0.082) { const jobs = [...this.players.values()].map((x) => x.job); o = { kind: 'weapon', ref: this.rollWeapon(rand, jobs[(rand() * jobs.length) | 0], 0) }; }
    if (o) this.pickups.push({ id: nid(), kind: 'item', o, x: e.x, y: e.y, vx: 0, vy: -30, t: 0 });
  }

  onBossDead(e, p) {
    this.boss = null;
    for (const o of [...this.enemies]) { this.ev({ t: 'kill', x: o.x, y: o.y, c: '#fff', id: o.id }); }
    this.enemies = []; this.projs = this.projs.filter((x) => x.team === 'p');
    this.ev({ t: 'bossDead', id: e.boss, x: e.x, y: e.y, part: this.part });
    this.ev({ t: 'slowmo', d: 1.5, s: 0.15 }); this.ev({ t: 'flash', a: 1 }); this.ev({ t: 'shake', p: 18 }); this.ev({ t: 'stop', ms: 300 });
    const shardN = 20 * this.part * (this.adv ? 1.5 : 1);
    for (const pl of this.players.values()) pl.shards += this.part === 5 ? 150 * (this.adv ? 1.5 : 1) : shardN;
    for (let k = 0; k < 12; k++) this.pickups.push({ id: nid(), kind: 'gold', n: 5 + this.part * 3, x: e.x, y: e.y, vx: Math.cos(k) * 120, vy: Math.sin(k) * 120, t: 0 });
    if (this.part === 5) {
      this.ev({ t: 'line', who: 'null', text: BOSSES.null.end });
      this.timers.push({ at: this.time + 3, fn: () => { this.phase = 'victory'; this.ev({ t: 'runEnd', win: true, ...this.endStats() }); } });
      return;
    }
    this.timers.push({ at: this.time + 1.6, fn: () => this.openPortal() });
  }

  openPortal() {
    if (this.portal) return;
    const ex = this.lvl.exit;
    this.portal = { x: ex.x, y: ex.y, r: 16 };
    this.toast('portal_open', '#70d6ff');
    this.ev({ t: 'portal', x: ex.x, y: ex.y }); this.ev({ t: 'sfx', s: 'portal' });
  }
  checkFloor() {
    if (this.kind === 'cave' && !this.cleared && this.enemies.length === 0) {
      this.cleared = true; this.toast('floor_clear', '#ffd166', null, true);
      for (const p of this.players.values()) p.shards += 5 * (this.adv ? 1.5 : 1);
      this.ev({ t: 'sfx', s: 'clear' });
      this.openPortal();
    }
    if (this.portal) {
      const alive = [...this.players.values()].filter((p) => !p.down);
      if (alive.length && alive.every((p) => dist2(p.x, p.y, this.portal.x, this.portal.y) < 22 * 22)) this.beginReward();
    }
    // 전멸
    if (this.kind !== 'hub' && [...this.players.values()].every((p) => p.down)) {
      this.phase = 'dead';
      this.ev({ t: 'runEnd', win: false, ...this.endStats() });
    }
  }
  beginReward() {
    this.phase = 'reward'; this.portal = null;
    this.ev({ t: 'sfx', s: 'portal' });
    for (const p of this.players.values()) {
      if (p.down) { p.down = false; p.hp = p.maxhp * 0.3; }
      const list = this.makeRewards(p, this.kind === 'boss');
      this.rewards.set(p.id, { list, done: false });
      this.ev({ t: 'rewards', pid: p.id, list });
    }
  }
  endStats() {
    const per = {};
    for (const p of this.players.values()) per[p.id] = { kills: p.stats.kills, maxHit: p.stats.maxHit, shards: Math.round(p.shards), job: p.job };
    return { time: this.runTime, part: this.part, floor: this.floor, per };
  }

  // ---------- 플레이어 피해 ----------
  hurtPlayer(p, dmg, src, pierceInv) {
    if (p.down || (!pierceInv && (p.invuln > 0 || p.dashT > 0))) return false;
    if (!pierceInv && relic(p, 'r_mirror') && src?.proj && rand() < 0.1) { this.ev({ t: 'reflect', x: p.x, y: p.y }); return false; }
    let d = dmg * 100 / (100 + p.def);
    if (p.guardT > 0 && p.job === 'sword') d *= 0.5;
    if (p.sets.miner) d *= 0.92;
    if (relic(p, 'r_cannon')) d *= 1.3;
    if (p.cursed > this.time) d *= 1.15;
    if (p.shield > 0) { const s = Math.min(p.shield, d); p.shield -= s; d -= s; }
    p.hp -= d; p.unhitT = 0; p.hurtT = 0.25;
    if (!pierceInv) p.invuln = 0.45;
    if (p.channel?.kind === 'integ') p.channel.taken += d;
    if (p.job === 'sword') p.ult = Math.min(100, p.ult + 3 * this.ultMul(p));
    if (p.sets.frost && rand() < 0.2) { for (const e of this.enemies) if (dist2(e.x, e.y, p.x, p.y) < 50 * 50) e.freeze = e.boss ? 0.3 : 1; this.ev({ t: 'freezeNova', x: p.x, y: p.y, r: 50 }); }
    this.ev({ t: 'phurt', pid: p.id, x: p.x, y: p.y, n: Math.round(d) });
    if (p.hp <= 0) {
      if (relic(p, 'r_zero') && !p.emblemUsed) { p.emblemUsed = true; p.relics.r_zero--; if (!p.relics.r_zero) delete p.relics.r_zero; p.hp = p.maxhp * 0.3; p.invuln = 2; this.ev({ t: 'emblem', pid: p.id, x: p.x, y: p.y }); this.ev({ t: 'flash', a: 0.8 }); return true; }
      p.hp = 0; p.down = true; p.reviveT = 0; p.channel = null; p.charging = false;
      this.ev({ t: 'pdown', pid: p.id, x: p.x, y: p.y, c: JOBS[p.job].color });
    }
    return true;
  }
  areaHitPlayers(x, y, r, dmg, src) {
    for (const p of this.players.values()) if (!p.down && dist2(p.x, p.y, x, y) < (r + p.r) ** 2) this.hurtPlayer(p, dmg, src);
  }

  // ---------- 투사체 ----------
  shoot(owner, x, y, a, spd, dmg, o) {
    const pr = { id: nid(), team: owner && owner.job ? 'p' : 'e', owner: owner?.id, x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 3, dmg, life: 1.5, pierce: 0, bounce: 0, kind: 'bolt', col: '#fff', hit: new Set(), hitT: new Map(), ...o };
    this.projs.push(pr);
    return pr;
  }
  enemyShoot(e, a, spd, dmgMul, o = {}) {
    return this.shoot(null, e.x, e.y, a, spd, e.dmg * dmgMul, { team: 'e', r: 3.5, life: 3, kind: 'ebullet', col: e.boss ? BOSSES[e.boss].col : ENEMIES[e.type].col, ...o });
  }
  updateProjs(dt) {
    const lvl = this.lvl;
    const list = this.projs;
    for (let i = list.length - 1; i >= 0; i--) {
      const pr = list[i];
      if (!pr || pr.dead) continue;
      let ts = 1;
      if (pr.team === 'e') for (const a of this.areas) if (a.kind === 'lim' && dist2(a.x, a.y, pr.x, pr.y) < a.r * a.r) ts = 0.3;
      if (pr.team === 'e') for (const a of this.areas) if (a.kind === 'zone' && dist2(a.x, a.y, pr.x, pr.y) < a.r * a.r) ts *= a.mul;
      const sdt = dt * ts;
      pr.life -= sdt;
      if (pr.homing) {
        let best = null, bd = 140 * 140;
        for (const e of this.enemies) { if (e.hidden) continue; const d = dist2(e.x, e.y, pr.x, pr.y); if (d < bd && !pr.hit.has(e.id)) { bd = d; best = e; } }
        if (best) { const sp = Math.hypot(pr.vx, pr.vy), cur = Math.atan2(pr.vy, pr.vx), want = angTo(pr.x, pr.y, best.x, best.y); const na = cur + clamp(angDiff(cur, want), -6 * dt, 6 * dt); pr.vx = Math.cos(na) * sp; pr.vy = Math.sin(na) * sp; }
      }
      if (pr.pull) { // 중력 구체: 플레이어 끌어당김
        for (const p of this.players.values()) { const d = Math.sqrt(dist2(p.x, p.y, pr.x, pr.y)); if (d < 70 && d > 4 && !p.down && p.dashT <= 0) moveCircle(lvl, p, (pr.x - p.x) / d * 30 * dt, (pr.y - p.y) / d * 30 * dt, p.r); }
        if (pr.seek) { const t = this.nearestPlayer(pr.x, pr.y); if (t) { const want = angTo(pr.x, pr.y, t.x, t.y), cur = Math.atan2(pr.vy, pr.vx), sp = Math.hypot(pr.vx, pr.vy); const na = cur + clamp(angDiff(cur, want), -1.2 * dt, 1.2 * dt); pr.vx = Math.cos(na) * sp; pr.vy = Math.sin(na) * sp; } }
      }
      const nx = pr.x + pr.vx * sdt, ny = pr.y + pr.vy * sdt;
      const tx = Math.floor(nx / TS), ty = Math.floor(ny / TS);
      if (tileAt(lvl, tx, ty) === WALL) {
        if (pr.bounce > 0) {
          pr.bounce--;
          if (tileAt(lvl, Math.floor(pr.x / TS), ty) === WALL) pr.vy = -pr.vy; else pr.vx = -pr.vx;
          if (tileAt(lvl, tx, Math.floor(pr.y / TS)) === WALL && tileAt(lvl, Math.floor(pr.x / TS), ty) === WALL) { pr.vx = -pr.vx; }
          this.ev({ t: 'bounce', x: pr.x, y: pr.y, c: pr.col });
        } else { this.ev({ t: 'pop', x: pr.x, y: pr.y, c: pr.col }); if (pr.kind === 'divide' && pr.split) this.splitProj(pr, Math.atan2(pr.vy, pr.vx) + Math.PI); (pr.dead = true); continue; }
      } else { pr.x = nx; pr.y = ny; }
      if (pr.life <= 0) { (pr.dead = true); continue; }
      if (pr.team === 'p') {
        const owner = this.players.get(pr.owner);
        for (const e of this.enemies) {
          if (e.hidden || e.hp <= 0) continue;
          if (dist2(e.x, e.y, pr.x, pr.y) > (e.r + pr.r) ** 2) continue;
          if (pr.hitCd) { const lt = pr.hitT.get(e.id) || -9; if (this.time - lt < pr.hitCd) continue; pr.hitT.set(e.id, this.time); }
          else { if (pr.hit.has(e.id)) continue; pr.hit.add(e.id); }
          if (pr.mark) { e.markChain = { dmg: pr.mark.dmg, left: pr.mark.chain, rad: pr.mark.rad, n: 0 }; this.ev({ t: 'markOn', id: e.id, x: e.x, y: e.y }); const ee = e; this.timers.push({ at: this.time + 0.55, fn: () => { if (ee.hp > 0) { this.ev({ t: 'boom', x: ee.x, y: ee.y, r: 34 * pr.mark.rad, c: SKILLS.fact.color, fact: 1 }); this.ev({ t: 'shake', p: 4 }); const m = ee.markChain; this.areaHit(owner, ee.x, ee.y, 34 * pr.mark.rad, pr.mark.dmg, { skill: 'fact', kb: 60 }); if (ee.hp > 0) ee.markChain = null; else if (m) {} } } }); }
          this.hitEnemy(e, pr.dmg, owner, { basic: pr.basic, skill: pr.skill, burn: pr.burn, kb: pr.kind === 'arrow' ? 40 + (pr.full ? 60 : 0) : 30, skipStop: pr.kind === 'inf' }, Math.atan2(pr.vy, pr.vx));
          if (pr.poison) this.areas.push({ id: nid(), kind: 'ppoison', team: 'p', owner: pr.owner, x: e.x, y: e.y, r: 20, life: 3, t: 0, tick: 0, dmg: pr.dmg * 0.15, c: '#80ed99' });
          if (pr.kind === 'divide' && pr.split) this.splitProj(pr, Math.atan2(pr.vy, pr.vx));
          if (pr.pierce > 0) { pr.pierce--; continue; }
          pr.dead = true; break;
        }
      } else {
        for (const p of this.players.values()) {
          if (p.down) continue;
          if (dist2(p.x, p.y, pr.x, pr.y) > (p.r + pr.r) ** 2) continue;
          if (this.hurtPlayer(p, pr.dmg, { proj: true }) || p.invuln > 0) { if (!pr.pierce) { this.ev({ t: 'pop', x: pr.x, y: pr.y, c: pr.col }); (pr.dead = true); } break; }
        }
      }
    }
    this.projs = this.projs.filter((q) => !q.dead);
  }
  splitProj(pr, a) {
    const n = pr.split; pr.split = 0;
    for (const s of [-0.6, 0.6]) this.projs.push({ ...pr, id: nid(), vx: Math.cos(a + s) * 200, vy: Math.sin(a + s) * 200, dmg: pr.dmg * 0.7, split: n - 1, life: 0.7, r: pr.r * 0.8, hit: new Set(pr.hit), hitT: new Map() });
    this.ev({ t: 'split', x: pr.x, y: pr.y, c: pr.col });
  }

  // ---------- 지대 ----------
  updateAreas(dt) {
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i];
      a.t += dt; a.life -= dt;
      const owner = a.owner != null ? this.players.get(a.owner) : null;
      if (a.follow && owner) { a.x = owner.x; a.y = owner.y; }
      if (a.kind === 'root') {
        a.tick -= dt;
        for (const e of this.enemies) if (!e.hidden && dist2(e.x, e.y, a.x, a.y) < (a.r + e.r) ** 2) { if (!a.hitOnce.has(e.id)) { a.hitOnce.add(e.id); e.root = e.boss ? 0.3 : 1; } e.slow = 0.3; }
        if (a.tick <= 0) { a.tick = 0.5; this.areaHit(owner, a.x, a.y, a.r, a.dmg, { skill: 'root', skipStop: true, noCrit: true }); }
      } else if (a.kind === 'pi' && owner) {
        a.x = owner.x; a.y = owner.y;
        for (let k = 0; k < a.n; k++) {
          const ang = a.t * 5 + (k / a.n) * TAU, bx = a.x + Math.cos(ang) * a.r, by = a.y + Math.sin(ang) * a.r;
          for (const e of this.enemies) { if (e.hidden || dist2(e.x, e.y, bx, by) > (e.r + 6) ** 2) continue; const lt = a.cdMap.get(e.id) || -9; if (this.time - lt < 0.3) continue; a.cdMap.set(e.id, this.time); this.hitEnemy(e, a.dmg, owner, { skill: 'pi', kb: 50, skipStop: true }, ang + Math.PI / 2); }
        }
      } else if (a.kind === 'rain' && owner) {
        a.tick -= dt;
        while (a.tick <= 0) { a.tick += 0.05; const ang = rand() * TAU, d = Math.sqrt(rand()) * a.r, x = a.x + Math.cos(ang) * d, y = a.y + Math.sin(ang) * d; this.areaHit(owner, x, y, 9, a.dmg, { ult: true, skipStop: true }); this.ev({ t: 'arrowDrop', x, y }); }
      } else if (a.kind === 'ppoison' && owner) {
        a.tick -= dt; if (a.tick <= 0) { a.tick = 0.4; this.areaHit(owner, a.x, a.y, a.r, a.dmg, { noCrit: true, skipStop: true }); }
      } else if (a.team === 'e') {
        // 적 장판: 독, 불길, 고드름, 뿌리 가시 등
        if (a.delay != null) { a.delay -= dt; if (a.delay <= 0 && !a.fired) { a.fired = true; this.areaHitPlayers(a.x, a.y, a.r, a.dmg); this.ev({ t: a.fx || 'boom', x: a.x, y: a.y, r: a.r, c: a.c, small: true }); if (!a.linger) a.life = 0; } }
        else { a.tick -= dt; if (a.tick <= 0) { a.tick = 0.45; this.areaHitPlayers(a.x, a.y, a.r, a.dmg); } }
      }
      if (a.life <= 0) this.areas.splice(i, 1);
    }
  }

  // ---------- 줍기 ----------
  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.9; k.vy *= 0.9;
      if (k.kind === 'item') continue;
      if (k.t < 0.35) continue;
      for (const p of this.players.values()) {
        if (p.down) continue;
        const mag = relic(p, 'r_grav') ? 120 : 34;
        const d2 = dist2(p.x, p.y, k.x, k.y);
        if (d2 < mag * mag) { const d = Math.sqrt(d2) || 1; k.x += (p.x - k.x) / d * 220 * dt; k.y += (p.y - k.y) / d * 220 * dt; }
        if (d2 < 10 * 10) {
          if (k.kind === 'gold') { const g = Math.round(k.n * (1 + relic(p, 'r_tooth') * 0.2 + (p.meta?.tree?.gold || 0) * 0.1)); p.gold += g; this.ev({ t: 'coin', pid: p.id, x: k.x, y: k.y }); }
          else if (k.kind === 'shard') { p.shards += k.n; this.ev({ t: 'shardGet', pid: p.id, x: k.x, y: k.y }); }
          this.pickups.splice(i, 1); break;
        }
      }
    }
  }

  nearestPlayer(x, y, vis) {
    let best = null, bd = 1e12;
    for (const p of this.players.values()) { if (p.down || p.buffs.smoke > 0) continue; const d = dist2(p.x, p.y, x, y); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  // ================= 적 AI =================
  updateEnemies(dt) {
    const lvl = this.lvl;
    for (const e of this.enemies) {
      e.hitF = Math.max(0, e.hitF - dt);
      // 시간 감속
      e.tscale = 1;
      for (const a of this.areas) if (a.kind === 'lim' && dist2(a.x, a.y, e.x, e.y) < a.r * a.r) e.tscale = 0.3;
      if (e.buff > 0) { e.buff -= dt; }
      const sdt = dt * e.tscale;
      // 상태이상
      if (e.curse > 0) e.curse -= dt;
      if (e.burn > 0) { e.burn -= dt; e.burnT = (e.burnT || 0) - dt; if (e.burnT <= 0) { e.burnT = 0.5; const own = [...this.players.values()].find((p) => p.job === 'mage'); this.dealRaw(e, (own ? power(own) : 10) * 0.15, own, '#ff9f1c'); if (e.hp <= 0) continue; } }
      if (e.freeze > 0) { e.freeze -= dt; continue; }
      if (e.stun > 0) { e.stun -= dt; e.kbx *= 0.8; e.kby *= 0.8; moveCircle(lvl, e, e.kbx * dt, e.kby * dt, e.r * 0.8); continue; }
      if (e.root > 0) e.root -= dt;
      if (e.slow > 0) e.slow -= dt;
      // 넉백
      if (Math.abs(e.kbx) + Math.abs(e.kby) > 1) { moveCircle(lvl, e, e.kbx * dt, e.kby * dt, e.r * 0.8); e.kbx *= Math.pow(0.002, dt); e.kby *= Math.pow(0.002, dt); }
      e.t += sdt; e.cd -= sdt; e.contactCd -= dt;

      const tgt = this.nearestPlayer(e.x, e.y);
      if (!tgt) { e.aggro = false; continue; }
      const d = Math.sqrt(dist2(e.x, e.y, tgt.x, tgt.y));
      if (!e.aggro && d < 150 && (e.fly || los(lvl, e.x, e.y, tgt.x, tgt.y))) e.aggro = true;
      if (!e.aggro && (e.hidden || this.enemies.length <= 4) && e.ai !== 'still' && e.ai !== 'mimic') e.aggro = true; // 막힘 방지: 마지막 몇 마리는 플레이어를 찾아온다
      if (e.ai === 'boss') { this.bossAI(e, tgt, d, sdt); continue; }
      if (!e.aggro) { this.wander(e, sdt); continue; }
      let spd = e.spd * (e.slow > 0 ? 0.55 : 1) * (e.buff > 0 ? 1.4 : 1) * (e.root > 0 ? 0 : 1);
      e.face = tgt.x < e.x ? -1 : 1;
      const ang = angTo(e.x, e.y, tgt.x, tgt.y);

      switch (e.ai) {
        case 'hop': if ((e.t % 0.9) < 0.45) this.seek(e, tgt, spd * 1.8, sdt); break;
        case 'chase': this.seek(e, tgt, spd, sdt); break;
        case 'swoop':
          if (e.st === 'dive') { moveCircle(lvl, e, e.vx * sdt, e.vy * sdt, e.r * 0.6); if (e.t > 0.45) { e.st = 'circle'; e.t = 0; } }
          else { const ca = ang + Math.PI / 2; moveCircle(lvl, e, (Math.cos(ca) * spd * 0.6 + Math.cos(ang) * spd * (d > 60 ? 0.8 : -0.2)) * sdt, (Math.sin(ca) * spd * 0.6 + Math.sin(ang) * spd * (d > 60 ? 0.8 : -0.2)) * sdt, e.r * 0.6); if (e.t > 1.6 && d < 110) { e.st = 'dive'; e.t = 0; e.vx = Math.cos(ang) * 190; e.vy = Math.sin(ang) * 190; } }
          break;
        case 'still': break;
        case 'burrow':
          if (e.hidden) { this.seek(e, tgt, spd * 1.6, sdt); if (d < 26) { e.hidden = false; e.t = 0; this.ev({ t: 'emerge', x: e.x, y: e.y, c: ENEMIES[e.type].col }); this.areaHitPlayers(e.x, e.y, 18, e.dmg); } }
          else { if (e.t > 2.2) { e.hidden = true; e.t = 0; this.ev({ t: 'emerge', x: e.x, y: e.y, c: ENEMIES[e.type].col }); } else this.seek(e, tgt, spd * 0.4, sdt); }
          break;
        case 'keep': {
          const want = d < 80 ? -1 : d > 130 ? 1 : 0;
          if (want) this.seek(e, tgt, spd * want, sdt, want < 0);
          else { const ca = ang + Math.PI / 2 * (e.id % 2 ? 1 : -1); moveCircle(lvl, e, Math.cos(ca) * spd * 0.4 * sdt, Math.sin(ca) * spd * 0.4 * sdt, e.r); }
          break;
        }
        case 'mimic':
          if (e.st === 'idle') { if (d < 28) { e.st = 'wake'; this.ev({ t: 'mimic', x: e.x, y: e.y }); } }
          else this.seek(e, tgt, spd, sdt);
          break;
        case 'warp':
          if (e.cd <= 0 && d < 200) {
            e.cd = 3.2;
            const a2 = rand() * TAU, nx = tgt.x + Math.cos(a2) * 30, ny = tgt.y + Math.sin(a2) * 30;
            if (tileAt(lvl, Math.floor(nx / TS), Math.floor(ny / TS)) !== WALL) { this.ev({ t: 'warp', x0: e.x, y0: e.y, x: nx, y: ny, c: ENEMIES[e.type].col }); e.x = nx; e.y = ny; e.st = 'wind'; e.t = 0; }
          } else this.seek(e, tgt, spd * 0.5, sdt);
          break;
        case 'limit': this.seek(e, tgt, spd * clamp(d / 90, 0.25, 1.8), sdt); break;
      }
      // 적끼리 밀어내기
      for (const o of this.enemies) { if (o === e || o.hidden || e.hidden) continue; const dx = e.x - o.x, dy = e.y - o.y, rr = e.r + o.r; const dd = dx * dx + dy * dy; if (dd < rr * rr && dd > 0.01) { const m = Math.sqrt(dd), push = (rr - m) * 0.5; moveCircle(lvl, e, dx / m * push, dy / m * push, e.r * 0.8); } }

      // 공격
      if (e.hidden) continue;
      if (e.ai === 'mimic' && e.st === 'idle') continue;
      switch (e.atk) {
        case 'touch': this.contact(e); break;
        case 'swing':
          if (e.st === 'wind') { if (e.t > 0.45) { e.st = 'go'; this.ev({ t: 'eslash', x: e.x, y: e.y, a: e.swA, r: 28, c: ENEMIES[e.type].col }); for (const p of this.players.values()) if (!p.down && dist2(p.x, p.y, e.x, e.y) < 30 * 30 && Math.abs(angDiff(e.swA, angTo(e.x, e.y, p.x, p.y))) < 1.1) { if (this.hurtPlayer(p, e.dmg) && ENEMIES[e.type].curse) p.cursed = this.time + 3; } e.cd = 1.2; } }
          else if (d < 26 && e.cd <= 0) { e.st = 'wind'; e.t = 0; e.swA = ang; this.ev({ t: 'warn', x: e.x, y: e.y, a: ang, r: 28, arc: 2.2, dur: 0.45 }); }
          this.contact(e, 0.5);
          break;
        case 'revive':
          if (e.cd <= 0 && e.aggro) { e.cd = 4.5; const near = this.enemies.filter((o) => o.summoner === e.id).length; if (near < 3) { const s = this.spawnEnemy('slimelet', e.x + (rand() - 0.5) * 20, e.y + 10, false, { aggro: true, summoner: e.id }); this.ev({ t: 'summon', x: s.x, y: s.y, c: '#ffd166' }); } }
          break;
        case 'slam':
          if (e.st === 'wind') { if (e.t > 0.7) { e.st = 'go'; const R = 34 * e.scale; this.areaHitPlayers(e.x, e.y, R, e.dmg * e.scale); this.ev({ t: 'boom', x: e.x, y: e.y, r: R, c: '#8d9b87', small: true }); this.ev({ t: 'shake', p: 4 }); e.cd = 2; } }
          else if (d < 34 && e.cd <= 0) { e.st = 'wind'; e.t = 0; this.ev({ t: 'warnC', x: e.x, y: e.y, r: 34 * e.scale, dur: 0.7 }); }
          this.contact(e, 0.6);
          break;
        case 'ring':
          if (e.cd <= 0 && d < 170) { e.cd = 2.4; const off = e.t; for (let k = 0; k < 8; k++) this.enemyShoot(e, off + (k / 8) * TAU, 70, 0.8); this.ev({ t: 'sfx', s: 'eshoot' }); }
          break;
        case 'howl':
          if (e.cd <= 0 && d < 140) { e.cd = 4.5; for (const o of this.enemies) if (dist2(o.x, o.y, e.x, e.y) < 100 * 100) o.buff = 3; this.ev({ t: 'howl', x: e.x, y: e.y }); }
          this.contact(e);
          break;
        case 'seq':
          if (e.cd <= 0 && d < 180) {
            e.seq = (e.seq % 4) + 1; e.cd = 1.4;
            const n = e.seq;
            for (let k = 0; k < n; k++) this.enemyShoot(e, ang + (k - (n - 1) / 2) * 0.18, 110, 0.7, { col: '#a9d6ff' });
          }
          break;
        case 'shield':
          if (e.cd <= 0 && d < 200) { e.cd = 5; for (const o of this.enemies) if (o !== e && dist2(o.x, o.y, e.x, e.y) < 110 * 110) { o.shield = o.maxhp * 0.3; this.ev({ t: 'shieldOn', id: o.id, x: o.x, y: o.y }); } this.enemyShoot(e, ang, 120, 0.8, { col: '#bde0fe' }); }
          break;
        case 'trail':
          if (e.cd <= 0) { e.cd = 0.45; this.areas.push({ id: nid(), kind: 'fire', team: 'e', x: e.x, y: e.y, r: 10, life: 2.5, t: 0, tick: 0.3, dmg: e.dmg * 0.35, c: '#ff6b3d' }); }
          this.contact(e);
          break;
        case 'laser':
          if (e.st === 'aim') { if (e.t > 0.85) { e.st = 'fire'; const a2 = e.lA; this.beamHit(e, a2, 230, e.dmg); e.cd = 3; } }
          else if (e.cd <= 0 && d < 200 && los(lvl, e.x, e.y, tgt.x, tgt.y)) { e.st = 'aim'; e.t = 0; e.lA = ang; this.ev({ t: 'warnL', x: e.x, y: e.y, a: ang, len: 230, dur: 0.85 }); }
          break;
      }
    }
  }
  beamHit(e, a, len, dmg) {
    const x1 = e.x + Math.cos(a) * len, y1 = e.y + Math.sin(a) * len;
    this.ev({ t: 'beam', x0: e.x, y0: e.y, x1, y1, c: e.boss ? BOSSES[e.boss].col : '#ff4d6d', w: 6 });
    for (const p of this.players.values()) {
      if (p.down) continue;
      const t = clamp(((p.x - e.x) * Math.cos(a) + (p.y - e.y) * Math.sin(a)) / len, 0, 1);
      const cx = e.x + Math.cos(a) * len * t, cy = e.y + Math.sin(a) * len * t;
      if (dist2(cx, cy, p.x, p.y) < (p.r + 5) ** 2) this.hurtPlayer(p, dmg);
    }
  }
  contact(e, mul = 1) {
    if (e.contactCd > 0) return;
    for (const p of this.players.values()) if (!p.down && dist2(p.x, p.y, e.x, e.y) < (p.r + e.r * e.scale) ** 2) { if (this.hurtPlayer(p, e.dmg * mul)) e.contactCd = 0.8; }
  }
  wander(e, dt) {
    if (e.ai === 'still' || e.ai === 'mimic') return;
    if (!e.wa || e.t > 2) { e.wa = rand() * TAU; e.t = 0; }
    if (e.t < 0.8) moveCircle(this.lvl, e, Math.cos(e.wa) * e.spd * 0.3 * dt, Math.sin(e.wa) * e.spd * 0.3 * dt, e.r);
  }
  seek(e, tgt, spd, dt, away) {
    const lvl = this.lvl;
    let ax, ay;
    const direct = e.fly || dist2(e.x, e.y, tgt.x, tgt.y) < 50 * 50 || away;
    if (direct || !this.flow) { const a = angTo(e.x, e.y, tgt.x, tgt.y); ax = Math.cos(a); ay = Math.sin(a); }
    else {
      const W = lvl.W, tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS);
      let best = this.flow[ty * W + tx], bx = 0, by = 0;
      if (best < 0) best = 9999;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const v = this.flow[(ty + dy) * W + tx + dx];
        if (v >= 0 && v < best && (dx === 0 || dy === 0 || (tileAt(lvl, tx + dx, ty) !== WALL && tileAt(lvl, tx, ty + dy) !== WALL))) { best = v; bx = dx; by = dy; }
      }
      if (!bx && !by) { const a = angTo(e.x, e.y, tgt.x, tgt.y); ax = Math.cos(a); ay = Math.sin(a); }
      else { const cx = (tx + bx + 0.5) * TS, cy = (ty + by + 0.5) * TS, a = angTo(e.x, e.y, cx, cy); ax = Math.cos(a); ay = Math.sin(a); }
    }
    const s = away ? -Math.abs(spd) : spd;
    e.vx = ax * s; e.vy = ay * s;
    if (e.fly) { e.x += ax * s * dt; e.y += ay * s * dt; e.x = clamp(e.x, TS, (lvl.W - 1) * TS); e.y = clamp(e.y, TS, (lvl.H - 1) * TS); }
    else moveCircle(lvl, e, ax * s * dt, ay * s * dt, e.r * 0.8);
  }

  // ================= 보스 =================
  bossAI(b, tgt, d, dt) {
    const B = BOSSES[b.boss];
    const ang = angTo(b.x, b.y, tgt.x, tgt.y);
    b.face = tgt.x < b.x ? -1 : 1;
    // 페이즈 전환
    if (b.phase === 1 && b.hp < b.maxhp * 0.5) { b.phase = 2; b.patT = 1.2; b.st = 'idle'; this.ev({ t: 'phase', x: b.x, y: b.y, c: B.col }); this.ev({ t: 'shake', p: 10 }); this.ev({ t: 'flash', a: 0.5 }); this.ev({ t: 'sfx', s: 'roar' }); if (b.boss === 'mother') this.motherClones(b); }
    if (b.boss === 'null' && b.phase === 2 && b.hp < b.maxhp * 0.3) { b.phase = 3; this.ev({ t: 'dark', on: true }); this.ev({ t: 'phase', x: b.x, y: b.y, c: B.col }); this.ev({ t: 'flash', a: 1 }); }
    const fast = b.phase >= 2 ? 0.75 : 1;
    // 이동 중인 패턴
    if (b.st === 'charge') {
      moveCircle(this.lvl, b, b.vx * dt, b.vy * dt, b.r * 0.8) && (b.st = 'idle', this.ev({ t: 'shake', p: 8 }), this.ev({ t: 'boom', x: b.x, y: b.y, r: 30, c: B.col, small: true }));
      this.contact(b, 1.2);
      b.chT -= dt; if (b.chT <= 0) b.st = 'idle';
      return;
    }
    if (b.st === 'wait') { b.waitT -= dt; if (b.waitT <= 0) { b.st = 'idle'; b.go && b.go(); b.go = null; } this.contact(b, 0.8); return; }
    // 평소: 천천히 접근
    if (d > 70) this.seek(b, tgt, b.spd * (b.phase >= 2 ? 1.25 : 1), dt);
    this.contact(b, 0.8);
    b.patT -= dt;
    if (b.patT > 0) return;
    const pick = (arr) => arr[(rand() * arr.length) | 0];
    const later = (t, fn) => { b.st = 'wait'; b.waitT = t; b.go = fn; };
    const charge = () => { this.ev({ t: 'warnL', x: b.x, y: b.y, a: ang, len: 160, dur: 0.6, w: b.r }); later(0.6, () => { b.st = 'charge'; b.chT = 0.9; b.vx = Math.cos(ang) * 260; b.vy = Math.sin(ang) * 260; this.ev({ t: 'sfx', s: 'dash' }); }); };
    const spread = (n, sp, spd, col) => { for (let k = 0; k < n; k++) this.enemyShoot(b, ang + (k - (n - 1) / 2) * sp, spd, 0.7, { col }); this.ev({ t: 'sfx', s: 'eshoot' }); };
    const ring = (n, spd, off = 0, col) => { for (let k = 0; k < n; k++) this.enemyShoot(b, off + (k / n) * TAU, spd, 0.6, { col }); this.ev({ t: 'sfx', s: 'eshoot' }); };
    const telegraphCircles = (pts, r, delay, fx, col) => { for (const [x, y] of pts) { this.areas.push({ id: nid(), kind: 'ewarn', team: 'e', x, y, r, life: delay + 0.1, t: 0, delay, dmg: b.dmg * 1.1, c: col || B.col, fx }); this.ev({ t: 'warnC', x, y, r, dur: delay }); } };
    const summon = (types, n) => { for (let k = 0; k < n; k++) { const a2 = rand() * TAU, s = this.spawnEnemy(pick(types), b.x + Math.cos(a2) * 40, b.y + Math.sin(a2) * 40, false, { aggro: true }); this.ev({ t: 'summon', x: s.x, y: s.y, c: B.col }); } };
    const pl = [...this.players.values()].filter((p) => !p.down);
    let id = b.boss;
    if (id === 'null') id = ['counter', 'mother', 'glacier', 'worm'][(b.pat++) % 4];

    if (id === 'counter') {
      const syms = ['+', '−', '×', '÷'];
      const k = (rand() * 4) | 0;
      const run = () => {
        if (k === 0) { summon(['slime', 'goblin', 'bat'], b.phase >= 2 ? 3 : 2); }
        else if (k === 1) charge();
        else if (k === 2) { for (let w = 0; w < (b.phase >= 2 ? 3 : 2); w++) this.timers.push({ at: this.time + w * 0.35, fn: () => { for (let q = 0; q < 8; q++) this.enemyShoot(b, (q / 8) * TAU + (w % 2) * (Math.PI / 8), 95, 0.6, { col: '#ffd166' }); } }); }
        else { for (let q = 0; q < 5; q++) this.enemyShoot(b, ang + (q - 2) * 0.3, 100, 0.7, { col: '#ffd166', esplit: true }); }
      };
      if (b.phase >= 2) { this.ev({ t: 'bsym', id: b.id, s: syms[k], c: B.col }); later(0.9, run); }
      else if (k === 3) spread(7, 0.2, 110, '#ffd166'); else run();
      b.patT = 2.4 * fast;
    } else if (id === 'mother') {
      const k = (rand() * 3) | 0;
      if (k === 0) { const pts = []; for (let q = 1; q <= 7; q++) pts.push([b.x + Math.cos(ang) * q * 22, b.y + Math.sin(ang) * q * 22]); pts.forEach((pt, q) => this.timers.push({ at: this.time + q * 0.08, fn: () => telegraphCircles([pt], 12, 0.55, 'spike', '#5ef2c2') })); }
      else if (k === 1) { for (const p of pl) this.areas.push({ id: nid(), kind: 'poison', team: 'e', x: p.x + (rand() - 0.5) * 30, y: p.y + (rand() - 0.5) * 30, r: 30, life: 4, t: 0, tick: 0.6, dmg: b.dmg * 0.35, c: '#e07ad8' }); this.ev({ t: 'sfx', s: 'spore' }); }
      else { ring(14, 75, b.t, '#ffafcc'); this.timers.push({ at: this.time + 0.4, fn: () => ring(14, 75, b.t + 0.22, '#ffafcc') }); }
      if (b.phase >= 2 && !this.enemies.some((o) => o.clone) && rand() < 0.35) this.motherClones(b);
      b.patT = 2.2 * fast;
    } else if (id === 'glacier') {
      const k = (rand() * 3) | 0;
      if (b.phase >= 2 && rand() < 0.45) {
        const seq = [1, 2, 6, 24];
        seq.forEach((n, q) => this.timers.push({ at: this.time + q * 0.6, fn: () => { this.ev({ t: 'fsym', x: b.x, y: b.y - 30, n, c: B.col }); if (n === 1) spread(1, 0, 130, '#bde0fe'); else ring(n, n > 6 ? 60 : 100, rand() * TAU, '#bde0fe'); } }));
        b.patT = 3.4;
      } else if (k === 0) {
        later(0.5, () => { for (let q = 0; q < 14; q++) this.timers.push({ at: this.time + q * 0.06, fn: () => this.enemyShoot(b, ang + (rand() - 0.5) * 0.7, 150, 0.45, { col: '#e0f4ff', r: 3 }) }); });
        this.ev({ t: 'warn', x: b.x, y: b.y, a: ang, r: 120, arc: 0.8, dur: 0.5 });
        b.patT = 2.2 * fast;
      } else if (k === 1) { const pts = []; for (const p of pl) for (let q = 0; q < 3; q++) pts.push([p.x + (rand() - 0.5) * 60, p.y + (rand() - 0.5) * 60]); telegraphCircles(pts, 16, 0.8, 'icicle', '#bde0fe'); b.patT = 2 * fast; }
      else { charge(); b.patT = 2.6 * fast; }
    } else if (id === 'worm') {
      const k = (rand() * 3) | 0;
      if (k === 0) {
        const a2 = ang; this.ev({ t: 'warn', x: b.x, y: b.y, a: a2, r: 90, arc: 2.4, dur: 0.6 });
        later(0.6, () => { this.ev({ t: 'eslash', x: b.x, y: b.y, a: a2, r: 90, c: B.col, big: true }); for (const p of pl) if (dist2(p.x, p.y, b.x, b.y) < 92 * 92 && Math.abs(angDiff(a2, angTo(b.x, b.y, p.x, p.y))) < 1.2) this.hurtPlayer(p, b.dmg * 1.2); this.ev({ t: 'shake', p: 7 }); });
        b.patT = 2 * fast;
      } else if (k === 1) {
        for (let q = 0; q < 5; q++) { const x = tgt.x + (rand() - 0.5) * 140, y = tgt.y + (rand() - 0.5) * 140; this.areas.push({ id: nid(), kind: 'fire', team: 'e', x, y, r: 18, life: 4.5, t: 0, tick: 0.9, delay: 0.9, linger: true, dmg: b.dmg * 0.5, c: '#ff6b3d', fx: 'lavaburst' }); this.ev({ t: 'warnC', x, y, r: 18, dur: 0.9 }); }
        b.patT = 2.2 * fast;
      } else {
        for (let q = 0; q < (b.phase >= 2 ? 3 : 2); q++) this.enemyShoot(b, ang + (q - 0.5) * 0.8, 45, 1, { col: '#c77dff', r: 7, life: 6, pull: true, seek: true, pierce: 1 });
        b.patT = 2.6 * fast;
      }
      if (b.phase >= 2 && !this.areas.some((a) => a.kind === 'zone')) {
        for (let q = 0; q < 4; q++) { const slow = q % 2 === 0; this.areas.push({ id: nid(), kind: 'zone', team: 'n', x: this.lvl.W * TS / 2 + Math.cos(q * 1.57 + b.t) * 110, y: this.lvl.H * TS / 2 + Math.sin(q * 1.57 + b.t) * 90, r: 48, life: 8, t: 0, mul: slow ? 0.5 : 1.5, c: slow ? '#70d6ff' : '#ff4d6d' }); }
      }
    }
    if (b.boss === 'null') { b.patT *= b.phase >= 3 ? 0.6 : 0.8; if (b.phase >= 2 && rand() < 0.25) summon(['shade', 'warper', 'wailer'], 2); }
  }
  motherClones(b) {
    for (let k = 0; k < 2; k++) {
      const a2 = rand() * TAU;
      const c = this.spawnEnemy('slime', b.x + Math.cos(a2) * 60, b.y + Math.sin(a2) * 60, false, { boss: 'mother', clone: true, type: 'boss', r: b.r, hp: 1, maxhp: 1, dmg: b.dmg * 0.6, spd: 30, ai: 'boss', atk: 'boss', phase: 2, patT: 2 + k, aggro: true, hidden: false });
      this.ev({ t: 'summon', x: c.x, y: c.y, c: '#5ef2c2' });
    }
    // 본체도 순간이동해 섞임
    const a3 = rand() * TAU; b.x += Math.cos(a3) * 40; b.y += Math.sin(a3) * 40;
    moveCircle(this.lvl, b, 0, 0, b.r);
  }
}

// 적 탄환이 분열하는 경우 (아리스 ÷)
export function postUpdateSplit(sim) {
  for (const pr of sim.projs) if (pr.esplit && pr.life < 2.3 && !pr.didSplit) {
    pr.didSplit = true; pr.esplit = false;
    const a = Math.atan2(pr.vy, pr.vx);
    for (const s of [-0.5, 0.5]) sim.projs.push({ ...pr, id: NID++, vx: Math.cos(a + s) * 100, vy: Math.sin(a + s) * 100, hit: new Set(), hitT: new Map(), didSplit: true });
  }
}
