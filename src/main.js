// 게임 진입점: 타이틀 · 허브 · 런 · 멀티 로비를 관리한다
import { $, h, clamp, isTouch, dist2, rand } from './util.js';
import { L, T, setLang, getLang } from './i18n.js';
import { JOBS, JOB_IDS, SKILLS, SKILL_UNLOCK_COST, TREE, CONSUMABLES, NPCS, LINES, BOSSES, PARTS, RELICS, WEAPONS, ARMORS } from './data.js';
import { buildSprites, iconImg } from './sprites.js';
import { ENEMIES } from './data.js';
import { generateLevel, renderLevel, TS } from './dungeon.js';
import { Sim, makeInput, stepMovement, startDash, postUpdateSplit, newPlayer, recalc } from './sim.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { HUD, menu, panel, btn, card, toast, dialog, describe } from './ui.js';
import { audio } from './audio.js';
import { NetHost, NetClient } from './net.js';
import { loadSave, writeSave, exportSave, importSave } from './save.js';
import { protect } from './protect.js';

const save = loadSave();
const S = save.settings;
setLang(S.lang);
const applyUI = () => document.documentElement.style.setProperty('--ui', S.ui * (Math.min(innerWidth, innerHeight) < 500 ? 0.85 : 1));
applyUI();
document.body.classList.toggle('touch', isTouch());

buildSprites(ENEMIES, BOSSES);
const renderer = new Renderer($('#screen'), S);
const hud = new HUD();
const input = new Input(renderer, S, (a) => onUI(a));

const G = {
  mode: 'title', role: 'sp', sim: null, myId: 1, paused: false, net: null,
  lobby: [], snap: null, client: null, netEvents: [], snapT: 0, sendT: 0, remoteIn: new Map(), remoteIds: new Set(),
  bossName: '', runFlags: {}, ended: false, bigMap: null,
};
const persist = () => writeSave(save);

// ============== 시뮬레이션 보기 (렌더러가 읽는 형태) ==============
function hostView() {
  const s = G.sim;
  return { players: [...s.players.values()], enemies: s.enemies, projs: s.projs, areas: s.areas, pickups: s.pickups, npcs: s.npcs, portal: s.portal, lvl: s.lvl, hubCore: G.hubCore, lift: G.lift };
}

// ============== 메인 루프 ==============
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, miniT = 0;
let stopT = 0, slowT = 0, slowS = 1;
function loop(now) {
  requestAnimationFrame(loop);
  let rdt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.mode === 'title' || !G.view) { if (G.titleView) { renderer.update(rdt, G.titleView); titleCam(rdt); renderer.draw(G.titleView, rdt); } return; }
  // 자동 품질
  fpsAcc += rdt; fpsN++; fpsT += rdt;
  if (fpsT > 3) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0; if (S.quality === 'auto' && fps < 47 && renderer.qual !== 'low') { renderer.autoQ = renderer.qual === 'high' ? 'mid' : 'low'; renderer.setQuality('auto'); toast(T('quality_drop'), '#9aa0a6'); } }
  // 히트스톱 / 슬로모션 (싱글에서만 실제 시간에 적용)
  const tr = renderer.takeTime();
  if (tr.stop) stopT = Math.max(stopT, tr.stop / 1000);
  if (tr.slow) { slowT = Math.max(slowT, tr.slow); slowS = tr.slowS; }
  let k = 1;
  if (stopT > 0) { stopT -= rdt; k = 0.04; }
  else if (slowT > 0) { slowT -= rdt; k = slowS + (1 - slowS) * Math.max(0, 1 - slowT / 0.25) * 0; }
  const solo = G.role === 'sp';
  const sdt = solo ? rdt * k : rdt;
  const paused = G.paused && solo;

  if (G.role === 'client') clientFrame(rdt, paused);
  else if (G.sim) {
    const me = G.sim.players.get(G.myId);
    const inp = input.frame(me, G.sim.enemies);
    if (menu.isOpen && (menu.modal || solo)) { inp.atk = false; inp.acts = []; inp.mx = inp.my = 0; }
    if (!paused) {
      const inputs = new Map([[G.myId, inp]]);
      for (const [id, ri] of G.remoteIn) { inputs.set(id, { ...ri, acts: ri.acts.splice(0) }); }
      G.sim.update(sdt, inputs, G.remoteIds);
      postUpdateSplit(G.sim);
      flushEvents(G.sim.events);
    }
    if (G.role === 'host') { G.snapT -= rdt; if (G.snapT <= 0) { G.snapT = 0.05; sendSnapshot(); } }
  }
  const view = G.view = G.role === 'client' ? G.cview : hostView();
  if (!view || !view.lvl) return;
  const rdtFx = solo ? rdt * (stopT > 0 ? 0.1 : slowT > 0 ? Math.max(0.3, slowS) : 1) : rdt;
  renderer.update(rdtFx, view);
  view.guide = input.guide;
  renderer.draw(view, rdt);
  // HUD
  const me = view.players.find((p) => p.id === G.myId);
  if (me && me.relics?.r_compass && view.lvl) view.lvl.reveal = true;
  if (me && G.mode !== 'title') {
    const near = nearestInteract(me, view);
    G.near = near;
    hud.update(me, view, { floorLabel: floorLabel(), left: G.mode === 'run' && view.enemies.length && !view.enemies.some((e) => e.boss) ? T('enemies_left', { n: view.enemies.length }) : '', bossName: G.bossName, prompt: near ? (isTouch() ? '' : '[C] ') + near.label : me.down ? T('downed') : '' });
    if (isTouch()) input.updateTouch(me, near ? near.label : '');
    miniT -= rdt; if (miniT <= 0) { miniT = 0.1; hud.minimap(view.lvl, view, me, G.bigMap); }
  }
}

function floorLabel() {
  const s = G.role === 'client' ? G.cinfo : G.sim;
  if (!s) return '';
  if (G.mode === 'hub') return T('hub');
  if (s.part === 5) return L(PARTS[4].concept);
  return `PART${s.part} · ${L(PARTS[s.part - 1].concept)} · ${s.floor === 4 ? T('boss_floor') : T('floor', { n: s.floor })}`;
}

// 상호작용 대상
function nearestInteract(me, view) {
  if (me.down) return null;
  let best = null, bd = 26 * 26;
  for (const n of view.npcs) { const d = dist2(n.x, n.y, me.x, me.y); if (d < bd) { bd = d; best = { kind: 'npc', n, label: (n.rescue ? T('rescue') : T('interact')) + ' · ' + L(NPCS[n.npc].name) }; } }
  for (const k of view.pickups) if (k.kind === 'item') { const d = dist2(k.x, k.y, me.x, me.y); if (d < Math.min(bd, 18 * 18)) { bd = d; best = { kind: 'item', k, label: T('pickup') + ' · ' + L(describe(k.o, me).name) }; } }
  if (G.hubCore && dist2(G.hubCore.x, G.hubCore.y, me.x, me.y) < 34 * 34) best = { kind: 'core', label: T('core') };
  if (G.lift && dist2(G.lift.x, G.lift.y, me.x, me.y) < 22 * 22) best = { kind: 'lift', label: T('lift') };
  return best;
}

// ============== 이벤트 처리 ==============
function flushEvents(list) {
  if (!list.length) return;
  const view = hostView();
  for (const e of list) handleEvent(e, view);
  if (G.role === 'host') for (const e of list) G.netEvents.push(e);
  list.length = 0;
}
function handleEvent(e, view) {
  renderer.onEvent(e, view);
  const mine = e.pid == null || e.pid === G.myId;
  switch (e.t) {
    case 'level':
      if (G.role === 'client') { const lvl = generateLevel(e.seed, e.part, e.floor, e.kind); G.clvl = lvl; G.cinfo = { part: e.part, floor: e.floor, kind: e.kind }; G.resync = true; renderer.setLevel(lvl); G.cview.lvl = lvl; }
      else renderer.setLevel(G.sim.lvl);
      audio.playMusic(e.kind === 'boss' ? 'boss' : e.part);
      if (e.part >= 2) save.flags.part2 = true;
      G.bossName = '';
      menu.isOpen && !menu.keep && menu.close();
      break;
    case 'toast': if (mine) toast(typeof e.text === 'string' ? T(e.text) : L(e.text), e.c, e.big); break;
    case 'boss': G.bossName = L(e.name); toast(L(e.name), '#ff4d6d', true); setTimeout(() => toast('“' + L(e.line) + '”', '#ffd6de'), 900); break;
    case 'line': toast('“' + L(e.text) + '”', '#ffe9a8', true); break;
    case 'bossDead': save.flags['boss' + e.part] = true; checkUnlocks(); persist(); break;
    case 'rewards': if (e.pid === G.myId) openRewards(e.list); break;
    case 'shop': if (e.pid === G.myId && G.shopOpen) openShop(G.shopOpen); break;
    case 'gamble': if (e.pid === G.myId) toast(e.win ? T('gamble_win') + ' · ' + L(RELICS[e.win].name) : T('gamble_lose'), e.win ? '#ffd166' : '#9aa0a6', true); break;
    case 'rescued': save.flags[e.npc] = true; persist(); toast(T('rescued', { n: L(NPCS[e.npc].name) }), NPCS[e.npc].col); break;
    case 'nomana': if (mine) { audio.sfx('nomana'); toast(T('full_mana'), '#4cc9f0'); } break;
    case 'runEnd': endRun(e); break;
  }
}
function checkUnlocks() {
  const f = save.flags;
  const msgs = [];
  if (f.boss1 && !f._mage) { f._mage = true; msgs.push(L(JOBS.mage.name)); }
  if (f.part2 && !f._archer) { f._archer = true; msgs.push(L(JOBS.archer.name)); }
  if (f.boss2 && !f._priest) { f._priest = true; msgs.push(L(JOBS.priest.name)); }
  for (const m of msgs) setTimeout(() => toast(T('new_unlock', { n: m }), '#ffd166', true), 1500);
}
function jobUnlocked(j) { const u = JOBS[j].unlock; return !u || (u === 'boss1' && save.flags.boss1) || (u === 'part2' && save.flags.part2) || (u === 'boss2' && save.flags.boss2); }
function metaFor() { return { tree: save.tree, unlocked: save.unlocked, flags: save.flags, starters: save.starters }; }

// ============== UI 동작 ==============
function onUI(a) {
  audio.init();
  if (a === 'pause') {
    if (G.bigMap) return closeMap();
    if ($('#dialog').classList.contains('hidden') === false) return;
    if (menu.isOpen) { if (!menu.modal) menu.close(); return; }
    if (G.mode === 'run' || G.mode === 'hub') openPause();
    return;
  }
  if (G.mode !== 'run' && G.mode !== 'hub') return;
  if (a === 'inv') { if (menu.isOpen) { if (!menu.modal) menu.close(); } else openInventory(); return; }
  if (a === 'map') { if (G.bigMap) closeMap(); else openMap(); return; }
  if (a === 'use' && !menu.isOpen && $('#dialog').classList.contains('hidden')) interact();
}
function cmd(c) { if (G.role === 'client') G.client.send({ t: 'cmd', c }); else G.sim.command(G.myId, c); }
function myPlayer() { return G.view?.players.find((p) => p.id === G.myId); }

async function interact() {
  const me = myPlayer(); const n = G.near; if (!n || !me) return;
  if (n.kind === 'item') {
    const o = n.k.o;
    if (o.kind === 'skill' && !me.skills.some((s) => s && s.id === o.ref) && me.skills.every((s) => s)) return askSlot(o, (slot) => cmd({ cmd: 'take', id: n.k.id, slot }));
    cmd({ cmd: 'take', id: n.k.id });
    return;
  }
  if (n.kind === 'lift') return startSoloRun();
  if (n.kind === 'core') { const lit = G.hubCore.lit; await dialog(T('core'), [{ ko: `코어 고리 ${lit}/5 점등. ${lit >= 5 ? '완전히 재가동되었다.' : '보스를 쓰러뜨리면 고리가 켜진다.'}`, en: `Core rings lit: ${lit}/5. ${lit >= 5 ? 'Fully online.' : 'Defeat bosses to light the rings.'}` }], '#ffe9a8'); return; }
  const npc = n.n, N = NPCS[npc.npc], who = L(N.name);
  if (G.mode === 'hub') return hubNpc(npc.npc);
  switch (npc.npc) {
    case 'register': await dialog(who, [LINES.register], N.col); G.shopOpen = npc.id; openShop(npc.id); break;
    case 'moss': {
      if (npc.usedMe) return dialog(who, [LINES.moss], N.col);
      await dialog(who, [LINES.moss], N.col);
      menu.open(panel(who, h('p', null, L(N.role)), btn(T('rest_heal'), () => { cmd({ cmd: 'rest', npc: npc.id, opt: 0 }); npc.usedMe = true; menu.close(); }), btn(T('rest_max'), () => { cmd({ cmd: 'rest', npc: npc.id, opt: 1 }); npc.usedMe = true; menu.close(); }), btn(T('close'), () => menu.close(), 'center')));
      break;
    }
    case 'gambler':
      await dialog(who, [LINES.gambler], N.col);
      menu.open(panel(who, btn(T('gamble_gold'), () => cmd({ cmd: 'gamble', npc: npc.id, opt: 0 })), btn(T('gamble_hp'), () => cmd({ cmd: 'gamble', npc: npc.id, opt: 1 })), btn(T('close'), () => menu.close(), 'center')));
      break;
    case 'anvil':
      if (npc.rescue) { await dialog(who, [LINES.anvil_rescue], N.col); cmd({ cmd: 'rescue', npc: npc.id }); break; }
      openAnvil(npc);
      break;
    case 'echo': await dialog(who, [LINES.echo[npc.part] || LINES.echo[1]], N.col); break;
  }
}
function openAnvil(npc) {
  const me = myPlayer();
  const up = me.weapon.up, cost = [60, 110, 170][up];
  menu.open(panel(L(NPCS.anvil.name), h('p', null, L(WEAPONS[me.weapon.id].name) + (up ? ' +' + up : '')),
    cost ? btn(T('upgrade', { n: up + 1, c: cost }), () => { cmd({ cmd: 'upgrade' }); setTimeout(() => openAnvil(npc), 120); }, '', me.gold < cost) : h('p', null, T('maxed')),
    btn(T('close'), () => menu.close(), 'center')));
}
function openShop(npcId) {
  const view = G.view, npc = view.npcs.find((n) => n.id === npcId); const me = myPlayer();
  if (!npc || !me) return;
  const cards = h('div', { class: 'cards' });
  npc.stock.forEach((it, i) => {
    const o = { kind: it.kind, ref: it.ref, n: 1 };
    const c = card(o, me, h('div', { class: 'pr' }, it.sold ? T('sold') : '● ' + it.price), () => {
      if (it.sold) return; if (me.gold < it.price) return toast(T('no_gold'), '#ff4d6d');
      if (o.kind === 'skill' && !me.skills.some((s) => s && s.id === o.ref) && me.skills.every((s) => s)) return askSlot(o, (slot) => { cmd({ cmd: 'buy', npc: npcId, idx: i, slot }); setTimeout(() => openShop(npcId), 150); });
      cmd({ cmd: 'buy', npc: npcId, idx: i }); setTimeout(() => openShop(npcId), 150);
    });
    if (it.sold) c.style.opacity = 0.4;
    cards.append(c);
  });
  menu.open(panel(T('shop') + ' · ● ' + me.gold, cards, btn(T('close'), () => { G.shopOpen = null; menu.close(); }, 'center')), { onClose: () => (G.shopOpen = null) });
}
function askSlot(o, done) {
  const me = myPlayer();
  const box = h('div', { class: 'cards' });
  me.skills.forEach((s, i) => box.append(card({ kind: 'skill', ref: s.id }, null, h('div', { class: 'pr' }, 'Lv' + s.lv + ' → ' + SKILLS[o.ref].sym), () => { menu.close(); done(i); })));
  menu.open(panel(T('replace_skill'), card(o, me), box, btn(T('cancel'), () => menu.close(), 'center')), { modal: true });
}

// ---------- 보상 ----------
function openRewards(list) {
  const me = myPlayer() || G.sim?.players.get(G.myId);
  const pick = (i, slot) => { cmd({ cmd: 'reward', idx: i, slot }); menu.close(); if (G.role !== 'sp') menu.open(panel(T('wait_others'), h('p', null, '...')), { modal: true }); };
  const cards = h('div', { class: 'cards' });
  list.forEach((o, i) => cards.append(card(o, me, null, () => {
    if (o.kind === 'skill' && !me.skills.some((s) => s && s.id === o.ref) && me.skills.every((s) => s)) {
      const box = h('div', { class: 'cards' });
      me.skills.forEach((s, k) => box.append(card({ kind: 'skill', ref: s.id }, null, h('div', { class: 'pr' }, 'Lv' + s.lv + ' → ' + SKILLS[o.ref].sym), () => pick(i, k))));
      menu.open(panel(T('replace_skill'), box, btn(T('back'), () => openRewards(list), 'center')), { modal: true });
      return;
    }
    pick(i);
  })));
  const hasReroll = me.items.some((x) => x && x.id === 'c_reroll');
  menu.open(panel(T('choose_reward'), cards, h('div', { class: 'row' }, hasReroll ? btn(T('reroll'), () => cmd({ cmd: 'reward', reroll: true }), 'center') : null, btn(T('skip'), () => pick(-1), 'center'))), { modal: true });
  menu.keep = true; setTimeout(() => (menu.keep = false), 50);
}

// ---------- 인벤토리 / 지도 / 일시정지 ----------
function openInventory() {
  const me = myPlayer(); if (!me) return;
  const W = WEAPONS[me.weapon.id];
  const sec = (title, ...k) => h('div', null, h('h2', { style: 'margin-top:10px' }, title), h('div', { class: 'inv' }, ...k));
  const ent = (o, extra) => { const d = describe(o, null); return h('div', { class: 'r' + d.r, style: `--rc:${d.col || ''}` }, h('b', null, L(d.name) + (extra || '')), h('div', { style: 'color:#a99cc4;white-space:pre-line' }, d.desc)); };
  menu.open(panel(T('inventory'),
    h('div', { class: 'kv' }, h('b', null, L(JOBS[me.job].name)), h('span', null, `${T('hp')} ${Math.ceil(me.hp)}/${me.maxhp} · ${T('mp')} ${Math.floor(me.mp)}/${me.maxmp} · ${T('def')} ${me.def ?? '-'} · ${T('crit')} ${Math.round((me.crit || 0) * 100)}%`)),
    sec(T('skills'), ...me.skills.filter(Boolean).map((s) => ent({ kind: 'skill', ref: s.id }, ' Lv' + s.lv))),
    sec(T('weapon'), ent({ kind: 'weapon', ref: me.weapon.id }, me.weapon.up ? ' +' + me.weapon.up : '')),
    sec(T('armor'), ...['head', 'body', 'feet'].map((sl) => me.armor[sl] ? ent({ kind: 'armor', ref: me.armor[sl].id, affix: me.armor[sl].affix }) : h('div', null, T(sl) + ': ' + T('none')))),
    sec(T('relics'), ...(Object.keys(me.relics).length ? Object.entries(me.relics).map(([id, n]) => ent({ kind: 'relic', ref: id }, n > 1 ? ' ×' + n : '')) : [h('div', null, T('none'))])),
    btn(T('close'), () => menu.close(), 'center')));
}
function openMap() {
  const c = h('canvas', { width: 300, height: 240, style: 'width:min(80vw,600px);height:auto;image-rendering:pixelated;border:2px solid var(--line)' });
  G.bigMap = c;
  menu.open(panel(floorLabel(), c, btn(T('close'), () => closeMap(), 'center')), { onClose: () => (G.bigMap = null) });
}
function closeMap() { G.bigMap = null; menu.close(); }
function openPause() {
  G.paused = true;
  menu.open(panel(T('paused'),
    btn(T('resume'), () => menu.close(), 'primary'),
    btn(T('inventory'), () => { menu.close(); openInventory(); }),
    btn(T('settings'), () => openSettings(() => openPause())),
    h('p', null, T('controls_pc')),
    G.mode === 'run' ? btn(T('giveup'), () => { if (confirm(T('sure_giveup'))) { menu.close(); giveUp(); } }) : btn(T('to_title'), () => { menu.close(); toTitle(); }),
  ), { onClose: () => (G.paused = false) });
}
function giveUp() {
  if (G.role === 'client') { G.client.close(); toTitle(); return; }
  const st = G.sim.endStats();
  endRun({ t: 'runEnd', win: false, giveup: true, ...st });
}

// ---------- 설정 ----------
function openSettings(back) {
  const row = (label, ctrl) => h('div', { class: 'setting' }, h('span', null, label), ctrl);
  const sel = (key, opts, after) => { const s = h('select', { onchange: (e) => { S[key] = e.target.value; persist(); after && after(); } }, ...opts.map(([v, l]) => h('option', { value: v, selected: S[key] === v }, l))); return s; };
  const tog = (key, after) => { const b = h('button', { class: 'btn center', style: 'width:90px;margin:0', onclick: () => { S[key] = !S[key]; b.textContent = S[key] ? T('on') : T('off'); persist(); after && after(); } }, S[key] ? T('on') : T('off')); return b; };
  const rng = (key, min, max, step, after) => h('input', { type: 'range', min, max, step, value: S[key], oninput: (e) => { S[key] = +e.target.value; persist(); after && after(); } });
  const code = h('textarea', { placeholder: 'save code' });
  const p = panel(T('settings'),
    row(T('s_lang'), sel('lang', [['ko', '한국어'], ['en', 'English']], () => { setLang(S.lang); openSettings(back); hud.c = {}; })),
    row(T('s_quality'), sel('quality', [['auto', T('q_auto')], ['high', T('q_high')], ['mid', T('q_mid')], ['low', T('q_low')]], () => renderer.setQuality(S.quality))),
    row(T('s_shake'), tog('shake')), row(T('s_flash'), tog('flash')), row(T('s_dmgnum'), tog('dmgnum')),
    row(T('s_music'), rng('music', 0, 1, 0.05, () => audio.setVol(S.music, S.sfx))), row(T('s_sfx'), rng('sfx', 0, 1, 0.05, () => audio.setVol(S.music, S.sfx))),
    row(T('s_ui'), rng('ui', 0.8, 1.4, 0.05, applyUI)),
    isTouch() ? row(T('s_aim'), sel('aim', [['auto', T('aim_auto')], ['twin', T('aim_twin')]], () => input.buildTouch())) : null,
    isTouch() ? row(T('s_btn'), rng('btnSize', 0.8, 1.4, 0.05, () => input.buildTouch())) : null,
    isTouch() ? row(T('s_opacity'), rng('btnOpacity', 0.3, 1, 0.05, () => input.buildTouch())) : null,
    h('h2', { style: 'margin-top:12px' }, T('s_save')), code,
    h('div', { class: 'row' }, btn(T('export'), () => { code.value = exportSave(save); code.select(); try { navigator.clipboard.writeText(code.value); toast(T('copied')); } catch (e) {} }, 'center'),
      btn(T('import'), () => { try { const s2 = importSave(code.value); Object.assign(save, s2); persist(); toast(T('imported'), '#80ed99'); setTimeout(() => location.reload(), 600); } catch (e) { toast(T('bad_code'), '#ff4d6d'); } }, 'center')),
    btn(T('back'), () => (back ? back() : menu.close()), 'center'));
  menu.open(p, { onClose: menu.onClose });
}

// ============== 타이틀 ==============
function titleScene() {
  const lvl = generateLevel(777, 2, 0, 'hub');
  renderLevel(lvl); renderer.setLevel(lvl); renderer.localId = -1;
  G.titleView = { players: [], enemies: [], projs: [], areas: [], pickups: [], npcs: [], lvl, hubCore: { x: 17 * TS, y: 12 * TS, lit: 3 } };
  renderer.cam.x = 17 * TS; renderer.cam.y = 11 * TS;
}
function titleCam(dt) { const t = performance.now() / 1000; G.titleView.players = []; renderer.cam.tx = 17 * TS + Math.sin(t * 0.2) * 60; renderer.cam.ty = 11 * TS + Math.cos(t * 0.15) * 30; renderer.cam.x += (renderer.cam.tx - renderer.cam.x) * dt; renderer.cam.y += (renderer.cam.ty - renderer.cam.y) * dt; }
function toTitle() {
  if (G.net) { G.net.close(); G.net = null; } if (G.client) { G.client.close(); G.client = null; }
  G.mode = 'title'; G.role = 'sp'; G.sim = null; G.view = null; G.hubCore = null; G.lift = null; G.paused = false;
  $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden'); $('#pauseBtn').classList.add('hidden');
  input.enabled = false;
  titleScene(); audio.playMusic('title');
  showTitle();
}
function showTitle() {
  menu.open(h('div', { class: 'panel title' },
    h('div', { class: 'syms' }, '+ − × ÷ ^ √ π ! Σ ∞'),
    h('div', { class: 'logo' }, 'OPERATOR CORE'),
    h('div', { class: 'sub' }, T('title_sub')),
    btn(T('single'), () => { audio.init(); enterHub(); }, 'primary center'),
    h('div', { class: 'row' }, btn(T('host'), () => { audio.init(); openLobby(true); }, 'center'), btn(T('join'), () => { audio.init(); openJoin(); }, 'center')),
    btn(T('settings'), () => openSettings(showTitle), 'center'),
    h('p', { style: 'font-size:10px;margin-top:14px' }, `◆ ${Math.round(save.shards)} · ${save.flags.victory ? '★' : ''}`)), { modal: true });
  // 초대 링크로 들어온 경우
  const q = new URLSearchParams(location.search).get('room');
  if (q && !G.autoJoined) { G.autoJoined = true; openJoin(q); }
}

// ============== 허브 ==============
function enterHub() {
  menu.close();
  G.mode = 'hub'; G.role = 'sp'; G.myId = 1; renderer.localId = 1;
  if (!jobUnlocked(save.job)) save.job = 'sword';
  const sim = (G.sim = new Sim());
  sim.startHub(1, save.job, metaFor());
  const n = (npc, tx, ty) => ({ id: 1000 + tx * 31 + ty, npc, x: (tx + 0.5) * TS, y: (ty + 0.5) * TS });
  sim.npcs = [n('shift', 12, 12)];
  if (save.flags.firstRun) sim.npcs.push(n('tangent', 23, 9));
  if (save.flags.part2) sim.npcs.push(n('register', 9, 16));
  if (save.flags.anvil) sim.npcs.push(n('anvil', 25, 16));
  G.hubCore = { x: 17 * TS, y: 11 * TS, lit: [1, 2, 3, 4, 5].filter((k) => save.flags['boss' + k]).length };
  G.lift = { x: 17 * TS, y: 20 * TS };
  const p = sim.players.get(1); p.x = 17 * TS; p.y = 18 * TS;
  renderer.setLevel(sim.lvl); sim.lvl.reveal = true;
  audio.playMusic('hub');
  $('#hud').classList.remove('hidden'); $('#bossBar').classList.add('hidden');
  if (isTouch()) { $('#touch').classList.remove('hidden'); $('#fsBtn').classList.remove('hidden'); }
  if (isTouch()) $('#pauseBtn').classList.remove('hidden');
  input.enabled = true; G.view = hostView();
  if (!save.flags.shiftMet) { save.flags.shiftMet = true; persist(); setTimeout(() => dialog(L(NPCS.shift.name), LINES.shift_first, NPCS.shift.col).then(() => toast(T('hub_hint'), '#70d6ff')), 600); }
}
async function hubNpc(id) {
  const N = NPCS[id], who = L(N.name);
  if (id === 'shift') {
    await dialog(who, [LINES.shift_idle[(rand() * 2) | 0]], N.col);
    menu.open(panel(who, btn(T('change_job'), () => openJobPick((j) => { save.job = j; persist(); enterHub(); })),
      save.flags.victory ? btn((save.adv ? '✔ ' : '') + T('adv_on'), () => { save.adv = !save.adv; persist(); menu.close(); toast(T('advanced') + ': ' + (save.adv ? T('on') : T('off')), '#ffb703'); }) : null,
      btn(T('close'), () => menu.close(), 'center')));
  } else if (id === 'tangent') { await dialog(who, [LINES.tangent], N.col); openResearch(); }
  else if (id === 'register') { await dialog(who, [LINES.register], N.col); openStarterShop(); }
  else if (id === 'anvil') await dialog(who, [LINES.anvil_hub], N.col);
}
function openJobPick(done, cur) {
  const cards = h('div', { class: 'cards' });
  for (const j of JOB_IDS) {
    const J = JOBS[j], ok = jobUnlocked(j);
    const c = h('button', { class: 'card', style: `--rc:${J.color}`, disabled: !ok, onclick: () => { audio.sfx('uiOk'); menu.close(); done(j); } },
      h('div', { class: 'row', style: 'align-items:center;flex:0' }, iconImg(j, J.color), h('div', null, h('div', { class: 'nm' }, L(J.name)), h('div', { class: 'tp' }, `${T('hp')} ${J.hp} · ${T('mp')} ${J.mp}`))),
      ok ? h('div', { class: 'ds' }, `${T('basic')}: ${L(J.basic)}\n${T('passive')}: ${L(J.passive)}\n${T('ult')}: ${L(J.ult.name)} - ${L(J.ult)}\n${T('start_skill')}: ${SKILLS[J.start].sym} ${L(SKILLS[J.start].name)}`) : h('div', { class: 'ds' }, '🔒 ' + T('unlock_' + J.unlock)));
    c.querySelector('.ds').style.whiteSpace = 'pre-line';
    if ((cur || save.job) === j) c.style.outline = '2px solid #fff';
    if (!ok) c.style.opacity = 0.45;
    cards.append(c);
  }
  menu.open(panel(T('choose_job'), cards, btn(T('back'), () => menu.close(), 'center')));
}
function openResearch(tab = 'tree') {
  const tabs = h('div', { class: 'tabs' }, btn(T('research'), () => openResearch('tree'), 'center' + (tab === 'tree' ? ' on' : '')), btn(T('unlock_symbols'), () => openResearch('sym'), 'center' + (tab === 'sym' ? ' on' : '')));
  let body;
  if (tab === 'tree') {
    body = h('div', { class: 'tree' }, ...TREE.map((n) => {
      const lv = save.tree[n.id] || 0, cost = n.cost[lv];
      const v = n.fmt.replace('{v}', +(n.per * Math.max(1, lv)).toFixed(2)).replace('{p}', Math.round(n.per * Math.max(1, lv) * 100));
      return h('div', { class: 'node' }, h('div', null, h('b', null, L(n.br) + ' · ' + L(n.name))), h('div', { class: 'pips' }, '■'.repeat(lv) + '□'.repeat(n.max - lv) + ' ' + (lv ? v : '')),
        lv < n.max ? btn('◆ ' + cost, () => { if (save.shards < cost) return toast(T('no_shard'), '#ff4d6d'); save.shards -= cost; save.tree[n.id] = lv + 1; persist(); audio.sfx('shard'); openResearch('tree'); }, 'center', save.shards < cost) : h('div', null, T('max')));
    }));
  } else {
    body = h('div', { class: 'cards' }, ...Object.keys(SKILL_UNLOCK_COST).map((id) => {
      const have = save.unlocked.includes(id), cost = SKILL_UNLOCK_COST[id];
      return card({ kind: 'skill', ref: id }, null, h('div', { class: 'pr' }, have ? T('unlocked') : '◆ ' + cost), () => {
        if (have) return; if (save.shards < cost) return toast(T('no_shard'), '#ff4d6d');
        save.shards -= cost; save.unlocked.push(id); persist(); audio.sfx('shard'); openResearch('sym');
      });
    }));
  }
  menu.open(panel(T('research') + ' · ◆ ' + Math.round(save.shards), tabs, body, btn(T('close'), () => menu.close(), 'center')));
}
function openStarterShop() {
  const items = ['c_red', 'c_blue', 'c_smoke', 'c_speed'];
  const cards = h('div', { class: 'cards' }, ...items.map((id) => {
    const cost = Math.round(CONSUMABLES[id].price / 4), n = save.starters[id] || 0;
    return card({ kind: 'cons', ref: id }, null, h('div', { class: 'pr' }, `◆ ${cost} · ×${n}`), () => {
      if (save.shards < cost) return toast(T('no_shard'), '#ff4d6d');
      const total = Object.values(save.starters).reduce((a, b) => a + b, 0);
      if (total >= 4) return; save.shards -= cost; save.starters[id] = n + 1; persist(); audio.sfx('pickup'); openStarterShop();
    });
  }));
  menu.open(panel(T('start_items') + ' · ◆ ' + Math.round(save.shards), cards, btn(T('close'), () => menu.close(), 'center')));
}

// ============== 싱글 런 ==============
function startSoloRun() {
  G.mode = 'run'; G.role = 'sp'; G.hubCore = null; G.lift = null; G.ended = false;
  const sim = (G.sim = new Sim());
  sim.startRun([{ id: 1, name: save.name || 'P1', job: save.job, meta: metaFor() }], save.adv);
  save.starters = {}; persist();
  flushEvents(sim.events);
  G.view = hostView();
  toast(L(JOBS[save.job].name), JOBS[save.job].color);
}

function endRun(e) {
  if (G.ended) return; G.ended = true;
  const mine = e.per?.[G.myId] || { kills: 0, maxHit: 0, shards: 0 };
  const shards = Math.round(mine.shards || 0);
  save.shards += shards; save.flags.firstRun = true;
  if (e.win) save.flags.victory = true;
  if (e.part > save.best.part || (e.part === save.best.part && e.floor > save.best.floor)) { save.best.part = e.part; save.best.floor = e.floor; }
  checkUnlocks(); persist();
  input.enabled = false;
  const mm = Math.floor(e.time / 60), ss = String(Math.floor(e.time % 60)).padStart(2, '0');
  const reached = e.part === 5 ? L(PARTS[4].concept) : `PART${e.part} · ${e.floor === 4 ? T('boss_floor') : T('floor', { n: e.floor })}`;
  const show = () => menu.open(panel(e.win ? T('victory') : T('run_over'),
    h('div', { class: 'stats' }, `${T('st_time')}: ${mm}:${ss}`, h('br'), `${T('st_reached')}: ${reached}`, h('br'), `${T('st_kills')}: ${mine.kills}`, h('br'), `${T('st_maxhit')}: ${mine.maxHit}`, h('br'), h('span', { style: 'color:#70d6ff' }, `${T('st_shards')}: ◆ ${shards}`)),
    btn(G.role === 'sp' ? T('to_hub') : T('to_title'), () => { menu.close(); if (G.role === 'sp') enterHub(); else if (G.role === 'host') backToLobby(); else toTitle(); }, 'primary center')), { modal: true });
  setTimeout(async () => {
    if (e.win) { await dialog(L(NPCS.shift.name), LINES.ending, NPCS.shift.col); }
    show();
  }, e.win ? 2500 : 1600);
}

// ============== 멀티 ==============
function lobbyPanel() {
  const me = G.lobby.find((p) => p.id === G.myId);
  const list = h('div', { class: 'players' }, ...G.lobby.map((p) => h('div', { style: `--c:${JOBS[p.job].color}` }, `${p.name}${p.id === G.myId ? ' (' + T('you') + ')' : ''} · ${L(JOBS[p.job].name)}`)));
  const nameIn = h('input', { type: 'text', value: save.name || '', maxlength: 10, placeholder: 'Name', onchange: (e) => { save.name = e.target.value.slice(0, 10); persist(); setMyLobby({ name: save.name || 'P' + G.myId }); } });
  const host = G.role === 'host';
  return panel(host ? T('host') : T('join'),
    host ? h('div', null, h('p', null, T('room_code')), h('div', { class: 'code' }, G.code), h('div', { class: 'row' }, btn(T('copy'), () => { navigator.clipboard?.writeText(G.code); toast(T('copied')); }, 'center'), btn(T('share_link'), () => { navigator.clipboard?.writeText(location.origin + location.pathname + '?room=' + G.code); toast(T('copied')); }, 'center')), h('p', null, T('room_wait'))) : h('p', null, T('waiting_host')),
    h('div', { class: 'setting' }, h('span', null, 'Name'), nameIn),
    h('h2', null, T('players') + ` (${G.lobby.length}/4)`), list,
    btn(T('choose_job') + ' · ' + L(JOBS[me?.job || 'sword'].name), () => openJobPick((j) => { save.job = j; persist(); setMyLobby({ job: j }); refreshLobby(); }, me?.job)),
    host ? btn(T('start'), () => hostStart(), 'primary center') : null,
    btn(T('back'), () => { if (G.net) G.net.close(); if (G.client) G.client.close(); G.net = G.client = null; toTitle(); }, 'center'));
}
function refreshLobby() { if (G.mode === 'lobby') menu.open(lobbyPanel(), { modal: true }); }
function setMyLobby(o) {
  const me = G.lobby.find((p) => p.id === G.myId); if (me) Object.assign(me, o);
  if (G.role === 'host') { G.net.broadcast({ t: 'lobby', list: G.lobby.map(({ meta, ...r }) => r) }); refreshLobby(); }
  else G.client.send({ t: 'hello', name: me.name, job: me.job, meta: metaFor() });
}
async function openLobby() {
  G.mode = 'lobby'; G.role = 'host'; G.myId = 1; renderer.localId = 1;
  menu.open(panel(T('host'), h('p', null, T('connecting'))), { modal: true });
  const net = (G.net = new NetHost({
    onMsg: (id, m) => hostMsg(id, m),
    onLeave: (id) => { G.lobby = G.lobby.filter((p) => p.id !== id); G.remoteIn.delete(id); G.remoteIds.delete(id); if (G.sim && G.sim.players.has(id)) { const p = G.sim.players.get(id); p.down = true; p.hp = 0; G.sim.players.delete(id); toast(p.name + ' ✕', '#9aa0a6'); } if (G.mode === 'lobby') setMyLobby({}); },
    locked: () => G.mode !== 'lobby',
  }));
  try { G.code = await net.open(); }
  catch (e) { menu.open(panel(T('host'), h('p', null, T('net_fail')), btn(T('back'), () => toTitle(), 'center')), { modal: true }); return; }
  if (!jobUnlocked(save.job)) save.job = 'sword';
  G.lobby = [{ id: 1, name: save.name || 'P1', job: save.job, meta: metaFor() }];
  refreshLobby();
}
function hostMsg(id, m) {
  if (m.t === 'hello') {
    let p = G.lobby.find((x) => x.id === id);
    const job = JOBS[m.job] ? m.job : 'sword';
    if (!p) { p = { id }; G.lobby.push(p); }
    Object.assign(p, { name: String(m.name || 'P' + id).slice(0, 10), job, meta: sanitizeMeta(m.meta) });
    setMyLobby({});
  } else if (m.t === 'in') {
    let ri = G.remoteIn.get(id);
    if (!ri) { ri = { ...makeInput(), acts: [] }; G.remoteIn.set(id, ri); }
    ri.mx = +m.mx || 0; ri.my = +m.my || 0; ri.ax = +m.ax || 0; ri.ay = +m.ay || 0; ri.atk = !!m.atk; ri.x = +m.x; ri.y = +m.y;
    if (Array.isArray(m.acts)) for (const a of m.acts.slice(0, 8)) if (typeof a === 'string') ri.acts.push(a);
  } else if (m.t === 'cmd' && G.sim) G.sim.command(id, m.c || {});
}
function sanitizeMeta(m) {
  const t = {}; const tree = m?.tree || {};
  for (const n of TREE) t[n.id] = clamp(+tree[n.id] || 0, 0, n.max);
  return { tree: t, unlocked: (m?.unlocked || []).filter((s) => SKILLS[s]), flags: { anvil: !!m?.flags?.anvil }, starters: {} };
}
function hostStart() {
  if (G.lobby.length < 1) return;
  menu.close();
  G.mode = 'run'; G.ended = false;
  const sim = (G.sim = new Sim());
  G.remoteIds = new Set(G.lobby.filter((p) => p.id !== 1).map((p) => p.id));
  sim.startRun(G.lobby.map((p) => ({ id: p.id, name: p.name, job: p.job, meta: p.id === 1 ? metaFor() : p.meta })), false);
  sim.multi = true;
  G.net.broadcast({ t: 'start', list: G.lobby.map(({ meta, ...r }) => r) });
  flushEvents(sim.events);
  G.view = hostView();
  showGameUI();
}
function backToLobby() { G.mode = 'lobby'; G.sim = null; G.view = null; hideGameUI(); G.net.broadcast({ t: 'lobbyBack' }); G.lobby.forEach((p) => (p.ready = false)); refreshLobby(); }
function showGameUI() { $('#hud').classList.remove('hidden'); if (isTouch()) { $('#touch').classList.remove('hidden'); $('#fsBtn').classList.remove('hidden'); $('#pauseBtn').classList.remove('hidden'); } input.enabled = true; }
function hideGameUI() { $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden'); $('#pauseBtn').classList.add('hidden'); input.enabled = false; }

// 스냅숏 직렬화
const PK = ['bolt', 'arrow', 'divide', 'mark', 'inf', 'ebullet', 'shard', 'ice'];
const r1 = (v) => Math.round(v * 10) / 10;
function sendSnapshot() {
  const s = G.sim; if (!s || !G.net.conns.size) { G.netEvents.length = 0; return; }
  const players = [...s.players.values()].map((p) => ({
    id: p.id, name: p.name, job: p.job, x: r1(p.x), y: r1(p.y), face: p.face, aimX: r1(p.aimX), aimY: r1(p.aimY), hp: r1(p.hp), maxhp: p.maxhp, mp: r1(p.mp), maxmp: p.maxmp, ult: r1(p.ult), shield: r1(p.shield),
    down: p.down, reviveT: r1(p.reviveT), invuln: r1(p.invuln), hurtT: r1(p.hurtT), charging: p.charging, chargeT: r1(p.chargeT), chargeMax: p.chargeMax, light: p.light, wt: p.wt, spinning: p.spinning, channel: p.channel ? p.channel.kind : null,
    gold: p.gold, shards: Math.round(p.shards), skills: p.skills.map((k) => k && { id: k.id, lv: k.lv, cd: r1(k.cd), cdMax: k.cdMax }), items: p.items, dashCharges: p.dashCharges, dashMax: p.dashMax, dashCd: r1(p.dashCd), dashT: r1(p.dashT),
    weapon: p.weapon, armor: p.armor, relics: p.relics, buffs: p.buffs, moving: p.moving, spdMul: p.spdMul, def: p.def, crit: p.crit,
  }));
  const en = s.enemies.map((e) => [e.id, e.boss || e.type, r1(e.x), r1(e.y), e.r, Math.round(e.hp), Math.round(e.maxhp), (e.elite ? 1 : 0) | (e.fly ? 2 : 0) | (e.hitF > 0 ? 4 : 0) | (e.freeze > 0 ? 8 : 0) | (e.curse > 0 ? 16 : 0) | (e.markChain ? 32 : 0) | (e.shield > 0 ? 64 : 0) | (e.root > 0 ? 128 : 0) | (e.hidden ? 256 : 0) | (e.clone ? 512 : 0) | (e.boss ? 1024 : 0), r1(e.scale), e.face, e.st]);
  const pr = s.projs.map((p) => [p.id, PK.indexOf(p.kind), r1(p.x), r1(p.y), Math.round(p.vx), Math.round(p.vy), p.r, p.col]);
  const ar = s.areas.filter((a) => a.kind !== 'ewarn').map((a) => ({ id: a.id, kind: a.kind, x: r1(a.x), y: r1(a.y), r: a.r, t: r1(a.t), life: r1(a.life), n: a.n, c: a.c, mul: a.mul, delay: a.delay, fired: a.fired }));
  const pk = s.pickups.map((k) => [k.id, k.kind, r1(k.x), r1(k.y), k.o || null]);
  const np = s.npcs.map((n) => ({ id: n.id, npc: n.npc, x: n.x, y: n.y, rescue: n.rescue, stock: n.stock, part: n.part }));
  const evs = G.netEvents.splice(0).filter((e) => e.t !== 'sfx' || !e.pid || e.pid !== 1);
  G.net.broadcast({ t: 'snap', players, en, pr, ar, pk, np, portal: s.portal, info: { part: s.part, floor: s.floor, kind: s.kind }, ev: evs });
}

// ---------- 클라이언트 ----------
function openJoin(pre) {
  const codeIn = h('input', { type: 'text', maxlength: 6, value: pre || '', placeholder: T('enter_code'), style: 'font-size:22px;text-align:center;letter-spacing:4px;width:100%;text-transform:uppercase' });
  const go = async () => {
    const code = codeIn.value.trim().toUpperCase(); if (code.length !== 6) return;
    menu.open(panel(T('join'), h('p', null, T('connecting'))), { modal: true });
    G.role = 'client'; G.mode = 'lobby';
    const cl = (G.client = new NetClient({ onMsg: clientMsg, onClose: () => { if (G.role === 'client') { toast(T('host_left'), '#ff4d6d', true); toTitle(); } } }));
    try {
      G.myId = await cl.join(code); renderer.localId = G.myId;
      if (!jobUnlocked(save.job)) save.job = 'sword';
      G.lobby = [{ id: G.myId, name: save.name || 'P' + G.myId, job: save.job }];
      cl.send({ t: 'hello', name: save.name || 'P' + G.myId, job: save.job, meta: metaFor() });
      refreshLobby();
    } catch (e) {
      G.role = 'sp'; G.mode = 'title';
      menu.open(panel(T('join'), h('p', null, e.message === 'full' ? T('room_full') : T('net_fail')), btn(T('back'), () => showTitle(), 'center')), { modal: true });
    }
  };
  menu.open(panel(T('join'), codeIn, btn(T('connect'), go, 'primary center'), btn(T('back'), () => showTitle(), 'center')), { modal: true });
  if (pre) go();
}
function clientMsg(m) {
  if (m.t === 'lobby') { const mine = G.lobby.find((p) => p.id === G.myId); G.lobby = m.list; if (mine && !G.lobby.find((p) => p.id === G.myId)) G.lobby.push(mine); refreshLobby(); }
  else if (m.t === 'start') {
    menu.close(); G.mode = 'run'; G.ended = false;
    G.cview = { players: [], enemies: [], projs: [], areas: [], pickups: [], npcs: [], portal: null, lvl: null };
    G.local = null; G.cinfo = { part: 1, floor: 1, kind: 'cave' };
    showGameUI();
  } else if (m.t === 'snap') applySnap(m);
  else if (m.t === 'lobbyBack') { G.mode = 'lobby'; G.view = null; G.cview = null; hideGameUI(); menu.close(); refreshLobby(); }
}
const ENT = new Map();
function applySnap(m) {
  const v = G.cview; if (!v) return;
  // 이벤트 먼저 (레벨 변경 포함)
  for (const e of m.ev || []) {
    if (e.t === 'level') handleEvent(e, v);
  }
  G.cinfo = m.info;
  v.portal = m.portal;
  // 플레이어
  const now = performance.now();
  v.players = m.players.map((p) => {
    if (p.id === G.myId) {
      const L0 = G.local;
      if (!L0 || G.resync) { G.local = { ...p, r: 5 }; G.resync = false; return G.local; }
      const keep = { x: L0.x, y: L0.y, face: L0.face, aimX: L0.aimX, aimY: L0.aimY, moving: L0.moving, dashT: L0.dashT, dashVX: L0.dashVX, dashVY: L0.dashVY };
      Object.assign(L0, p, keep);
      if (p.down) { L0.x = p.x; L0.y = p.y; }
      return L0;
    }
    const o = ENT.get('p' + p.id);
    if (o) { const tx = p.x, ty = p.y; Object.assign(o, p); o.x = o._x ?? tx; o.y = o._y ?? ty; o.tx = tx; o.ty = ty; return o; }
    const n = { ...p, tx: p.x, ty: p.y }; ENT.set('p' + p.id, n); return n;
  });
  v.enemies = m.en.map((a) => {
    const id = a[0]; let o = ENT.get('e' + id);
    const f = a[7];
    const isBoss = !!(f & 1024);
    const base = { id, type: isBoss ? 'boss' : a[1], boss: isBoss ? a[1] : null, r: a[4], hp: a[5], maxhp: a[6], elite: !!(f & 1), fly: !!(f & 2), hitF: f & 4 ? 0.1 : 0, freeze: f & 8 ? 1 : 0, curse: f & 16 ? 1 : 0, mark: !!(f & 32), shield: f & 64 ? 1 : 0, root: f & 128 ? 1 : 0, hidden: !!(f & 256), clone: !!(f & 512), scale: a[8], face: a[9], st: a[10] };
    if (!o) { o = { ...base, x: a[2], y: a[3], tx: a[2], ty: a[3] }; ENT.set('e' + id, o); }
    else { Object.assign(o, base); o.tx = a[2]; o.ty = a[3]; }
    o.seen = now; return o;
  });
  v.projs = m.pr.map((a) => ({ id: a[0], kind: PK[a[1]] || 'bolt', x: a[2], y: a[3], vx: a[4], vy: a[5], r: a[6], col: a[7], st: now }));
  v.areas = m.ar;
  v.pickups = m.pk.map((a) => ({ id: a[0], kind: a[1], x: a[2], y: a[3], o: a[4] }));
  v.npcs = m.np.map((n) => { const old = v.npcs.find((x) => x.id === n.id); if (old?.usedMe) n.usedMe = true; return n; });
  for (const [k, o] of ENT) if (o.seen && now - o.seen > 2000) ENT.delete(k);
  // 나머지 이벤트
  for (const e of m.ev || []) if (e.t !== 'level') handleEvent(e, v);
  if (G.shopOpen && menu.isOpen) {}
}
function clientFrame(dt) {
  const v = G.cview; if (!v || !v.lvl || G.mode !== 'run') return;
  const me = G.local;
  const inp = input.frame(me, v.enemies);
  if (menu.isOpen && menu.modal) { inp.atk = false; inp.acts = []; inp.mx = inp.my = 0; }
  if (me) {
    me.aimX = inp.ax; me.aimY = inp.ay;
    if (inp.acts.includes('dash') && me.dashCharges > 0 && (me.dashT || 0) <= 0 && !me.down) startDash(me, inp);
    if (!me.down) stepMovement(v.lvl, me, inp, dt);
    G.pendingActs = (G.pendingActs || []).concat(inp.acts);
    G.sendT -= dt;
    if (G.sendT <= 0) { G.sendT = 1 / 30; G.client.send({ t: 'in', x: r1(me.x), y: r1(me.y), mx: inp.mx, my: inp.my, ax: r1(inp.ax), ay: r1(inp.ay), atk: inp.atk, acts: G.pendingActs }); G.pendingActs = []; }
  }
  // 보간
  const k = 1 - Math.pow(0.0001, dt);
  for (const p of v.players) if (p !== me && p.tx != null) { p._x = (p._x ?? p.tx) + (p.tx - (p._x ?? p.tx)) * k; p._y = (p._y ?? p.ty) + (p.ty - (p._y ?? p.ty)) * k; p.x = p._x; p.y = p._y; }
  for (const e of v.enemies) { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; }
  for (const p of v.projs) { p.x += p.vx * dt; p.y += p.vy * dt; }
}

// ============== 화면 / 시작 ==============
function checkRotate() {
  const portrait = isTouch() && innerHeight > innerWidth;
  $('#rotate').classList.toggle('hidden', !portrait);
  $('#rotate p').textContent = T('rotate');
}
addEventListener('resize', () => { renderer.resize(); checkRotate(); applyUI(); });
$('#fsBtn').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) { await (document.documentElement.requestFullscreen?.() || document.documentElement.webkitRequestFullscreen?.()); try { await screen.orientation.lock('landscape'); } catch (e) {} }
    else await document.exitFullscreen?.();
  } catch (e) {}
  setTimeout(() => renderer.resize(), 300);
});
$('#pauseBtn').addEventListener('click', () => onUI('pause'));
addEventListener('pointerdown', () => audio.init(), { once: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.role === 'sp' && (G.mode === 'run') && !menu.isOpen) openPause(); });

protect(() => { if (G.role === 'sp' && G.mode === 'run' && !menu.isOpen) openPause(); });

audio.setVol(S.music, S.sfx);
Promise.race([Promise.all([document.fonts.load('10px G9'), document.fonts.load('12px G11'), document.fonts.load('12px G11B')]), new Promise((r) => setTimeout(r, 2500))]).then(() => {
  $('#loading').remove();
  checkRotate();
  toTitle();
  requestAnimationFrame(loop);
});

// 개발 모드 전용 테스트 훅 (배포 빌드에서는 제거됨)
if (import.meta.env.DEV) window.__T = { G, save, openRewards, openInventory, openShop, openResearch, openJobPick, openSettings, endRun, startSoloRun, enterHub, interact };
