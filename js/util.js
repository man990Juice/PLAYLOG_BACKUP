export const qs = (selector, root = document) => root.querySelector(selector);

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* 공백뿐인 화자명도 엄연한 이름이라 병합하지 않는다. 다만 목록에 그대로 두면
 * 아무것도 보이지 않으므로 표시할 때만 플레이스홀더를 씌운다. */
export function labelForKey(key) {
  if (key.trim() !== '') return key;
  return key.length ? `⟨공백 ${key.length}칸⟩` : '⟨이름 없음⟩';
}

/* 캐릭터 목록에 붙는 메타 문구.
 *
 * 색도 두상도 메시지 속성이라 화자 하나가 여러 값을 쓸 수 있다. 한 종류뿐이면
 * 적지 않는다 — 대부분이 그렇고, 다 적으면 정작 여러 개를
 * 쓰는 화자가 눈에 띄지 않는다. */
export function countLabel(character) {
  const colors = Object.keys(character.sourceColors).length;
  return [
    character.messageCount.toLocaleString(),
    colors > 1 ? `${colors}색` : '',
    character.imageCount > 1 ? `두상 ${character.imageCount}종` : '',
  ].filter(Boolean).join(' · ');
}

let toastTimer;

export function toast(message, isError = false) {
  const box = qs('#toast');
  box.textContent = message;
  box.classList.toggle('is-error', isError);
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 3200);
}
