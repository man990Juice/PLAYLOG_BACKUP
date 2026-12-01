/* 캐릭터 모델.
 *
 * 색도 두상도 캐릭터 속성이 아니라 **메시지 속성**이다. 같은 화자라도 메시지마다
 * 색이나 두상이 달라질 수 있다. 본문 렌더링은 메시지가 들고 온
 * message.sourceColor / message.sourceImage 를 그대로 쓰고, 여기 primary* 는
 * 목록 UI 의 색칩·미리보기와 Info 탭 기본값으로만 쓴다.
 *
 * Legacy CCFOLIA export 에는 캐릭터 이미지가 전혀 없다(<img> 0개). 그 포맷에서
 * imageUrl 은 언제나 사용자가 직접 넣는 값이고 primaryImage 는 빈 문자열이다.
 */

/** CCFOLIA 가 '색 미지정' 일 때 내보내는 기본 회색. */
export const DEFAULT_COLOR = '#888888';

/** 이름이 공백뿐인 화자. 이것도 엄연한 이름이므로 절대 병합/치환하지 않는다. */
export function isBlankName(key) {
  return key.trim() === '';
}

/** 기본 회색을 빼고 최빈색을 고른다. 전부 회색이면 회색.
 *  동점일 때도 결과가 흔들리지 않도록 색 문자열로 2차 정렬한다. */
export function pickPrimaryColor(colorCounts) {
  const pool = [...colorCounts].filter(([color]) => color !== DEFAULT_COLOR);
  if (!pool.length) return DEFAULT_COLOR;
  return rankTop(pool);
}

/** 가장 많이 쓴 두상. 없으면 빈 문자열. */
export function pickPrimaryImage(imageCounts) {
  const pool = [...(imageCounts ?? [])];
  return pool.length ? rankTop(pool) : '';
}

/** colorCounts: Map<색, 횟수>, imageCounts: Map<두상 URL, 횟수> */
export function makeCharacter(key, colorCounts, imageCounts) {
  let messageCount = 0;
  for (const n of colorCounts.values()) messageCount += n;

  return {
    key,
    sourceColors: Object.fromEntries(colorCounts),
    primaryColor: pickPrimaryColor(colorCounts),
    imageCount: imageCounts?.size ?? 0,
    primaryImage: pickPrimaryImage(imageCounts),
    messageCount,
  };
}

/* 최빈값. 동점일 때 결과가 파일을 다시 읽을 때마다 바뀌지 않도록 문자열로
 * 2차 정렬한다. */
function rankTop(pool) {
  return [...pool].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? 1 : -1))[0][0];
}
