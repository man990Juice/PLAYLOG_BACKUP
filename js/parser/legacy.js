/* Legacy CCFOLIA export Parser.
 *
 * 구조:
 *
 *   <p style="color:#8a7972;">
 *     <span> [main]</span>      span[0]  탭.  앞 공백 1칸 + 대괄호
 *     <span>더미 캐릭터 A</span> : span[1]  화자. tail 은 ":"
 *     <span>안녕하세요</span>     span[2]  본문. 앞뒤로 exporter 들여쓰기가 붙는다
 *   </p>
 *
 * 문서에 존재하는 태그는 html/head/meta/title/body/p/span/br 뿐이고
 * class / id / data-* / img 는 하나도 없다. 그래서 구조 기반 판별이 가능하다.
 */

import { classify } from './classifier.js';
import { DEFAULT_COLOR } from '../model/character.js';
import { collectCharacters, collectTabs, evenSample, textOf, warningCollector } from './collect.js';

export const FORMAT_NAME = 'legacy';

const LEGACY_TITLE = 'ccfolia - logs';

/** 탭 이름에 `]` 가 들어가도 안전하도록 greedy 로 잡는다. */
const TAB_RE = /^\s*\[([\s\S]*)\]\s*$/;

const STYLE_RE = /^\s*color\s*:\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)\s*;?\s*$/;

// ────────────────────────────────────────────────────────── 판별

export function canParse(doc) {
  const paragraphs = paragraphsOf(doc);
  if (!paragraphs.length) {
    return { format: FORMAT_NAME, score: 0, reason: '본문에 <p> 요소가 없음' };
  }

  let score = 0;
  const reasons = [];

  const title = doc.querySelector('title');
  if (title && title.textContent.trim() === LEGACY_TITLE) {
    score += 0.30;
    reasons.push('title=ccfolia - logs');
  }

  const children = [...(doc.body?.children ?? [])];
  if (children.length && children.every((el) => el.tagName === 'P')) {
    score += 0.25;
    reasons.push(`body 직계 자식 ${children.length}개가 모두 <p>`);
  }

  const sample = evenSample(paragraphs);
  const wellFormed = sample.filter((p) => spansOf(p).length === 3);
  if (sample.length && wellFormed.length === sample.length) {
    score += 0.25;
    reasons.push('<p>당 <span> 정확히 3개');
  }

  if (wellFormed.length && wellFormed.every((p) => TAB_RE.test(spansOf(p)[0].textContent))) {
    score += 0.20;
    reasons.push('span[0]이 [탭] 형식');
  }

  return {
    format: FORMAT_NAME,
    score: Math.round(score * 1000) / 1000,
    reason: reasons.join(' / ') || '일치하는 특징 없음',
  };
}

// ────────────────────────────────────────────────────────── 파싱

export function parse(doc) {
  const paragraphs = paragraphsOf(doc);
  const messages = [];
  const { warnings, warn } = warningCollector();
  let droppedEmpty = 0;

  paragraphs.forEach((paragraph, sourceIndex) => {
    const spans = spansOf(paragraph);
    if (spans.length !== 3) {
      warn(`#${sourceIndex}: <span>이 3개가 아니라 ${spans.length}개여서 건너뜀`);
      return;
    }

    const tabMatch = TAB_RE.exec(spans[0].textContent);
    if (!tabMatch) {
      warn(`#${sourceIndex}: 탭 형식이 아니라 건너뜀 (${JSON.stringify(spans[0].textContent)})`);
      return;
    }

    const text = textOf(spans[2]).trim();
    if (!text) {
      // 말실수로 지운 빈 칸. 출력에 넣지 않는다.
      droppedEmpty += 1;
      return;
    }

    // 화자명은 strip 하지 않는다. 공백 1칸과 2칸은 실제로 서로 다른 화자다.
    const speaker = textOf(spans[1]);
    const { type, statChange, diceKind } = classify(speaker, text);

    messages.push({
      index: messages.length,
      sourceIndex,
      tab: tabMatch[1].trim(),
      speaker,
      text,
      sourceColor: colorOf(paragraph, sourceIndex, warn),
      // legacy export 에는 <img> 가 0개다. 두상은 언제나 사용자가 직접 넣는다.
      sourceImage: '',
      type,
      statChange,
      diceKind,
    });
  });

  return {
    format: FORMAT_NAME,
    elementCount: paragraphs.length,
    messages,
    tabs: collectTabs(messages),
    characters: collectCharacters(messages),
    droppedEmpty,
    warnings,
  };
}

// ────────────────────────────────────────────────────────── 내부

function childrenNamed(parent, tagName) {
  return [...(parent?.children ?? [])].filter((el) => el.tagName === tagName);
}

const paragraphsOf = (doc) => childrenNamed(doc.body, 'P');
const spansOf = (paragraph) => childrenNamed(paragraph, 'SPAN');

function colorOf(paragraph, index, warn) {
  const style = paragraph.getAttribute('style') ?? '';
  const match = STYLE_RE.exec(style);
  if (!match) {
    warn(`#${index}: style에서 색을 읽지 못해 기본색 사용 (${JSON.stringify(style)})`);
    return DEFAULT_COLOR;
  }
  return match[1].toLowerCase();
}
