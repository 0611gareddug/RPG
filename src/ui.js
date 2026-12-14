// HUD, 메뉴, 대화창
import { $, h } from './util.js';
import { L, T } from './i18n.js';
import { JOBS, SKILLS, WEAPONS, ARMORS, ARMOR_SETS, ARMOR_AFFIX, RELICS, CONSUMABLES, RARITY, NPCS, PARTS } from './data.js';
import { iconImg, SPR } from './sprites.js';
import { audio } from './audio.js';

// ---------- 아이템 설명 ----------
export function describe(o, p) {
  if (o.kind === 'skill') {
    const S = SKILLS[o.ref], have = p?.skills.find((s) => s && s.id === o.ref);
    const lvTxt = have ? T('lv_up', { n: Math.min(3, have.lv + 1) }) : T('new_skill');
    return { name: S.name, type: T('t_skill') + ' · ' + lvTxt, ic: S.sym, col: S.color, r: S.part - 1,
      desc: L(S) + (have && have.lv === 2 ? ' → Lv3: ' + L(S.lv3) : '') + `\n${T('mana')} ${S.mana} · ${T('cooldown')} ${S.cd}s` };
  }
  if (o.kind === 'weapon') {
    const W = WEAPONS[o.ref];
    return { name: W.name, type: T('t_weapon') + ' · ' + L(JOBS[W.job].name), img: iconImg(W.job, '#ffd166'), r: Math.min(3, W.tier - 1 < 0 ? 0 : W.tier === 4 ? 3 : W.tier - 1),
      desc: `${T('atk')} ${W.atk}` + (W.d ? '\n' + L(W.d) : '') };
  }
  if (o.kind === 'armor') {
    const A = ARMORS[o.ref], set = ARMOR_SETS[A.set];
    const aff = (o.affix || []).map((i) => L(ARMOR_AFFIX[i])).join(', ');
    return { name: A.name, type: T('t_armor') + ' · ' + T(A.slot), img: iconImg(A.slot, ['#c08b4a', '#80ed99', '#a9d6ff', '#c77dff'][set.part - 1]), r: (o.affix || []).length >= 2 ? 2 : (o.affix || []).length ? 1 : 0,
      desc: `${T('def')} ${A.def}` + (A.d ? ' · ' + L(A.d) : '') + (aff ? '\n+ ' + aff : '') + `\n${L(set.name)} ${T('set_bonus')}: ${L(set.bonus)}` };
  }
  if (o.kind === 'relic') { const R = RELICS[o.ref]; return { name: R.name, type: T('t_relic') + ' · ' + L(RARITY[R.r]), img: iconImg('relic', RARITY[R.r].c), r: R.r, desc: L(R) }; }
  if (o.kind === 'cons') { const C = CONSUMABLES[o.ref]; return { name: C.name, type: T('t_item') + (o.n > 1 ? ' ×' + o.n : ''), img: iconImg(C.icon, '#fff'), r: 0, desc: L(C) }; }
  return { name: T('t_gold'), type: '', img: iconImg('gold', '#ffd166'), r: 0, desc: '+' + o.n };
}
export function card(o, p, extra, onClick) {
  const d = describe(o, p);
  const ic = d.img ? d.img : h('div', { class: 'ic', style: `color:${d.col}` }, d.ic);
  const c = h('button', { class: 'card r' + d.r, onclick: () => { audio.sfx('uiOk'); onClick && onClick(); } },
    h('div', { class: 'row', style: 'align-items:center;gap:8px;flex:0' }, ic, h('div', { style: 'flex:1' }, h('div', { class: 'nm' }, L(d.name)), h('div', { class: 'tp' }, d.type))),
    h('div', { class: 'ds', style: 'white-space:pre-line' }, d.desc), extra || null);
  if (d.col) c.style.setProperty('--rc', d.col);
  return c;
}

// ---------- 메뉴 ----------
export const menu = {
  stack: [],
  open(el, opt = {}) {
    const m = $('#menu'); m.innerHTML = ''; m.append(el); m.classList.remove('hidden'); m.classList.toggle('clear', !!opt.clear);
    this.isOpen = true; this.onClose = opt.onClose; this.modal = !!opt.modal;
    const first = el.querySelector('button:not([disabled])'); if (first && !('ontouchstart' in window)) first.focus({ preventScroll: true });
  },
  close() { const m = $('#menu'); m.classList.add('hidden'); m.innerHTML = ''; this.isOpen = false; const f = this.onClose; this.onClose = null; f && f(); },
};
export function panel(title, ...kids) { return h('div', { class: 'panel px' }, title ? h('h1', null, title) : null, ...kids); }
export function btn(label, fn, cls = '', dis) { return h('button', { class: 'btn ' + cls, disabled: dis, onclick: () => { audio.sfx('ui'); fn(); } }, label); }

// ---------- 토스트 ----------
export function toast(text, col = '#c77dff', big) {
  const el = h('div', { class: 'toast' + (big ? ' big' : ''), style: `--tc:${col}` }, text);
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 2400);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

// ---------- 대화창 ----------
export function dialog(who, lines, col) {
  return new Promise((res) => {
    const d = $('#dialog'); d.classList.remove('hidden');
    let i = 0, typing = null, full = '';
    const show = () => {
      const ln = lines[i];
      d.querySelector('.who').textContent = who; d.querySelector('.who').style.color = col || 'var(--gold)';
      full = L(ln); const el = d.querySelector('.text'); el.textContent = '';
      let n = 0; clearInterval(typing);
      typing = setInterval(() => { n++; el.textContent = full.slice(0, n); if (n % 2 === 0) audio.sfx('text'); if (n >= full.length) { clearInterval(typing); typing = null; } }, 22);
    };
    const next = (e) => {
      e && e.preventDefault();
      if (typing) { clearInterval(typing); typing = null; d.querySelector('.text').textContent = full; return; }
      i++;
      if (i >= lines.length) { d.classList.add('hidden'); d.onclick = null; removeEventListener('keydown', key, true); res(); return; }
      show();
    };
    const key = (e) => { if (['Space', 'Enter', 'KeyC', 'Escape'].includes(e.code)) { e.stopPropagation(); e.preventDefault(); next(); } };
    d.onclick = next; addEventListener('keydown', key, true);
    show();
  });
}

// ---------- HUD ----------
export class HUD {
  constructor() {
    this.c = {}; this.fogT = 0;
    this.el = { hp: $('#hudTL .hp'), mp: $('#hudTL .mp'), ult: $('#hudTL .ult'), gold: $('#gold'), buffs: $('#buffs'), floor: $('#floorLabel'), left: $('#enemyLeft'), team: $('#team'), boss: $('#bossBar'), skill: $('#skillBar'), prompt: $('#prompt'), mini: $('#minimap') };
    this.mx = this.el.mini.getContext('2d');
    this.buildSkills();
  }
  set(k, v, fn) { if (this.c[k] !== v) { this.c[k] = v; fn(v); } }
  buildSkills() {
    const s = this.el.skill; s.innerHTML = '';
    this.slots = [];
    const keys = ['Q', 'E', 'R', 'F'];
    for (let i = 0; i < 4; i++) { const el = h('div', { class: 'slot' }, h('div', { class: 'sym' }), h('div', { class: 'cd' }), h('div', { class: 'cdt' }), h('div', { class: 'key' }, keys[i]), h('div', { class: 'lv' })); s.append(el); this.slots.push(el); }
    s.append(h('div', { class: 'sep' }));
    this.dashSlot = h('div', { class: 'slot small' }, h('div', { class: 'sym' }, '»'), h('div', { class: 'cd' }), h('div', { class: 'key' }, 'SPC'), h('div', { class: 'cnt' }));
    this.ultSlot = h('div', { class: 'slot' }, h('div', { class: 'sym', style: 'color:#ffb703' }, '★'), h('div', { class: 'cd' }), h('div', { class: 'key' }, 'G'));
    s.append(this.dashSlot, this.ultSlot, h('div', { class: 'sep' }));
    this.itemSlots = [0, 1].map((i) => { const el = h('div', { class: 'slot small' }, h('div', { class: 'sym' }), h('div', { class: 'key' }, String(i + 1)), h('div', { class: 'cnt' })); s.append(el); return el; });
  }
  update(me, view, info) {
    if (!me) return;
    const e = this.el;
    this.set('hp', Math.ceil(me.hp) + '/' + me.maxhp, (v) => { e.hp.querySelector('span').textContent = v; e.hp.querySelector('i').style.transform = `scaleX(${Math.max(0, me.hp / me.maxhp)})`; });
    this.set('mp', Math.floor(me.mp) + '/' + me.maxmp, (v) => { e.mp.querySelector('span').textContent = v; e.mp.querySelector('i').style.transform = `scaleX(${Math.max(0, me.mp / me.maxmp)})`; });
    this.set('ult', Math.floor(me.ult), (v) => { e.ult.querySelector('i').style.transform = `scaleX(${v / 100})`; e.ult.classList.toggle('ready', v >= 100); });
    this.set('gold', me.gold + '|' + Math.round(me.shards), () => { e.gold.innerHTML = `● ${me.gold} &nbsp; <span style="color:#70d6ff">◆ ${Math.round(me.shards)}</span>`; });
    const buffs = Object.keys(me.buffs || {}).join(',') + (me.cursed ? 'c' : '');
    this.set('buffs', buffs, () => { e.buffs.innerHTML = ''; for (const k in me.buffs) e.buffs.append(h('span', null, { speed: '»', smoke: '☁' }[k] || k)); });
    this.set('floor', info.floorLabel, (v) => { e.floor.textContent = v; });
    this.set('left', info.left, (v) => { e.left.textContent = v; });
    // 스킬
    for (let i = 0; i < 4; i++) {
      const s = me.skills[i], el = this.slots[i];
      const key = s ? s.id + s.lv : '';
      this.set('sk' + i, key, () => { el.querySelector('.sym').textContent = s ? SKILLS[s.id].sym : ''; el.querySelector('.sym').style.color = s ? SKILLS[s.id].color : ''; el.querySelector('.lv').textContent = s && s.lv > 1 ? 'Lv' + s.lv : ''; el.style.borderColor = s ? SKILLS[s.id].color + '88' : ''; });
      const cd = s && s.cd > 0 ? s.cd : 0;
      const cdKey = (cd * 10) | 0;
      this.set('cd' + i, cdKey, () => { el.querySelector('.cd').style.setProperty('--p', cd > 0 ? (cd / s.cdMax) * 100 + '%' : '0%'); el.querySelector('.cdt').textContent = cd > 0 ? (cd < 1 ? cd.toFixed(1) : Math.ceil(cd)) : ''; });
      this.set('nm' + i, s ? me.mp < SKILLS[s.id].mana : false, (v) => el.classList.toggle('nomana', v));
    }
    this.set('dash', me.dashCharges + '/' + me.dashMax + '/' + ((me.dashCd * 10) | 0), () => { this.dashSlot.querySelector('.cnt').textContent = me.dashMax > 1 ? me.dashCharges : ''; this.dashSlot.querySelector('.cd').style.setProperty('--p', me.dashCharges < me.dashMax ? (me.dashCd / 1.2) * 100 + '%' : '0%'); this.dashSlot.style.opacity = me.dashCharges > 0 ? 1 : 0.5; });
    this.set('ultS', me.ult >= 100, (v) => { this.ultSlot.style.borderColor = v ? '#ffb703' : ''; this.ultSlot.style.boxShadow = v ? '0 0 12px #ffb703' : ''; });
    this.set('ultP', Math.floor(me.ult), (v) => this.ultSlot.querySelector('.cd').style.setProperty('--p', (100 - v) + '%'));
    for (let i = 0; i < 2; i++) {
      const it = me.items[i];
      this.set('it' + i, it ? it.id + it.n : '', () => { const el = this.itemSlots[i]; const sym = el.querySelector('.sym'); sym.innerHTML = ''; if (it) { const im = iconImg(CONSUMABLES[it.id].icon, '#fff'); im.style.width = im.style.height = '22px'; sym.append(im); } el.querySelector('.cnt').textContent = it ? it.n : ''; });
    }
    // 보스바
    const boss = view.enemies.find((x) => x.boss && !x.clone);
    this.set('boss', boss ? boss.boss : '', (v) => { e.boss.classList.toggle('hidden', !v); if (v) e.boss.querySelector('.name').textContent = info.bossName || ''; });
    if (boss) this.set('bossHp', Math.ceil(boss.hp), () => { const f = Math.max(0, boss.hp / boss.maxhp); e.boss.querySelector('i').style.transform = `scaleX(${f})`; e.boss.querySelector('b').style.transform = `scaleX(${f})`; });
    // 팀
    const team = view.players.filter((p) => p.id !== me.id);
    this.set('team', team.map((p) => p.id + ':' + Math.ceil(p.hp) + (p.down ? 'd' : '')).join(','), () => {
      e.team.innerHTML = '';
      for (const p of team) e.team.append(h('div', { class: 'tm' }, h('span', { style: `color:${JOBS[p.job].color}` }, (p.down ? '✝ ' : '') + p.name), h('div', { class: 'bar hp' }, h('i', { style: `transform:scaleX(${Math.max(0, p.hp / p.maxhp)})` }))));
    });
    this.set('prompt', info.prompt || '', (v) => { e.prompt.classList.toggle('hidden', !v); e.prompt.textContent = v; e.prompt.className = v ? 'px' : 'hidden'; });
  }
  minimap(lvl, view, me, big) {
    if (!lvl || !lvl.mini) return;
    const x = big ? big.getContext('2d') : this.mx, W = big ? big.width : 96, H = big ? big.height : 96;
    // 탐색 영역 갱신
    for (const p of view.players) {
      const cx = Math.floor(p.x / 16), cy = Math.floor(p.y / 16), R = 7;
      for (let y = cy - R; y <= cy + R; y++) for (let xx = cx - R; xx <= cx + R; xx++) if (xx >= 0 && y >= 0 && xx < lvl.W && y < lvl.H && (xx - cx) ** 2 + (y - cy) ** 2 <= R * R) lvl.seen[y * lvl.W + xx] = 1;
    }
    if (!lvl.fog || this.fogT-- <= 0) {
      this.fogT = 10;
      if (!lvl.fog) { lvl.fog = document.createElement('canvas'); lvl.fog.width = lvl.W; lvl.fog.height = lvl.H; lvl.fogX = lvl.fog.getContext('2d'); lvl.fogD = lvl.fogX.createImageData(lvl.W, lvl.H); }
      const d = lvl.fogD.data; for (let i = 0; i < lvl.W * lvl.H; i++) d[i * 4 + 3] = lvl.seen[i] || lvl.reveal ? 0 : 255;
      lvl.fogX.putImageData(lvl.fogD, 0, 0);
    }
    x.imageSmoothingEnabled = false; x.clearRect(0, 0, W, H);
    let sc, ox, oy;
    if (big) { sc = Math.min(W / lvl.W, H / lvl.H); ox = (W - lvl.W * sc) / 2; oy = (H - lvl.H * sc) / 2; }
    else { sc = 2; ox = W / 2 - (me.x / 16) * sc; oy = H / 2 - (me.y / 16) * sc; }
    x.drawImage(lvl.mini, ox, oy, lvl.W * sc, lvl.H * sc);
    x.drawImage(lvl.fog, ox, oy, lvl.W * sc, lvl.H * sc);
    const dot = (wx, wy, c, s = 2) => { x.fillStyle = c; x.fillRect(Math.round(ox + (wx / 16) * sc - s / 2), Math.round(oy + (wy / 16) * sc - s / 2), s, s); };
    const seen = (wx, wy) => lvl.reveal || lvl.seen[Math.floor(wy / 16) * lvl.W + Math.floor(wx / 16)];
    if (view.portal) dot(view.portal.x, view.portal.y, '#70d6ff', 4);
    else if (lvl.exit && (lvl.reveal || seen(lvl.exit.x, lvl.exit.y))) dot(lvl.exit.x, lvl.exit.y, '#3a6a8a', 3);
    for (const n of view.npcs) if (seen(n.x, n.y)) dot(n.x, n.y, NPCS[n.npc].col, 3);
    for (const e2 of view.enemies) if (!e2.hidden && (seen(e2.x, e2.y) || view.enemies.length <= 3)) dot(e2.x, e2.y, e2.boss ? '#ff4d6d' : e2.elite ? '#ffd166' : '#ff6b6b', e2.boss ? 4 : 2);
    for (const p of view.players) dot(p.x, p.y, p.id === me.id ? '#ffffff' : JOBS[p.job].color, 3);
  }
}
