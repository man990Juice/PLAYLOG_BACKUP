/* 탭 모델.
 *
 * 탭 이름은 HTML 에서 동적으로 읽으며 하드코딩하지 않는다. 실제 샘플에
 * `main` / `other` / `info` 같은 내장 채널 ID 와 한글·공백 포함 사용자
 * 탭이 함께 나온다.
 * 그래서 식별자를 셋으로 나눈다.
 *
 *   rawId        HTML 원문 그대로. 메시지가 참조하는 키.
 *   slug         `tab-0` 처럼 등장 순서로 만든 CSS/DOM 안전 문자열. 충돌 불가.
 *   displayName  사용자에게 보여줄 이름. 수정 가능.
 *
 * 테마는 탭 이름이 파일마다 다르므로 탭이 아니라 scope 에 값을 저장한다.
 * scope 는 main / others 둘뿐이다.
 */

export const SCOPE_MAIN = 'main';
export const SCOPE_OTHERS = 'others';

/** 내부 ID 는 `other` 로 두고 사용자에게만 '잡담'으로 보여준다.
 *  신버전 export 는 `[잡담]` 처럼 표시용 이름을 직접 실어 보내므로 그쪽이 우선한다. */
const BUILTIN_DISPLAY_NAMES = { other: '잡담' };

/** 로그에 등장한 탭은 모두 기본으로 켠다. 필요하면 Info 탭에서 개별적으로 끈다. */

export function scopeOf(rawId) {
  return rawId === 'main' ? SCOPE_MAIN : SCOPE_OTHERS;
}

export function makeTab(rawId, order, messageCount = 0, displayName) {
  /* 빈 문자열도 로그가 명시한 값일 수 있다. 인자를 생략했을 때만
   * 내장 이름/ID를 보완한다. */
  const resolvedDisplayName = displayName === undefined
    ? (BUILTIN_DISPLAY_NAMES[rawId] || rawId)
    : displayName;

  return {
    rawId,
    slug: `tab-${order}`,
    displayName: resolvedDisplayName,
    messageCount,
    include: true,
    scope: scopeOf(rawId),
  };
}
