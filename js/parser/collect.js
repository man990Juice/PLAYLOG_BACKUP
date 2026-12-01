/* 파서 공용 집계.
 *
 * 포맷마다 다른 것은 HTML 구조뿐이다. 메시지를 모아 탭 목록과 캐릭터 목록을
 * 만드는 규칙, 표본을 고르는 방법, 경고를 쌓는 방법은 포맷과 무관하게 같다.
 * 그래서 파서는 구조만 다루고 그 뒤는 전부 여기를 지나간다. 파서마다 같은
 * 집계를 복사해 두면 한쪽만 고쳐져 두 포맷의 결과가 조용히 갈라진다.
 */

import { makeCharacter } from '../model/character.js';
import { makeTab } from '../model/tab.js';

/** 판별용 표본 수. 전체를 훑지 않고 문서 전체에 고르게 분포시켜 뽑는다. */
const SAMPLE_SIZE = 50;

/** 경고가 폭주해 로그를 덮지 않도록 상한을 둔다. */
export const MAX_WARNINGS = 20;

const TEXT_NODE = 3;

/** 문서 전체에 고르게 분포된 표본. 앞부분만 보면 속을 수 있다. */
export function evenSample(items) {
  const total = items.length;
  if (total <= SAMPLE_SIZE) return items;
  const step = total / SAMPLE_SIZE;
  return Array.from({ length: SAMPLE_SIZE }, (_, i) => items[Math.trunc(i * step)]);
}

/** { warnings, warn } — 상한을 넘으면 한 줄만 남기고 더 쌓지 않는다. */
export function warningCollector() {
  const warnings = [];

  const warn = (text) => {
    if (warnings.length < MAX_WARNINGS) warnings.push(text);
    else if (warnings.length === MAX_WARNINGS) {
      warnings.push(`경고가 ${MAX_WARNINGS}건을 넘어 이후는 생략합니다.`);
    }
  };

  return { warnings, warn };
}

/* <br> 를 줄바꿈으로 바꾸며 텍스트를 모은다.
 *
 * 줄 단위 trim 은 하지 않는다. 본문 안의 연속 공백은 작성자가 정렬 의도로
 * 넣은 경우가 있어서(예: 메뉴판 우측 정렬) 그대로 Renderer 에 넘긴다. */
export function textOf(element) {
  let out = '';
  for (const node of element.childNodes) {
    if (node.nodeType === TEXT_NODE) out += node.nodeValue;
    else if (node.nodeName === 'BR') out += '\n';
    else out += node.textContent;
  }
  return out;
}

/** 등장 순서대로 탭 목록. displayNames 는 로그가 탭 이름을 직접 알려줄 때만 쓴다. */
export function collectTabs(messages, displayNames = null) {
  const counts = new Map();
  for (const message of messages) {
    counts.set(message.tab, (counts.get(message.tab) ?? 0) + 1);
  }
  return [...counts].map(([rawId, count], order) =>
    makeTab(rawId, order, count, displayNames?.get(rawId)));
}

/* 등장 순서대로 캐릭터 목록.
 *
 * 색과 두상은 캐릭터 속성이 아니라 **메시지 속성**이다. 같은 화자가 여러 색과
 * 여러 두상을 쓸 수 있다. 그래서 횟수를 세어 두고
 * 대표값은 목록 UI 와 기본값으로만 쓴다. */
export function collectCharacters(messages) {
  const colors = new Map();
  const images = new Map();

  for (const message of messages) {
    /* 화자 칸이 아예 없던 줄은 캐릭터가 아니다(Roll20 의 묘사·`/em`). 이름이 공백인
     * 화자는 화자 칸이 있었으므로 여기 남는다 — 화면에 보이는 글자만 없을 뿐
     * 설정을 따로 줄 수 있는 한 사람이다. 이 값을 싣지 않는 포맷은 화자 칸이 언제나
     * 있으므로 전부 통과한다. */
    if (message.speakerKnown === false) continue;

    bump(colors, message.speaker, message.sourceColor);
    // 두상 칸이 비어 있는 것은 '이미지가 없다'는 뜻이라 후보가 아니다.
    if (message.sourceImage) bump(images, message.speaker, message.sourceImage);
  }

  return [...colors].map(([key, counts]) => makeCharacter(key, counts, images.get(key)));
}

function bump(outer, key, value) {
  let inner = outer.get(key);
  if (!inner) outer.set(key, (inner = new Map()));
  inner.set(value, (inner.get(value) ?? 0) + 1);
}
