/* 메시지를 normal / dice / stat 으로 분류한다.
 *
 * 포맷이 제공하는 구조와 더미 회귀 샘플로 고정한 규칙이다.
 *
 *   stat  화자가 정확히 'system' + `[ who ] stat : old → new`
 *   dice  본문에 전각 ＞(U+FF1E) 와 괄호식이 함께 있음
 *
 * 화살표만 보고 stat 을 잡으면 안 되는 반례:
 *   '더미 캐릭터 A → 더미 캐릭터 B'  일반 대사
 *   'HP-1d2 ▾'                       채팅 팔레트 라벨
 */

export const SYSTEM_SPEAKER = 'system';
export const DICE_MARKER = '＞';

const EXPRESSION_RE = /\([\s\S]+?\)/;
const STAT_RE = /^\[\s*(.+?)\s*\]\s*([^:]+?)\s*:\s*(-?\d+)\s*→\s*(-?\d+)\s*$/;

/* CoC 기능 판정 굴림. 성공/실패 등급이 붙는 종류라 단순 굴림과 성격이 다르고,
 * 레이아웃에 따라 따로 강조한다.
 *
 * `CC<=` 와 보너스·패널티 주사위가 붙은 `CC(-1)<=` `CC(+1)<=` `CC(1)<=` 형태는
 * 같은 판정이므로 함께 잡는다.
 * 남는 주사위는 `1d100 (1D100) ＞ 15`, `3d6*5 (3D6*5) ＞ 55` 같은 단순 굴림이다.
 */
const CHECK_ROLL_RE = /^\s*CC\s*(?:\(\s*[+-]?\d+\s*\)\s*)?<=/i;

export function parseStatChange(speaker, text) {
  if (speaker !== SYSTEM_SPEAKER) return null;
  const m = STAT_RE.exec(text);
  if (!m) return null;
  return {
    who: m[1],
    stat: m[2],
    old: Number(m[3]),
    new: Number(m[4]),
  };
}

export function isDice(text) {
  return text.includes(DICE_MARKER) && EXPRESSION_RE.test(text);
}

/** 기능 판정 굴림인가. 주사위로 분류된 메시지에만 의미가 있다. */
export function isCheckRoll(text) {
  return CHECK_ROLL_RE.test(text);
}

/** → { type: 'normal'|'dice'|'stat', statChange, diceKind: 'check'|'plain'|null } */
export function classify(speaker, text) {
  const statChange = parseStatChange(speaker, text);
  if (statChange) return { type: 'stat', statChange, diceKind: null };
  if (isDice(text)) {
    return { type: 'dice', statChange: null, diceKind: isCheckRoll(text) ? 'check' : 'plain' };
  }
  return { type: 'normal', statChange: null, diceKind: null };
}
