// 저장: 브라우저 저장소 + 저장 코드 내보내기/불러오기
const KEY = 'opcore_rpg_save_v1';

export function defaultSave() {
  return {
    v: 1, shards: 0, tree: {}, unlocked: [], job: 'sword',
    flags: { anvil: false, tangent: false, register: false, boss1: false, boss2: false, boss3: false, boss4: false, boss5: false, part2: false, firstRun: false, victory: false, shiftMet: false },
    starters: {}, adv: false, name: '',
    best: { part: 0, floor: 0, kills: 0 },
    settings: { lang: 'ko', quality: 'auto', shake: true, flash: true, music: 0.5, sfx: 0.7, aim: 'auto', btnSize: 1, btnOpacity: 0.85, ui: 1, dmgnum: true },
  };
}
export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const s = JSON.parse(raw), d = defaultSave();
    return { ...d, ...s, flags: { ...d.flags, ...s.flags }, settings: { ...d.settings, ...s.settings }, best: { ...d.best, ...s.best } };
  } catch (e) { return defaultSave(); }
}
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
export function exportSave(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }
export function importSave(code) {
  const s = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!s || s.v !== 1) throw new Error('bad');
  const d = defaultSave();
  return { ...d, ...s, flags: { ...d.flags, ...s.flags }, settings: { ...d.settings, ...s.settings } };
}
