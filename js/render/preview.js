/* 미리보기용 더미 로그.
 *
 * 실제 로그 전체를 팔레트를 만질 때마다 다시 그리면 미리보기가 느려진다. 대신 main 과
 * '그 외' 각각에 더미 캐릭터 2명과 대표 메시지(일반 /
 * 여러 줄 / 기능 판정 / 단순 굴림 / 스탯)만 만든다. 열 줄이면 끝난다.
 *
 * 핵심은 여기서 만든 것도 그냥 같은 모양의 로그라는 점이다. 미리보기와 실제
 * 출력이 완전히 같은 Renderer 를 지나가므로 둘이 어긋날 수 없다.
 *
 * 색은 실제 로그에서 가장 많이 쓰인 색을 빌려온다. 임의의 색으로 그리면
 * "내 로그에서도 이렇게 보이나" 를 확인할 수 없다.
 */

import { DEFAULT_COLOR } from '../model/character.js';
import { SCOPE_MAIN } from '../model/tab.js';

const DUMMY_A = '더미 캐릭터 A';
const DUMMY_B = '더미 캐릭터 B';
const SYSTEM = 'system';

const SAMPLE_LINE = '이 줄에서 이름 색과 대사창 배경을 확인합니다.';
const SAMPLE_MULTILINE = '두 줄짜리 대사입니다.\n줄 간격과 본문 크기를 확인하세요.';

/* 주사위는 두 종류를 다 보여준다. 레이아웃에 따라 기능 판정만 상자에 들어가고
 * 단순 굴림은 흐린 글씨로 남으므로, 하나만 그리면 그 차이를 확인할 수 없다. */
const SAMPLE_CHECK = 'CC<=75  【 근접전 : 격투 】 (1D100<=75) ＞ 21 ＞ 어려운 성공';
const SAMPLE_ROLL = '1d100 (1D100) ＞ 15';

/** 실제 로그에서 가장 많이 쓰인 색 두 개. 없으면 기본값. */
function pickColors(parsed) {
  const counts = new Map();
  for (const message of parsed.messages) {
    if (message.sourceColor === DEFAULT_COLOR) continue;
    counts.set(message.sourceColor, (counts.get(message.sourceColor) ?? 0) + 1);
  }

  const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([color]) => color);
  const first = ranked[0] ?? DEFAULT_COLOR;
  return [first, ranked[1] ?? first];
}

/* 그 색을 쓰는 실제 캐릭터가 두상을 갖고 있으면 미리보기에도 띄운다.
 * Info 탭에서 지정한 것이 먼저고, 없으면 로그가 들고 온 두상을 쓴다 —
 * 실제 출력에서 두상을 고르는 순서와 같다. */
function imageFor(parsed, info, color) {
  for (const character of parsed.characters) {
    if (character.primaryColor !== color) continue;
    const url = info.characters.get(character.key)?.imageUrl?.trim() || character.primaryImage;
    if (url) return url;
  }
  return '';
}

/* 미리보기에 세울 탭. scope 당 하나씩, 많아야 둘이다.
 *
 * 테마는 탭이 아니라 scope(main / others)에 값을 저장한다. 그래서 잡담·메모·확인용을
 * 다 그려 봐야 똑같은 줄이 세 번 나올 뿐이고, 색 하나 만질 때마다 스크롤을 내려야
 * 하는 프리뷰가 된다. Source 탭에서 탭을 몇 개 켜 뒀든 여기서는 보지 않는다 —
 * 켜고 끄는 것은 출력에 무엇을 내보낼지의 문제고, 프리뷰는 '이 테마가 어떻게
 * 보이나'만 답하면 된다.
 *
 * '그 외' 대표는 내장 채널 `other`(잡담)를 먼저 찾는다. 사용자 탭 이름은 파일마다
 * 다르지만 이건 어느 로그에나 같은 자리에 있어서, 프리뷰의 배지가 파일을 바꿀
 * 때마다 딴 이름으로 흔들리지 않는다. */
const OTHERS_PREFERRED = 'other';

function previewTabs(parsed) {
  const main = parsed.tabs.find((tab) => tab.scope === SCOPE_MAIN);
  const rest = parsed.tabs.filter((tab) => tab.scope !== SCOPE_MAIN);
  const others = rest.find((tab) => tab.rawId === OTHERS_PREFERRED) ?? rest[0];

  // main 을 맨 위로. 주 대사창을 먼저 보고 싶지, 잡담을 먼저 보고 싶지 않다.
  return [main, others].filter(Boolean);
}

/** @returns {{ parsed: object, info: object }} render() 에 그대로 넘길 수 있는 한 벌 */
export function buildPreview(parsed, info) {
  const tabs = previewTabs(parsed);
  const [colorA, colorB] = pickColors(parsed);
  const messages = [];

  for (const tab of tabs) {
    /* Roll20 꾸밈 묘사가 있으면 해당 scope 의 첫 줄에서 실제 서식을 보여준다.
     * 스위치를 껐을 때도 같은 원문 text 가 보여야 비교 중 내용이 바뀌지 않는다. */
    const descs = parsed.messages.filter((message) => (
      message.tab === tab.rawId && message.roll20DescHtml
    ));
    /* 그림이 든 묘사를 먼저 고른다. 미리보기 줄은 scope 당 하나뿐이라, 글자만 든
     * 묘사가 먼저 나오면 그림이 어떻게 그려지는지 확인할 방법이 없다. */
    const desc = descs.find((message) => message.roll20DescHtml.includes('<img')) ?? descs[0];
    const rows = [
      desc
        ? ['', DEFAULT_COLOR, desc.text, 'normal', null, null,
          desc.roll20DescHtml, desc.roll20DescStyle, desc.roll20PlainHtml]
        : [DUMMY_A, colorA, SAMPLE_LINE, 'normal', null, null, ''],
      [DUMMY_B, colorB, SAMPLE_MULTILINE, 'normal', null, null],
      [DUMMY_A, colorA, SAMPLE_CHECK, 'dice', null, 'check'],
      [DUMMY_A, colorA, SAMPLE_ROLL, 'dice', null, 'plain'],
      [SYSTEM, DEFAULT_COLOR, '', 'stat', { who: DUMMY_A, stat: 'HP', old: 15, new: 14 }, null],
    ];

    for (const [speaker, sourceColor, text, type, statChange, diceKind,
      roll20DescHtml = '', roll20DescStyle = '', roll20PlainHtml = ''] of rows) {
      messages.push({
        index: messages.length,
        sourceIndex: messages.length,
        tab: tab.rawId,
        speaker,
        text,
        roll20DescHtml,
        roll20DescStyle,
        roll20PlainHtml,
        sourceColor,
        // 미리보기의 두상은 캐릭터 쪽에 얹는다(previewInfo). 메시지에는 없다.
        sourceImage: '',
        type,
        statChange,
        diceKind,
      });
    }
  }

  const previewInfo = {
    title: info.title,
    cardImage: info.cardImage,
    characters: new Map([
      [DUMMY_A, { displayName: DUMMY_A, imageUrl: imageFor(parsed, info, colorA), nameColor: '' }],
      [DUMMY_B, { displayName: DUMMY_B, imageUrl: imageFor(parsed, info, colorB), nameColor: '' }],
      [SYSTEM, { displayName: SYSTEM, imageUrl: '', nameColor: '' }],
    ]),
    tabs: new Map(tabs.map((tab) => [tab.rawId, { include: true, displayName: tab.displayName }])),
  };

  return { parsed: { format: parsed.format, tabs, characters: [], messages }, info: previewInfo };
}
