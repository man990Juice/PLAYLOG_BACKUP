/* 버전 판별 → 해당 Parser 로 파싱.
 *
 * 포맷마다 파일을 따로 둔다. 한 파서 안에 다른 포맷의 분기를 쌓으면, 구조로
 * 확정해 둔 규칙이 어느 포맷의 것인지 알 수 없게 된다. 판별에 실패하면 억지로
 * 변환하지 않고 형식이 맞지 않는다고 알린다.
 *
 *   legacy  <p><span>×3. class 도 img 도 없는 옛 CCFOLIA export.
 *   modern  <article class="message"> + 두상 이미지가 들어 있는 신버전 export.
 *   roll20  <div class="message" data-messageid> — 채팅창에서 복사해 온 로그.
 *
 * 셋은 서로의 특징을 하나도 갖고 있지 않아 오판할 여지가 없다. legacy 판별은
 * body 직계 <p> 를 세는데 다른 둘의 body 에는 <p> 가 없고, modern 판별은
 * article.message 를 찾는데 나머지에는 <article> 이 아예 없다. roll20 판별은
 * data-messageid 를 보는데 CCFOLIA 두 포맷에는 data-* 속성이 하나도 없다.
 */

import * as legacy from './legacy.js';
import * as modern from './modern.js';
import * as roll20 from './roll20.js';

const PARSERS = [legacy, modern, roll20];

/** 이 아래로는 '이 포맷이 맞다'고 말할 수 없다. */
const MIN_CONFIDENCE = 0.5;

export function detect(doc) {
  return PARSERS
    .map((parser) => parser.canParse(doc))
    .sort((a, b) => b.score - a.score);
}

export function parseDocument(doc) {
  const [best] = detect(doc);

  if (!best || best.score < MIN_CONFIDENCE) {
    const detail = best ? `${best.format} ${best.score} — ${best.reason}` : '후보 없음';
    throw new Error(`CCFOLIA 또는 Roll20 로그 형식으로 보이지 않습니다. (${detail})`);
  }

  const parser = PARSERS.find((p) => p.FORMAT_NAME === best.format);
  return { ...parser.parse(doc), confidence: best.score, detectReason: best.reason };
}
