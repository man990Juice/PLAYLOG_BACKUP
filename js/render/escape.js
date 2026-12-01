/* HTML 안전 처리.
 *
 * 모델은 escape 되지 않은 평문을 들고 있다. escape 는 전적으로 여기서 한다.
 * CCFOLIA 가 이미 사용자 입력을 전부 escape 해서 내보내기 때문에(문서에 남는
 * 태그는 <br> 하나뿐) '보존할 markup' 을 가려낼 필요 없이 전부 escape 하면 된다.
 */

const SPACE_RUN = / {2,}/g;

/** file:// / C:\ / D:/ / UNC 경로. 최종 HTML 에 들어가면 남의 화면에서 깨진다. */
const LOCAL_PATH = /^\s*(?:file:\/\/|[a-zA-Z]:[\\/]|\\\\)/;

/** 본문용. 따옴표는 건드리지 않아 한국어 인용부호가 지저분해지지 않는다. */
export function escapeText(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** 속성값용. 따옴표까지 막아 속성 탈출을 차단한다. */
export function escapeAttribute(value) {
  return escapeText(value).replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/* 평문을 본문 HTML 로.
 *
 * 순서가 중요하다. escape 를 먼저 해야 뒤에 넣는 &nbsp; 와 <br> 가 다시
 * escape 되지 않는다.
 *
 * 줄바꿈은 CSS white-space 가 아니라 <br> 로 박는다. 티스토리 편집기가 붙여넣은
 * HTML 의 공백을 정규화해도 줄이 살아남아야 하기 때문이다. 같은 이유로 연속
 * 공백은 &nbsp; 로 고정한다 — 작성자가 정렬 의도로 넣은 공백이 실제로 있다. */
export function toHtmlText(text) {
  return escapeText(text)
    // 마지막 한 칸은 일반 공백으로 남겨 줄바꿈 지점을 남긴다.
    .replace(SPACE_RUN, (run) => '&nbsp;'.repeat(run.length - 1) + ' ')
    .replaceAll('\n', '<br>');
}

export function isLocalPath(url) {
  return Boolean(url) && LOCAL_PATH.test(url);
}

/* CSS `url("…")` 안에 넣어도 안전한 문자열.
 *
 * <style> 은 raw text 라 안에서 HTML 엔티티가 풀리지 않는다. escapeAttribute 를
 * 쓰면 `&quot;` 가 글자 그대로 주소에 들어가 이미지가 깨진다. 그래서 따옴표와
 * 역슬래시는 CSS 방식으로 빠져나가고, <style> 을 닫아버릴 수 있는 꺾쇠와
 * 줄바꿈이 섞여 있으면 아예 내보내지 않는다. http/data 주소라면 그 문자들은
 * 어차피 퍼센트 인코딩되어 있다. */
export function cssUrl(url) {
  const value = String(url ?? '');
  if (/[\r\n<>]/.test(value)) return '';
  return value.replace(/[\\"]/g, '\\$&');
}

/* CSS `content: "…"` 안에 넣어도 안전한 문자열.
 *
 * 따옴표와 역슬래시는 CSS 방식으로 빠져나간다. 줄바꿈은 문자열을 그 자리에서
 * 끝내 버리므로 공백으로 바꾼다. `<` 는 `</style>` 로 태그를 닫아 버릴 수 있어
 * 16진 이스케이프로 넣는다 — 지우지 않고 넣는 이유는 그것도 사용자가 고른
 * 글자이기 때문이다. `\3C ` 뒤의 공백은 이스케이프를 끝내는 구분자라 화면에
 * 나오지 않는다. */
export function cssString(value) {
  return String(value ?? '')
    .replace(/[\\"]/g, '\\$&')
    .replace(/[\r\n\t]/g, ' ')
    .replaceAll('<', '\\3C ');
}

/** 최종 HTML 에 넣어도 되는 이미지 주소만 통과시킨다. */
export function safeImageUrl(url) {
  const trimmed = (url ?? '').trim();
  if (!trimmed || isLocalPath(trimmed)) return '';
  return /^(?:https?:\/\/|data:image\/|\/\/)/i.test(trimmed) ? trimmed : '';
}
