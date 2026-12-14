// 소스 열람 억제: 우클릭·개발자 도구 단축키 차단, 개발자 도구가 열리면 일시정지
// (브라우저 게임 특성상 완전 차단은 불가능하며, 분석을 어렵게 만드는 용도)
export function protect(onDevtools) {
  if (import.meta.env.DEV) return;
  addEventListener('contextmenu', (e) => e.preventDefault(), true);
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const bad = e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c', 'k'].includes(k)) || ((e.ctrlKey || e.metaKey) && ['u', 's'].includes(k)) || (e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(k));
    if (bad) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  addEventListener('dragstart', (e) => e.preventDefault(), true);
  addEventListener('selectstart', (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault(); }, true);
  // 창 크기 차이로 도킹된 개발자 도구 감지
  let open = false;
  setInterval(() => {
    const w = outerWidth - innerWidth > 200, h = outerHeight - innerHeight > 220;
    const now = (w || h) && !/Mobi|Android/i.test(navigator.userAgent);
    if (now && !open) onDevtools?.();
    open = now;
  }, 1200);
}
