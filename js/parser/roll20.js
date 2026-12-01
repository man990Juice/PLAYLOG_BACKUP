/* Roll20 채팅 로그 Parser.
 *
 * CCFOLIA 와 달리 Roll20 에는 '로그 내보내기'가 없다. 사용자는 채팅창을 열고
 * `<body>` 를 통째로 복사해 붙여넣은 텍스트를 가져온다. 그래서 원본은 브라우저가
 * 계산해 둔 inline style 이 전부 박힌 상태이고, 확장자도 `.txt` 인 경우가 많다.
 *
 * 구조:
 *
 *   <div class="message general you" data-messageid="-P1oI…" style="…">
 *     <div class="spacer"></div>                     말덩이가 새로 시작될 때만
 *     <div class="avatar"><img src="https://files.d20.io/…"></div>   두상. 없을 수도
 *     <span class="by">더미 캐릭터 A:</span>           화자. 이어지는 줄에는 없다
 *     본문 텍스트 / <strong> / <a> / <span class="inlinerollresult">
 *     <div class="sheet-rolltemplate-coc-1"><table>…</table></div>   판정 결과표
 *   </div>
 *
 * CCFOLIA 두 포맷과 다른 점 넷.
 *
 * 1. **탭이 없고 채널 클래스가 있다.** `general` / `desc` / `private whisper` /
 *    `hidden-message`. CCFOLIA 의 탭 자리에 이걸 넣는다. rawId 는 CCFOLIA 내장
 *    ID(`main` / `other`)를 빌려 쓴다 — 그래야 scope 배정이 그대로 작동한다.
 *    대사는 main, 묘사는 others 로 간다. 로그에 등장한 탭은 모두 기본 ON 이고
 *    사용자가 Info 탭에서 개별적으로 끌 수 있다.
 *
 * 2. **화자가 줄마다 있지 않다.** 같은 사람이 연달아 말하면 Roll20 은 첫 줄에만
 *    이름을 그린다. 그래서 `span.by` 가 없는 줄은 앞 화자를 물려받는다. 단
 *    `desc` 는 GM 묘사라 애초에 화자가 없다 — 물려받지 않고 빈 이름으로 둔다
 *    (빈 이름 줄은 이름 칸 없이 글자만 나온다, render/html.js).
 *
 * 3. **화자별 색이 없다.** Roll20 은 이름이 아니라 말풍선 배경으로 채널을
 *    구분한다(일반 #f1f1f1 · 본인 #d3e5f5 · 귓속말 #f2f5d3). 그 축은 우리
 *    scope 가 이미 담당하므로, 색은 전부 기본 회색으로 두고 사용자가 Info 탭에서
 *    캐릭터마다 고르게 한다.
 *
 * 4. **주사위가 표로 온다.** CCFOLIA 는 `식 ＞ 결과` 한 문장이었는데 Roll20 은
 *    `<table>`(판정 템플릿)이나 `<span class="inlinerollresult">`(인라인 굴림)로
 *    온다. 둘 다 같은 `식 ＞ 결과` 문장으로 펴서 CCFOLIA 와 같은 모양을 만든다.
 *    다만 분류는 분류기를 거치지 않는다 — CCFOLIA 의 규칙(전각 ＞ + 괄호식,
 *    화자 `system`)은 그 포맷 구조에 맞춘 것이라 여기 적용할 근거가 없다.
 *    Roll20 은 마크업이 종류를 직접 알려주므로 그걸 그대로 읽는다.
 */

import { DEFAULT_COLOR } from '../model/character.js';
import { safeImageUrl, toHtmlText } from '../render/escape.js';
import { collectCharacters, collectTabs, evenSample, warningCollector } from './collect.js';

export const FORMAT_NAME = 'roll20';

/* 채널 → 탭. 위에서부터 먼저 맞는 것을 쓴다.
 * `hidden-message` 는 `you` 와 함께 오고(지워진 본인 발언) 채널과 무관하게
 * '지워짐'이 먼저이므로 맨 위에 둔다. */
const CHANNELS = [
  { className: 'hidden-message', rawId: 'hidden', label: '숨김' },
  // 출력의 탭 표시는 칸이 좁아 한 글자로 줄인다.
  { className: 'whisper', rawId: 'whisper', label: '귓' },
  { className: 'desc', rawId: 'other', label: '▼' },
];
const DEFAULT_CHANNEL = { rawId: 'main', label: '대사' };
const NARRATION_CHANNEL = CHANNELS.find((channel) => channel.className === 'desc');

/* Roll20 명령형 출력도 채널 클래스를 잃을 수 있다. `/desc` 는 묘사로
 * 읽고, `/decs` 도 같은 other 테마와 `▼` 표시를 사용한다.
 * `/decsomething` 같은 일반 문장은 명령으로 오인하지 않도록 뒤 경계를 둔다. */
const DESC_PREFIX = /^\s*\/desc(?:\s|$)/i;
const DECS_PREFIX = /^\s*\/decs(?:\s|$)/i;

/** Roll20 이 실제로 붙이는 클래스. 판별에만 쓴다. */
const KNOWN_CLASSES = new Set([
  'message', 'general', 'you', 'desc', 'emote', 'private', 'whisper',
  'hidden-message', 'rollresult', 'system', 'me',
]);

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

/** 본문이 아닌 칸. 화자·두상·구분선은 따로 읽으므로 본문에서 뺀다. */
const CHROME_RE = /(?:^|\s)(?:spacer|avatar|by)(?:\s|$)/;

const ROLL_TEMPLATE_RE = /(?:^|\s)sheet-rolltemplate(?:-|\s|$)/;
const INLINE_ROLL_RE = /(?:^|\s)inlinerollresult(?:\s|$)/;

/* 묘사 원문에서 가져올 속성 목록.
 *
 * Roll20 복사본에는 브라우저가 계산한 style 이 대량으로 붙는다. 통째로 복사하면
 * 채팅창의 폭·위치까지 로그 안으로 들어오므로 **허용 목록**으로만 받는다.
 * 목록에 없는 것은 값이 무엇이든 버린다 — `position` `width` `height` `float`
 * `top/left` `z-index` `overflow` 가 여기 없는 이유다. 그것들은 Roll20 채팅창이
 * 제 폭 안에서 줄을 세우려고 쓰는 값이지 `/desc` 의 생김새가 아니다.
 *
 * 글자색과 박스(배경·안쪽 여백)도 받는다. 한때 색을 일부러 뺐지만, 그러면 원본이
 * '밝은 판 + 짙은 글자' 한 벌로 설계한 묘사에서 글자색만 사라져 의도가 반쯤만
 * 남았다. 지금은 판과 글자색을 세트로 가져온다 — 그래야 다크 테마에서도 그 칸만
 * 원본대로 밝은 판이 되어 읽힌다. */
const DESC_STYLE_PROPERTIES = [
  // 글자
  'color', 'font', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-variant',
  'font-variant-caps', 'letter-spacing', 'line-height', 'text-align', 'text-decoration',
  'text-decoration-line', 'text-decoration-style', 'text-decoration-thickness',
  'text-indent', 'text-shadow', 'text-transform', 'vertical-align', 'white-space',
  'word-break', 'overflow-wrap', 'word-spacing', 'opacity',
  '-webkit-text-stroke-width', 'text-emphasis-style', 'text-emphasis-position',
  // 판
  'display', 'background', 'background-color', 'background-image',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-radius',
  /* 여백은 값까지 본다. 아래 `safeDescStyle` 참고. */
  'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
];

/* `background-image` 는 그러데이션만 받는다.
 *
 * Roll20 묘사는 배지나 띠를 그러데이션으로 칠한다. 그건 글자와 함께 오는 표현이라
 * 살려야 하지만, `url(...)` 은 남의 서버에서 그림을 받아 오는 일이다 — 최종 문서가
 * 무엇을 불러올지는 우리가 정한다는 원칙이 여기에도 걸린다(`url(` 은 값 검사에서
 * 이미 걸리지만, 허용 목록을 여는 쪽에서도 한 번 더 분명히 해 둔다). */
const DESC_GRADIENT_RE = /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i;

/* `display` 만은 값까지 본다. 목록에 넣은 이유는 원본이 `display:block` 으로
 * 한 조각을 줄째로 세우는 일이 있어서인데, `none` 은 글을 통째로 감추고
 * `flex`/`grid` 는 자식 배치를 우리 규칙과 다르게 다시 짠다. */
const DESC_DISPLAY_VALUES = new Set(['block', 'inline', 'inline-block']);

/* 루트에서만 떼어내는 속성.
 *
 * 판의 안쪽 여백은 원본이 아니라 '그 외 · 대사창 안쪽 여백' 설정이 정한다
 * (theme/css.js 의 `rawDesc`). 원본 값을 inline style 로 들고 오면 스타일시트가
 * 이기지 못해 설정을 만져도 이 칸만 꿈쩍하지 않는다. 안쪽 조각들의 여백은
 * 그대로 둔다 — 거기까지 지우면 검은 판이나 장 제목 같은 꾸밈이 무너진다. */
const DESC_ROOT_DROP = new Set([
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin-top', 'margin-bottom',
]);

/* 의미 태그는 외부 스킨의 태그 CSS 를 타지 않도록 span + inline style 로 바꾼다.
 * 글자색은 더 이상 막지 않는다 — 원문에 색이 있으면 그 색이 곧 묘사의 일부다. */
const DESC_TAG_STYLES = new Map([
  ['B', 'font-weight:bolder'],
  ['STRONG', 'font-weight:bolder'],
  ['I', 'font-style:italic'],
  ['EM', 'font-style:italic'],
  ['U', 'text-decoration-line:underline'],
  ['S', 'text-decoration-line:line-through'],
  ['STRIKE', 'text-decoration-line:line-through'],
  ['DEL', 'text-decoration-line:line-through'],
  ['SMALL', 'font-size:smaller'],
  ['BIG', 'font-size:larger'],
  ['SUB', 'font-size:smaller;vertical-align:sub'],
  ['SUP', 'font-size:smaller;vertical-align:super'],
  ['CODE', 'font-family:monospace'],
  ['MARK', 'background-color:#fff2a8'],
]);
const DESC_BLOCK_TAGS = new Set(['DIV', 'P', 'BLOCKQUOTE', 'PRE', 'CENTER']);

/* 판 좌우 끝까지 흘릴 조각에 붙이는 표시.
 *
 * 배경을 칠한 블록(검은 띠, 장 제목 판 같은 것)은 Roll20 에서 채팅창 좌우 끝까지
 * 닿는다. 우리 판은 '그 외 · 대사창 안쪽 여백' 만큼 안으로 들어와 있으므로 그
 * 조각만 여백을 되돌려 빼 줘야 같은 모양이 된다. 얼마나 뺄지는 그 설정값이
 * 정하므로(theme/css.js 의 `rawDesc`) 파서는 '이 조각이 그 대상' 이라는 표시만
 * 남긴다. 원본이 들고 있던 음수 여백은 그대로 쓰지 않는다 — 그건 Roll20 채팅창의
 * 여백을 상쇄하려고 박아 둔 숫자라 우리 설정과 맞지 않는다. */
const DESC_BLEED_CLASS = 'ccf-desc-bleed';

/* 통째로 건너뛸 태그. 이것들은 글자가 아니라 코드·자원이라, 서식이 없다는 이유로
 * 자식만 걷어 올리면 안의 본문이 글로 새어 나온다(`<script>` 의 소스가 묘사 문장
 * 자리에 찍힌다). 실행되지는 않지만 원문에 없던 글자가 생기는 것은 마찬가지다. */
const DESC_SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'CANVAS',
]);
const UNSAFE_STYLE_VALUE_RE = /(?:url\s*\(|expression\s*\(|javascript\s*:|@import|[{}<>])/i;

/** `Rolling 1d100cs1cf100 = (<span…>75</span>)` → `1d100cs1cf100` */
const ROLLING_RE = /^\s*Rolling\s+([\s\S]+?)\s*=/;

/** CCFOLIA 가 굴림식과 결과 사이에 쓰는 글자. 같은 모양으로 맞춘다. */
const RESULT_MARKER = '＞';

// ────────────────────────────────────────────────────────── 판별

export function canParse(doc) {
  const messages = messagesOf(doc);
  if (!messages.length) {
    return { format: FORMAT_NAME, score: 0, reason: 'div.message 가 없음' };
  }

  let score = 0;
  const reasons = [];
  const sample = evenSample(messages);

  /* data-messageid 는 Roll20 이 줄마다 박는 Firebase 키다. CCFOLIA 두 포맷에는
   * data-* 속성이 아예 하나도 없으므로 이것만으로도 사실상 확정된다. */
  if (sample.every((el) => el.hasAttribute('data-messageid'))) {
    score += 0.40;
    reasons.push(`div.message ${messages.length}개에 data-messageid`);
  }

  if (sample.every((el) => [...el.classList].every((c) => KNOWN_CLASSES.has(c)))) {
    score += 0.25;
    reasons.push('채널 클래스가 전부 Roll20 의 것');
  }

  /* 복사해 온 물건이라 브라우저가 계산한 style 이 줄마다 박혀 있다. */
  if (sample.every((el) => (el.getAttribute('style') ?? '').includes('box-sizing'))) {
    score += 0.20;
    reasons.push('줄마다 계산된 inline style');
  }

  if (doc.querySelector('span.by, div.avatar, .inlinerollresult, [class*=sheet-rolltemplate]')) {
    score += 0.15;
    reasons.push('화자/두상/굴림 표식');
  }

  return {
    format: FORMAT_NAME,
    score: Math.round(score * 1000) / 1000,
    reason: reasons.join(' / ') || '일치하는 특징 없음',
  };
}

// ────────────────────────────────────────────────────────── 파싱

export function parse(doc) {
  const elements = messagesOf(doc);
  const { warnings, warn } = warningCollector();
  const channelLabels = new Map();
  const messages = [];
  let droppedEmpty = 0;

  /* 이어지는 줄이 물려받을 값. 채널마다 따로 둔다 — 한 통으로 두면 귓속말 뒤에
   * 오는 대사 줄이 `(To ✐)` 같은 봉투를 이름으로 물려받는다. */
  const carried = new Map();

  elements.forEach((element, sourceIndex) => {
    /* 본문은 한 번만 훑어 글자와 그림을 같이 꺼낸다. `text` 는 예전 그대로 글자만
     * 이라 분류·캐릭터가 쓰던 값이 한 글자도 달라지지 않고, `html` 은 그림이 있을
     * 때만 만들어진다. */
    const content = contentOf(element);
    const text = content.text;
    const channel = channelOf(element, text);

    /* 화자에는 **세 가지 상태**가 있고 셋을 뭉뚱그리면 안 된다.
     *
     *   1. 이름이 적힌 화자           `<span class="by">사태혁:</span>` → "사태혁"
     *   2. 이름이 공백인 화자         `<span class="by">:</span>`       → ""
     *   3. 화자 칸 자체가 없는 줄     `span.by` 없음                    → null
     *
     * 2번은 **이름이 없는 것이 아니라 이름이 공백인 사람**이다. 로그 안에서 한
     * 사람으로 이어지고 설정도 따로 준다. 값을 `trim()` 하지 않는 이유가 이것이다 —
     * 공백 1칸과 2칸은 서로 다른 화자다('확정 규칙').
     *
     * 3번만 물려받는다. Roll20 은 같은 사람이 연달아 말하면 두 번째 줄부터 이름을
     * 안 그린다. 그 줄을 이름 없는 줄로 두면 한 사람의 대사가 도중에 주인을 잃는다.
     *
     * 다만 **묘사와 `/em` 은 물려받지 않는다.** 둘은 화자가 없는 것이 정상인 줄이라,
     * 앞사람 이름을 붙이면 로그에 없는 말을 그 사람이 한 것이 된다. 한때 이 예외가
     * 없어서 `사태혁 : 그렇지만, 오늘은…` 같은 오귀속이 났다. 그렇다고 이 줄들이
     * 이어지던 화자를 끊지도 않는다 — 묘사가 한 줄 끼었다고 앞뒤 대사가 다른
     * 사람이 되는 것은 아니다.
     *
     * `speakerKnown` 은 1·2번(화자가 있는 줄)에만 true 다. 렌더러는 이 값으로
     * '이름이 공백인 화자'와 '화자가 없는 줄'을 가른다 — 둘은 화면에 보이는 글자가
     * 똑같이 없지만 뜻이 다르다. */
    const spoken = speakerOf(element);
    const inherits = channel.rawId !== NARRATION_CHANNEL.rawId && !isEmote(element);

    let speaker = '';
    let speakerKnown = false;
    let sourceImage = avatarOf(element);

    if (spoken !== null) {
      speaker = spoken;
      speakerKnown = true;
      if (inherits) carried.set(channel.rawId, { speaker, image: sourceImage });
    } else if (inherits) {
      const previous = carried.get(channel.rawId);
      if (previous) {
        speaker = previous.speaker;
        speakerKnown = true;
        sourceImage = sourceImage || previous.image;
      }
    }

    const { type, diceKind } = classifyRoll(element);
    /* 스위치가 꺼져 있거나 단순 /desc 라면 렌더러는 계속 text 만 쓴다. */
    const desc = styledDesc(element);

    /* 복사할 때 딸려 온 빈 줄은 출력에 넣지 않는다.
     *
     * 단 **글자가 없다고 빈 줄인 것은 아니다.** 그림 한 장만 들어 있는 묘사가
     * 실제로 있는데(장 배너 같은 것), `textOf` 는 글자와 `<br>` 만 모으므로
     * `<img>` 는 한 글자도 보태지 않는다. 예전에는 그런 줄이 여기서 통째로
     * 사라졌다 — 그림이 깨져 보인 것이 아니라 줄 자체가 없어졌다.
     *
     * 그래서 살려 둔 묘사 내용이 있으면 남긴다. 그 줄을 실제로 그릴지는 렌더러가
     * 정한다(`hasVisibleContent`) — 서식 보존이 꺼져 있으면 글자만 쓰는 길이라
     * 그릴 것이 없고, 켜져 있으면 그림이 내용이다. */
    if (!text.trim() && !desc.html.trim() && !content.hasImage) {
      droppedEmpty += 1;
      return;
    }

    if (!channelLabels.has(channel.rawId)) {
      channelLabels.set(channel.rawId, channel.label);
    }

    messages.push({
      index: messages.length,
      sourceIndex,
      tab: channel.rawId,
      speaker,
      /* 화자 칸이 있었는가. 이름이 공백인 화자(true)와 화자가 없는 줄(false)을
       * 가르는 값이다. 다른 포맷은 싣지 않는다 — 거기서는 화자 칸이 언제나 있다. */
      speakerKnown,
      text,
      roll20DescHtml: desc.html,
      roll20DescStyle: desc.style,
      /* 서식 없는 본문. 그림이 있을 때만 만든다 — 그림은 서식이 아니라 콘텐츠라
       * 묘사 서식 보존을 꺼도 남아야 한다. `/desc` 만의 이야기가 아니다. */
      roll20PlainHtml: content.html,
      // Roll20 은 화자별 색을 싣지 않는다. 사용자가 Info 탭에서 고른다.
      sourceColor: DEFAULT_COLOR,
      sourceImage,
      type,
      statChange: null,
      diceKind,
    });
  });

  if (!messages.length) warn('읽을 수 있는 메시지가 없습니다.');

  const tabs = collectTabs(messages, channelLabels);

  return {
    format: FORMAT_NAME,
    elementCount: elements.length,
    messages,
    tabs,
    characters: collectCharacters(messages),
    droppedEmpty,
    warnings,
  };
}

// ────────────────────────────────────────────────────────── 내부

const messagesOf = (doc) => [...doc.querySelectorAll('div.message')];

function channelOf(element, text = '') {
  if (DECS_PREFIX.test(text) || DESC_PREFIX.test(text)) return NARRATION_CHANNEL;
  return CHANNELS.find((c) => element.classList.contains(c.className)) ?? DEFAULT_CHANNEL;
}

/* 화자. 이름 뒤 콜론은 Roll20 이 그릴 때 붙이는 것이라 뗀다. 그 앞은 손대지
 * 않는다 — `(From )` `(To ✐)` 처럼 괄호와 공백이 이름의 일부인 줄이 있고,
 * 이름이 콜론 하나뿐인 줄(`:`)은 '이름 없는 화자'라는 뜻이다.
 * → null 이면 이 줄에는 이름 칸이 없다(= 앞 화자가 이어진다). */
function speakerOf(element) {
  const by = element.querySelector(':scope > span.by');
  return by ? by.textContent.replace(/:$/, '') : null;
}

/** `/em`. 화자가 없는 것이 정상인 연출 줄이라 앞 화자를 물려받지 않는다. */
const isEmote = (element) => element.classList.contains('emote');

function avatarOf(element) {
  return element.querySelector(':scope > div.avatar > img')?.getAttribute('src')?.trim() ?? '';
}

/* 주사위 판정. Roll20 은 마크업이 종류를 직접 말해 준다.
 *   판정 템플릿(<table>)  성공/실패 등급이 붙는 기능 판정 → check
 *   인라인 굴림만          단순 굴림                      → plain */
function classifyRoll(element) {
  if (element.querySelector('[class*=sheet-rolltemplate]')) {
    return { type: 'dice', diceKind: 'check' };
  }
  if (element.querySelector('.inlinerollresult')) {
    return { type: 'dice', diceKind: 'plain' };
  }
  return { type: 'normal', diceKind: null };
}

/* 본문. 화자·두상·구분선을 빼고 모으며, 주사위는 읽을 수 있는 문장으로 편다.
 *
 * 줄 단위 trim 은 하지 않는다. `<span class="by">:</span> 듣기 판정` 처럼
 * 이름 칸 뒤의 공백 한 칸은 작성자가 아니라 Roll20 이 넣은 것이지만, CCFOLIA
 * 쪽도 같은 자리의 공백을 살려 두므로 두 포맷의 결과를 같게 맞춘다. */
function contentOf(element) {
  const doc = element.ownerDocument;
  const parts = [];
  let text = '';
  let buffer = '';
  let hasImage = false;

  const flush = () => {
    if (buffer) parts.push(toHtmlText(buffer));
    buffer = '';
  };
  const add = (value) => {
    text += value;
    buffer += value;
  };

  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === TEXT_NODE) {
        add(child.nodeValue);
        continue;
      }
      if (child.nodeType !== ELEMENT_NODE) continue;
      if (child.nodeName === 'BR') {
        add('\n');
        continue;
      }
      /* 그림은 글자를 한 자도 보태지 않지만 엄연한 내용이다. 예전에는 이 순회가
       * `<img>` 를 그냥 지나쳐서, `/desc` 가 아닌 줄의 그림은 어느 쪽 스위치에서도
       * 나오지 않았다. */
      if (child.nodeName === 'IMG') {
        const image = descImage(child, doc);
        if (!image) continue;
        flush();
        parts.push(image.outerHTML);
        hasImage = true;
        continue;
      }

      const className = child.getAttribute('class') ?? '';
      if (CHROME_RE.test(className)) continue;
      if (ROLL_TEMPLATE_RE.test(className)) {
        add(rollTemplateText(child));
        continue;
      }
      if (INLINE_ROLL_RE.test(className)) {
        add(inlineRollText(child));
        continue;
      }
      walk(child);
    }
  };

  walk(element);
  flush();

  return { text, html: hasImage ? parts.join('') : '', hasImage };
}

/* 꾸밈이 있는 `.message.desc` 를 판 하나로 보관한다.
 *
 * `<div class="message desc">` 한 덩이가 곧 한 칸이다. **그 div 자신의 style 이
 * 묘사의 절반이다** — 배경·안쪽 여백·기울임·굵기·가운데 정렬·글자 크기·글자색이
 * 거기 걸려 있고 안쪽 조각들은 그중 일부만 덮어쓴다. 예전에는 자식만 훑어서
 * 그 절반을 통째로 잃었다. 지금은 루트 style 을 `style` 로, 안쪽을 `html` 로
 * 따로 돌려주고 렌더러가 판 하나로 세운다.
 *
 * - 꾸밈이 하나도 없는 /desc(글자와 <br> 뿐)는 style·html 둘 다 비어서, 렌더러가
 *   기존 일반 텍스트 경로로 간다.
 * - 링크·이미지·이벤트·class 같은 동작/구조 정보는 복사하지 않는다(`<a>` 는 글자만
 *   남기고 span 이 된다).
 * - 주사위는 기존의 문장 변환 규칙을 지켜야 하므로 이 경로에서 제외한다.
 * - `spacer` 는 복사하지 않는다. 그건 묘사의 일부가 아니라 Roll20 이 말덩이를
 *   갈라 놓으려고 채팅창 좌우 끝까지 흘려 둔 줄이다(가로 음수 여백).
 *
 * @returns {{ style: string, html: string }}
 */
function styledDesc(element) {
  const empty = { style: '', html: '' };
  if (!element.classList.contains('desc')) return empty;
  if (element.querySelector('[class*=sheet-rolltemplate], .inlinerollresult')) return empty;

  const doc = element.ownerDocument;
  const box = doc.createElement('div');
  let decorated = false;

  for (const child of element.childNodes) {
    decorated = copyDescNode(child, box, doc) || decorated;
  }

  const style = safeDescStyle(element, true);
  if (!style && !decorated) return empty;

  markEdgeBleed(box);
  return { style, html: box.innerHTML };
}


/** 안전한 묘사 노드를 target 에 복제하고, 실제 꾸밈이 있었는지 돌려준다. */
function copyDescNode(node, target, doc) {
  if (node.nodeType === TEXT_NODE) {
    target.append(doc.createTextNode(node.nodeValue));
    return false;
  }
  if (node.nodeType !== ELEMENT_NODE) return false;

  if (node.nodeName === 'BR') {
    target.append(doc.createElement('br'));
    return false;
  }

  if (node.nodeName === 'IMG') return copyDescImage(node, target, doc);
  if (DESC_SKIP_TAGS.has(node.nodeName)) return false;

  const className = node.getAttribute('class') ?? '';
  if (CHROME_RE.test(className) || ROLL_TEMPLATE_RE.test(className) || INLINE_ROLL_RE.test(className)) {
    return false;
  }

  const sourceStyle = safeDescStyle(node);
  const tagStyle = DESC_TAG_STYLES.get(node.nodeName) ?? '';
  const hasOwnStyle = Boolean(sourceStyle || tagStyle);

  /* 서식 없는 컨테이너는 껍데기를 버리고 자식만 걷는다. 자식 안의 strong/span 은
   * 그대로 발견되므로, 불필요한 Roll20 DOM 구조만 최종 HTML 에서 빠진다. */
  if (!hasOwnStyle) {
    let decorated = false;
    for (const child of node.childNodes) {
      decorated = copyDescNode(child, target, doc) || decorated;
    }
    return decorated;
  }

  const output = doc.createElement(DESC_BLOCK_TAGS.has(node.nodeName) ? 'div' : 'span');
  output.setAttribute('style', [tagStyle, sourceStyle].filter(Boolean).join(';'));
  if (bleedsToEdge(output, node)) output.setAttribute('class', DESC_BLEED_CLASS);

  let childDecorated = false;
  for (const child of node.childNodes) {
    childDecorated = copyDescNode(child, output, doc) || childDecorated;
  }
  target.append(output);
  return hasOwnStyle || childDecorated;
}

/* 판의 맨 위·맨 아래에 닿아 있는 배경 블록에 표시를 하나 더 남긴다.
 *
 * 판은 위아래로도 안쪽 여백을 갖는다. 띠가 그 여백 안에서 시작하면 구분선과 띠
 * 사이에 판 배경색이 얇게 비친다. 그 줄만 세로 여백까지 되돌려 빼야 구분선과
 * 띠가 맞닿는다(theme/css.js 의 `rawDesc`).
 *
 * `:first-child` 로 CSS 에서 고르지 않는 이유는, 글자가 먼저 나오고 그 뒤에 띠가
 * 오는 묘사에서도 그 띠가 첫 **요소**라 걸리기 때문이다. 그때 위로 당기면 띠가
 * 앞 글자를 덮는다. 그래서 '앞에 보이는 것이 하나도 없는가' 를 여기서 본다 —
 * 공백뿐인 글자는 블록 사이에서 사라지므로 없는 것으로 친다. */
function markEdgeBleed(box) {
  const shown = [...box.childNodes].filter(
    (node) => node.nodeType === ELEMENT_NODE
      || (node.nodeType === TEXT_NODE && node.nodeValue.trim() !== ''),
  );
  const first = shown[0];
  const last = shown[shown.length - 1];

  if (first?.classList?.contains(DESC_BLEED_CLASS)) {
    first.classList.add(`${DESC_BLEED_CLASS}-top`);
  }
  if (last?.classList?.contains(DESC_BLEED_CLASS)) {
    last.classList.add(`${DESC_BLEED_CLASS}-bottom`);
  }
}

/* 판 좌우 끝까지 흘릴 조각인가. 살아남은 style 을 기준으로 본다 — 걸러진 값은
 * 출력에 없으므로 판단의 근거가 될 수 없다(`background: url(...)` 은 걸러진다).
 *
 * 줄을 통째로 쓰는 블록이면서 배경이 실제로 칠해지는 것만 고른다. Roll20 복사본은
 * 글자 조각마다 `background-color: transparent` 를 달고 오는데, 그것까지 흘리면
 * 아무것도 아닌 span 이 판 밖으로 삐져나간다. */
function bleedsToEdge(output, node) {
  const block = DESC_BLOCK_TAGS.has(node.nodeName)
    || output.style.getPropertyValue('display') === 'block';
  if (!block) return false;

  const fill = output.style.getPropertyValue('background-color')
    || output.style.getPropertyValue('background');
  return isOpaqueFill(fill);
}

/** `transparent` · `none` · 알파 0 은 칠하지 않는 것으로 본다. */
function isOpaqueFill(value) {
  const fill = value.trim().toLowerCase();
  if (!fill || fill === 'transparent' || fill === 'none') return false;
  return !/rgba\([^)]*,\s*0(?:\.0+)?\s*\)/.test(fill);
}

/* 묘사 안의 그림.
 *
 * 원본 태그를 복사하지 않고 필요한 값만 읽어 새로 만든다. Roll20 이 붙여 둔
 * `draggable` 이나 계산된 style 은 가져오지 않는다 — 그림이 판을 넘지 않게 하는
 * 것만 필요하고, 그 규칙은 우리가 정하는 편이 낫다.
 *
 * 주소는 두상과 같은 규칙을 탄다(`safeImageUrl`). `https://` · `data:image/` · `//`
 * 만 통과하므로 `javascript:` 같은 것이 src 로 들어올 수 없고, 로컬 경로는 남의
 * 화면에서 어차피 깨지므로 버린다. 주소를 바꾸거나 받아 오지 않는다 — 원본 주소를
 * 그대로 잇는다.
 *
 * `style` 을 속성으로 박는 이유는 나머지 서식과 같다. 티스토리가 `<style>` 을
 * 지워도 그림이 판 밖으로 삐져나가지 않아야 한다. */
function copyDescImage(node, target, doc) {
  const image = descImage(node, doc);
  if (!image) return false;
  target.append(image);
  return true;
}

/** 안전한 `<img>` 하나. 만들 수 없으면 null. 본문 순회와 묘사 정리가 같이 쓴다. */
function descImage(node, doc) {
  const src = safeImageUrl(node.getAttribute('src'));
  if (!src) return null;

  const image = doc.createElement('img');
  image.setAttribute('src', src);
  // alt 는 비어 있어도 넣는다. 그래야 읽어 주는 기계가 주소를 읽지 않고 건너뛴다.
  image.setAttribute('alt', (node.getAttribute('alt') ?? '').trim());

  const title = (node.getAttribute('title') ?? '').trim();
  if (title) image.setAttribute('title', title);

  image.setAttribute('style', 'max-width:100%;height:auto;border:0;vertical-align:middle');
  return image;
}

/* 허용한 CSS 선언만 브라우저 CSS 파서로 다시 직렬화한다.
 *
 * 음수 세로 여백은 버린다. Roll20 은 안쪽 조각이 판의 여백을 뚫고 나가게 하려고
 * 음수를 쓰는데(`margin: -9.5px -15.5px -7.5px`), 그걸 그대로 두면 사용자가
 * 안쪽 여백을 키워도 내용이 다시 바깥으로 밀려 나가 설정이 무효가 된다.
 * 가로 음수는 애초에 허용 목록에 없다. */
function safeDescStyle(element, isRoot = false) {
  if (!element.hasAttribute('style')) return '';

  const inline = isInlineLevel(element);
  const probe = element.ownerDocument.createElement('span');
  for (const property of DESC_STYLE_PROPERTIES) {
    if (isRoot && DESC_ROOT_DROP.has(property)) continue;

    const value = element.style.getPropertyValue(property).trim();
    if (!value || value.length > 300 || UNSAFE_STYLE_VALUE_RE.test(value)) continue;
    if (property === 'display' && !DESC_DISPLAY_VALUES.has(value.toLowerCase())) continue;
    if (property === 'background-image' && !DESC_GRADIENT_RE.test(value)) continue;
    if (property.startsWith('margin') && !allowsMargin(property, value, inline)) continue;
    probe.style.setProperty(property, value);
  }
  return probe.getAttribute('style')?.replace(/;\s*$/, '') ?? '';
}

/* 줄을 통째로 쓰지 않는 조각인가. 여백을 어디까지 받을지가 여기서 갈린다. */
function isInlineLevel(element) {
  if (DESC_BLOCK_TAGS.has(element.nodeName)) return false;
  return element.style.getPropertyValue('display').trim().toLowerCase() !== 'block';
}

/* 여백을 받을지 정한다.
 *
 * 줄을 통째로 쓰는 블록은 **세로 양수만** 받는다. Roll20 은 그런 블록의 가로 여백에
 * 음수를 넣어 판을 채팅창 좌우 끝까지 흘려보내는데(`margin-left:-15px`), 그 폭은 우리
 * 문서의 폭이 아니다. 좌우로 흘릴 띠는 우리 설정값으로 따로 계산한다(theme/css.js 의
 * `rawDesc`). 음수 세로 여백도 같은 이유로 버린다 — 그게 남으면 사용자가 안쪽 여백을
 * 키워도 내용이 다시 바깥으로 밀려 설정이 무효가 된다.
 *
 * 글줄 안에 놓이는 조각(배지 같은 `display:inline-block`)은 네 방향을 다 받는다.
 * 거기 붙은 `margin-left:-4px` 는 글자 사이를 맞추려는 값이지 판을 넓히려는 값이
 * 아니고, 줄 흐름 안에서만 움직이므로 행이나 탭 표시 자리를 흔들지 않는다. */
function allowsMargin(property, value, inline) {
  if (inline) return true;
  if (property === 'margin-left' || property === 'margin-right') return false;
  return parseFloat(value) >= 0;
}

/* 판정 템플릿 → `관찰력 ＞ 기준치 80/40/16 · 굴림 75 · 보통 성공`
 *
 * 줄을 골라내지 않고 전부 싣는다. 보너스·패널티 주사위를 굴린 판정은 결과가
 * 한 줄이 아니라 `+2 실패 / +1 실패 / 0 실패 …` 다섯 줄로 오는데, 그중
 * 마지막 줄만 '판정 결과'라고 집으면 실제와 다른 문장이 된다. */
function rollTemplateText(element) {
  const caption = element.querySelector('caption')?.textContent.trim() ?? '';
  const rows = [];

  for (const row of element.querySelectorAll('tr')) {
    const label = row.querySelector('.sheet-template_label')?.textContent.trim().replace(/:\s*$/, '').trim() ?? '';
    const value = row.querySelector('.sheet-template_value')?.textContent.trim() ?? '';
    /* Roll20 템플릿의 결과 행은 값 자체가 `보통 성공`처럼 의미를 가지므로,
     * `판정결과`라는 고정 라벨은 출력에서 반복하지 않는다. 띄어쓰기가 섞인
     * `판정 결과` 형식도 같은 라벨로 취급한다. */
    const outputLabel = /^판정\s*결과$/i.test(label) ? '' : label;
    if (outputLabel || value) rows.push([outputLabel, value].filter(Boolean).join(' '));
  }

  if (!rows.length) return caption;
  return caption ? `${caption} ${RESULT_MARKER} ${rows.join(' · ')}` : rows.join(' · ');
}

/* 인라인 굴림 → `1d10 ＞ 6`. 굴림식은 title 에만 있다 (`Rolling 1d10 = (6)`).
 * title 이 없는 줄도 있어서 — 복사 과정에서 떨어져 나간다 — 그때는 숫자만 남긴다. */
function inlineRollText(element) {
  const value = element.textContent.trim();
  const match = ROLLING_RE.exec(element.getAttribute('title') ?? '');
  return match ? `${match[1].trim()} ${RESULT_MARKER} ${value}` : value;
}
