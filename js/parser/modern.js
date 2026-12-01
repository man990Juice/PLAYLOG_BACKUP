/* 신버전 CCFOLIA export Parser.
 *
 * 구조:
 *
 *   <main class="message-list">
 *     <h1 class="log-title">…</h1>
 *     <article class="message" data-channel="other">
 *       <span class="avatar avatar-image-7"></span>   두상. 없으면 .avatar-spacer
 *       <div class="message-content">
 *         <div class="message-header">
 *           <span class="speaker" style="--speaker-color:#4068ff">더미 캐릭터 A</span>
 *           <time class="timestamp" datetime="…">…</time>
 *           <span class="channel-name">[잡담]</span>
 *           <span class="edited">[편집 완료]</span>      있을 때만
 *         </div>
 *         <div class="message-text">CC&lt;=70  【 민첩 】 </div>
 *         <span class="roll-result failure">(1D100&lt;=70) … ＞ 실패</span>
 *       </div>
 *     </article>
 *
 * 시스템 메시지는 `<article class="message system">` 이고 두상·화자·시각이 없다.
 * message-header 와 message-text 가 article 의 직계 자식으로 붙는다.
 *
 * legacy 와 다른 점 셋. 이것만 흡수하면 나머지 파이프라인은 손대지 않는다.
 *
 * 1. **두상이 있다.** 파일 안에 `.avatar-image-N { background-image: url(…) }`
 *    로 박혀 있고 각 메시지가 그중 하나를 가리킨다. 두상은 캐릭터 속성이 아니라
 *    메시지 속성이다. legacy 에는 <img> 가 0개라서 이 축이 아예 없었다.
 *
 * 2. **주사위 결과가 따로 나온다.** legacy 는 굴림식과 결과가 한 문장이었는데
 *    (`CC<=85 【 근력 】  (1D100<=85) … ＞ 어려운 성공`) 신버전은 message-text
 *    와 roll-result 로 쪼갠다. 공백 한 칸으로 다시 이어 붙여 legacy 와 똑같은
 *    문장으로 만든다. 그래야 공통 분류기를 그대로 쓸 수 있다.
 *
 *    분류기의 check / plain 판정은 조합한 문장을 기준으로 하므로 roll-result 의
 *    success/failure 클래스는 따로 읽지 않는다.
 *
 * 3. **화자가 없는 메시지가 있다.** legacy 는 시스템 메시지도 화자 칸에
 *    `system` 이라고 적어 보냈다. 신버전은 화자 칸 자체를 뺀다. 화자를
 *    `system` 으로 채워 legacy 와 같은 모양으로 맞춘다. 스탯 변동 판정이
 *    화자 `system` 을 조건으로 걸고 있어 그 규칙은 건드리지 않는다.
 *
 * 줄바꿈은 <br> 가 아니라 본문 안의 실제 개행이다(CSS `white-space: pre-wrap`).
 * exporter 가 들여쓰기를 끼워 넣지 않으므로 — `<div class="message-text">s2D5</div>`
 * 처럼 한 줄에 붙여 쓴다 — 작성자가 넣은 앞뒤 공백과 끝 개행을 보존하려고 본문을
 * trim 하지 않는다.
 */

import { classify } from './classifier.js';
import { DEFAULT_COLOR } from '../model/character.js';
import { collectCharacters, collectTabs, evenSample, textOf, warningCollector } from './collect.js';

export const FORMAT_NAME = 'modern';

/** legacy 가 화자 칸에 적어 보내던 값. 신버전에도 같은 이름을 씌운다. */
const SYSTEM_SPEAKER = 'system';

/** `.avatar-image-12 { background-image: url("…"); }` — 따옴표는 없을 수도 있다. */
const AVATAR_RULE_RE = /\.avatar-image-(\d+)\s*\{[^}]*?background-image\s*:\s*url\(\s*(["']?)([^"')]+)\2\s*\)/g;

const AVATAR_CLASS_RE = /(?:^|\s)avatar-image-(\d+)(?:\s|$)/;

const SPEAKER_COLOR_RE = /--speaker-color\s*:\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)/;

/** `[잡담]` → `잡담`. 대괄호가 이름 안에 또 들어와도 안전하도록 greedy 로 잡는다. */
const CHANNEL_LABEL_RE = /^\s*\[([\s\S]*)\]\s*$/;

// ────────────────────────────────────────────────────────── 판별

export function canParse(doc) {
  const articles = articlesOf(doc);
  if (!articles.length) {
    return { format: FORMAT_NAME, score: 0, reason: 'article.message 가 없음' };
  }

  let score = 0;
  const reasons = [];

  if (doc.querySelector('main.message-list')) {
    score += 0.25;
    reasons.push('main.message-list');
  }

  const sample = evenSample(articles);

  if (sample.every((article) => article.hasAttribute('data-channel'))) {
    score += 0.30;
    reasons.push(`article ${articles.length}개에 data-channel`);
  }

  if (sample.every((article) => article.querySelector('.message-text'))) {
    score += 0.25;
    reasons.push('article 마다 .message-text');
  }

  /* 시스템 메시지에는 화자 칸이 없다. 표본이 전부 시스템일 수는 없으므로
   * 화자가 있어야 하는 것들만 본다. */
  const spoken = sample.filter((article) => !isSystem(article));
  if (spoken.length && spoken.every(hasSpeakerColor)) {
    score += 0.20;
    reasons.push('화자에 --speaker-color');
  }

  return {
    format: FORMAT_NAME,
    score: Math.round(score * 1000) / 1000,
    reason: reasons.join(' / ') || '일치하는 특징 없음',
  };
}

// ────────────────────────────────────────────────────────── 파싱

export function parse(doc) {
  const articles = articlesOf(doc);
  const { warnings, warn } = warningCollector();
  const avatars = avatarTable(doc, warn);
  const channelLabels = new Map();
  const messages = [];
  let droppedEmpty = 0;

  articles.forEach((article, sourceIndex) => {
    const tab = article.getAttribute('data-channel');
    if (tab === null) {
      warn(`#${sourceIndex}: data-channel 이 없어 건너뜀`);
      return;
    }

    const body = article.querySelector('.message-text');
    if (!body) {
      warn(`#${sourceIndex}: .message-text 가 없어 건너뜀`);
      return;
    }

    const roll = article.querySelector('.roll-result');
    const text = joinRoll(textOf(body), roll ? textOf(roll) : '');

    if (!text.trim()) {
      // 말실수로 지운 빈 칸. 출력에 넣지 않는다.
      droppedEmpty += 1;
      return;
    }

    rememberChannelLabel(channelLabels, tab, article);

    const speaker = speakerOf(article);
    const { type, statChange, diceKind } = classify(speaker, text);

    messages.push({
      index: messages.length,
      sourceIndex,
      tab,
      speaker,
      text,
      sourceColor: colorOf(article),
      sourceImage: avatarOf(article, avatars, sourceIndex, warn),
      type,
      statChange,
      diceKind,
    });
  });

  return {
    format: FORMAT_NAME,
    elementCount: articles.length,
    messages,
    tabs: collectTabs(messages, channelLabels),
    characters: collectCharacters(messages),
    droppedEmpty,
    warnings,
  };
}

// ────────────────────────────────────────────────────────── 내부

const articlesOf = (doc) => [...doc.querySelectorAll('article.message')];

const isSystem = (article) => article.classList.contains('system');

const styleOf = (article) => article.querySelector('.speaker')?.getAttribute('style') ?? '';

const hasSpeakerColor = (article) => SPEAKER_COLOR_RE.test(styleOf(article));

/* 화자명은 strip 하지 않는다. 공백 1칸과 2칸, 끝 공백 유무가 서로 다른 화자를
 * 나타낼 수 있다. */
function speakerOf(article) {
  const el = article.querySelector('.speaker');
  return el ? textOf(el) : SYSTEM_SPEAKER;
}

function colorOf(article) {
  const match = SPEAKER_COLOR_RE.exec(styleOf(article));
  // 시스템 메시지는 색을 싣지 않는다. legacy 가 그 자리에 쓰던 회색을 넣는다.
  return match ? match[1].toLowerCase() : DEFAULT_COLOR;
}

/* 굴림식과 결과를 공백 한 칸으로 잇는다.
 *
 * legacy 는 둘이 한 문장이었고(`CC<=85  【 근력 】  (1D100<=85) …`) 분류기는 그
 * 문장을 보도록 맞춰져 있다. 본문 끝 공백을 살려 두므로 legacy 와
 * 같은 두 칸 간격이 그대로 나온다. */
function joinRoll(body, roll) {
  if (!roll) return body;
  return body ? `${body} ${roll}` : roll;
}

/* 탭 이름. 신버전은 `[잡담]` `[메인]` 처럼 표시용 이름을 로그가 직접 들고 있다.
 * rawId(`other`)보다 이쪽이 사람이 읽을 이름이므로 있으면 쓴다. 한 탭에서 처음
 * 본 것만 남긴다 — 한 채널의 표시 이름은 하나로 취급한다. */
function rememberChannelLabel(labels, tab, article) {
  if (labels.has(tab)) return;
  const label = article.querySelector('.channel-name');
  const match = CHANNEL_LABEL_RE.exec(label ? textOf(label) : '');
  if (match && match[1].trim()) labels.set(tab, match[1].trim());
}

/* 두상 이미지 표. `.avatar-image-N` 규칙을 <style> 에서 모은다.
 *
 * 이미지 자체는 문서 안에 딱 한 번만 들어 있고 메시지는 클래스 이름으로만 그것을
 * 가리킨다. 최종 출력도 같은 방식으로 내보내 중복 base64 복제를 막는다. */
function avatarTable(doc, warn) {
  const table = new Map();

  for (const style of doc.querySelectorAll('style')) {
    for (const [, index, , url] of (style.textContent ?? '').matchAll(AVATAR_RULE_RE)) {
      table.set(index, url.trim());
    }
  }

  if (!table.size) warn('두상 이미지 규칙(.avatar-image-N)을 찾지 못했습니다.');
  return table;
}

/** 두상이 없는 메시지는 `.avatar-spacer` 로 칸만 남긴다. 그때는 빈 문자열. */
function avatarOf(article, avatars, sourceIndex, warn) {
  const el = article.querySelector('.avatar');
  if (!el) return '';

  const match = AVATAR_CLASS_RE.exec(el.className);
  if (!match) {
    warn(`#${sourceIndex}: 두상 칸에서 avatar-image-N 을 읽지 못함 (${JSON.stringify(el.className)})`);
    return '';
  }

  const url = avatars.get(match[1]);
  if (!url) {
    warn(`#${sourceIndex}: avatar-image-${match[1]} 규칙이 <style> 에 없음`);
    return '';
  }
  return url;
}
