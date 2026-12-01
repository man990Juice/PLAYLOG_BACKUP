/* ParsedLog + Info + Theme → 최종 HTML.
 *
 * 본문을 만드는 코드는 이것 하나뿐이다. 미리보기 / 저장 / 복사가 전부 같은
 * render() 를 거치므로 미리보기와 실제 출력이 어긋날 수 없다.
 *
 * 색 규칙: 본문은 언제나 원본의 메시지별 색을 쓴다. 같은 화자도 메시지마다 색이
 * 다를 수 있다. 캐릭터별로 지정한 색은 **이름표에만** 적용한다.
 */

import { generateCss } from '../theme/css.js';
import { inlineStyles } from './inline.js';
import { toHtmlText, cssUrl, escapeAttribute, escapeText, safeImageUrl } from './escape.js';

export const FRAGMENT = 'fragment';
export const STANDALONE = 'standalone';

/* 스타일시트만. 티스토리 '스킨 편집 → CSS' 에 붙여넣는 선택 출력이다.
 * 복사용 HTML 조각은 내장 두상을 포함한 스타일을 인라인으로 싣기 때문에
 * 두상 표시를 위해 별도의 스킨 CSS 를 설치할 필요가 없다. */
export const SKIN = 'skin';

/** @returns {{ html: string, messageCount: number }} */
export function render({ parsed, info, theme, mode = FRAGMENT, title }) {
  const tabs = new Map(parsed.tabs.map((tab) => [tab.rawId, tab]));
  const included = new Set(
    [...info.tabs].filter(([, config]) => config.include).map(([rawId]) => rawId),
  );

  const avatars = avatarPool(theme);
  const messages = parsed.messages.filter(
    (message) => included.has(message.tab) && hasVisibleContent(message, theme),
  );
  const body = [
    header(info, title),
    ...messageList(messages, tabs, info, theme, avatars, parsed.format),
  ].join('\n');
  const themeCss = generateCss(theme);
  const avatarCss = avatars.css();
  const css = [themeCss, avatarCss].filter(Boolean).join('\n');
  const log = `<div class="ccf-log">\n${body}\n</div>`;

  /* 조각은 같은 규칙을 두 번 싣는다. 티스토리는 붙여넣은 글에서 `<style>` 을
   * 지우므로(실측 — `<iframe>` 과 style 속성은 남긴다) 스타일시트만 믿으면
   * 레이아웃이 통째로 날아간다. 스킨 CSS 를 손본 사람에게는 `<style>` 이,
   * 그냥 붙여넣은 사람에게는 style 속성이 화면을 지킨다.
   *
   * 단독 문서는 제 스타일시트를 지울 사람이 없으니 그대로 둔다. */
  if (mode === SKIN) return { html: css, messageCount: messages.length };

  const html = mode === STANDALONE
    ? standalone(css, log, title)
    /* 두상 규칙은 인라인 결과 안에 이미 한 번 들어간다. 조각의 <style> 에까지
     * 복제하면 내장 base64 이미지가 두 벌이 되어 티스토리 저장 한도만 낭비한다. */
    : `<style>\n${themeCss}\n</style>\n${inlineStyles(css, log)}`;

  return { html, messageCount: messages.length };
}

function header(info, title) {
  const card = safeImageUrl(info.cardImage);
  const heading = (title ?? '').trim();
  if (!card && !heading) return '';

  /* 머리말도 `div` 다. `<header>` 와 `<h1>` 이던 시절, 티스토리에 붙여넣으면
   * 제목만 스킨이 정한 크기로 줄어들었다(본문 대사는 멀쩡했다). 블로그 스킨은
   * 글 영역의 제목 태그에 자기 규칙을 걸어 두고, 그게 `!important` 면 우리가
   * 태그에 박아 둔 style 속성도 진다. 클래스 이름은 우리 것이라 아무도 건드리지
   * 않으므로, 태그만 중립적인 것으로 바꾸면 스킨의 사정권에서 벗어난다.
   *
   * 의미를 잃지도 않는다. 블로그 글 안에서 `<h1>` 은 이미 글 제목의 몫이고,
   * 로그 제목이 그 자리를 또 차지할 이유가 없다. */
  return `<div class="ccf-head">${
    card ? `<img class="ccf-card" src="${escapeAttribute(card)}" alt="">` : ''
  }${heading ? `<div class="ccf-title">${escapeText(heading)}</div>` : ''}</div>`;
}

/* 두상 이미지를 CSS 클래스로 모은다.
 *
 * 신버전 export 는 두상을 메시지마다 들고 있고, 그 주소가 base64 data URI 인
 * 경우가 있다. 이미지마다 CSS 사용자 속성 하나를 만들고 메시지에는 그 속성을
 * 가리키는 짧은 var() 만 남긴다. 복사용 조각에서도 실제 이미지 데이터는 로그
 * 루트에 한 번만 들어가므로, <style> 이 제거되어도 두상은 남고 용량은 불어나지
 * 않는다.
 *
 * 캐릭터별로 지정한 짧은 URL 도 같은 길을 지난다. 경로가 하나뿐이어야 두 종류가
 * 섞인 로그에서도 결과가 같다.
 *
 * 이미지를 그리는 scope 의 메시지만 모은다. 두상을 감췄거나 그 자리에 글자를
 * 놓기로 한 scope 에서는, 보이지도 않을 이미지 데이터를 출력에 넣을 이유가 없다.
 * 두상 설정은 scope 마다 따로라서 판단도 메시지마다 한다. */
function avatarPool(theme) {
  const ids = new Map();
  const showsImages = (scope) => theme.layout.scopes[scope]?.avatar.mode === 'show';

  return {
    /** 이 주소를 그릴 클래스 이름. 주소가 없거나 두상을 안 그리면 빈 문자열. */
    classFor(url, scope) {
      const safe = showsImages(scope) ? cssUrl(safeImageUrl(url)) : '';
      if (!safe) return '';
      if (!ids.has(safe)) ids.set(safe, ids.size);
      return ` ccf-av-${ids.get(safe)}`;
    },

    /* 실제 주소는 로그 루트의 사용자 속성에 한 번만 둔다. 각 두상은 짧은 var()
     * 참조만 가져 메시지가 많아도 base64 가 반복되지 않는다. 테마의 공통 두상
     * 규칙보다 우선하도록 이미지 선택자에는 `.ccf-log` 범위를 유지한다. */
    css() {
      if (!ids.size) return '';
      const properties = [...ids]
        .map(([url, id]) => `  --ccf-av-${id}: url("${url}");`)
        .join('\n');
      const references = [...ids]
        .map(([, id]) => `.ccf-log .ccf-av-${id} { background-image: var(--ccf-av-${id}); }`)
        .join('\n');
      return `.ccf-log {\n${properties}\n}\n${references}`;
    },
  };
}

/* 이름표에 붙는 글자 조각. 테마가 정하지만 CSS 가 아니라 마크업이 들고 있다.
 *
 * 예전에는 둘 다 `::before` / `::after` 의 content 였다. 같은 문자열을 메시지
 * 수천 번 반복하지 않아 출력이 짧았지만, 티스토리가 `<style>` 을 지우면 글자가
 * 통째로 사라진다. 가상 요소는 얹을 태그가 없어 style 속성으로 풀 수 없다.
 *
 * 둘 다 `.ccf-name` **안**에 들어간다. 그래야 색·글꼴·크기가 이름을 그대로
 * 타고, 캐릭터별 이름 색 지정도 이 글자들에 똑같이 걸린다.
 *
 * 붙는 공백은 일반 공백이 아니라 nbsp(`&#160;`)다. 일반 공백은 접히는 대상이라
 * 이름이 공백으로 끝나는 화자(실제로 있다)에서는 옆 공백과 합쳐져 사라지고,
 * 줄바꿈이 하필 그 자리에서 일어나 콜론만 다음 줄로 넘어가기도 한다. */
function nameDecor(theme) {
  const glyphs = {};
  for (const [scope, box] of Object.entries(theme.layout.scopes)) {
    const { mode, glyph } = box.avatar;
    glyphs[scope] = mode === 'glyph' && glyph
      ? `<span class="ccf-glyph">${escapeText(glyph)}&#160;</span>`
      : '';
  }

  return {
    glyphs,
    colon: theme.layout.nameInline ? '<span class="ccf-colon">&#160;:</span>' : '',
    /* 한 줄 레이아웃에서 '동일한 화자 생략' 을 켜면 이름 없는 줄에도 콜론을 단다.
     * 이어 말하는 줄은 이름이 빠진 채 대사만 남는데, 이름 없는 줄도 똑같이 대사만
     * 있으면 둘을 가를 수 없다. 콜론이 '여기서 새 발화가 시작된다' 를 대신 말한다. */
    // 앞에 붙을 이름이 없으므로 콜론 앞 공백도 뺀다(`: 대사`).
    blankColon: theme.layout.nameInline && theme.layout.skipRepeatName
      ? '<span class="ccf-colon">:</span>'
      : '',
  };
}

/* '동일한 화자 생략' 에서 같은 화자로 볼 기준. 이름을 그리는 줄(대사·주사위)만
 * 이어지고, 스탯 변동과 서식 보존 묘사 판은 흐름을 끊는다(null).
 *
 * 탭이 바뀌면 끊는다. 다른 탭의 말을 같은 사람의 이어진 말로 붙이면 탭 표시가
 * 붙는 첫 줄에 이름이 없어 누가 어디서 한 말인지 알 수 없다.
 * 화면에 적히는 이름으로 비교한다 — Info 탭에서 두 화자를 같은 이름으로 묶었으면
 * 독자에게도 한 사람이다. 화자가 없다고 말한 줄(묘사)은 이름이 공백인 화자와
 * 글자가 같아도 다른 무리다. */
function speakerKey(message, info, theme) {
  if (message.type === 'stat' || usesRawDesc(message, theme)) return null;
  const config = noSpeaker(message) ? undefined : info.characters.get(message.speaker);
  const name = config?.displayName ?? message.speaker ?? '';
  return `${message.tab}\u0000${noSpeaker(message)}\u0000${name}`;
}

function messageList(messages, tabs, info, theme, avatars, format) {
  const showBadge = theme.layout.tabBadge !== 'none';
  const decor = nameDecor(theme);
  let previousTab = null;

  const keys = theme.layout.skipRepeatName
    ? messages.map((message) => speakerKey(message, info, theme))
    : [];
  const joins = (a, b) => keys[a] != null && keys[a] === keys[b];
  const scopeOf = (message) => tabs.get(message.tab)?.scope ?? 'others';

  return messages.map((message, index) => {
    /* cont   앞줄과 같은 화자 — 이름을 빼고 두상 칸은 자리만 남긴다.
     * joined 다음 줄이 이어 받는다 — 이 줄 아래 구분선을 배경색으로 지운다. */
    const link = { cont: joins(index, index - 1), joined: joins(index, index + 1) };
    const tab = tabs.get(message.tab);
    const scope = tab?.scope ?? 'others';
    const startsGroup = message.tab !== previousTab;
    const roll20Narration = format === 'roll20' && message.tab === 'other';

    /* Roll20 묘사 표시는 일반 탭 표시 설정과 별개다. 묘사 묶음 첫 줄 오른쪽 위에
     * ▼를 두고, 그 외 탭만 사용자가 고른 탭 표시 on/off와 위치를 따른다.
     *
     * 단 묘사 서식 보존을 켜면 ▼를 뺀다. 그때는 묘사 판이 제 배경과 서식으로
     * 스스로 묘사임을 드러내므로 표식이 같은 말을 한 번 더 하는 셈이다. 줄과
     * 서식은 그대로 그리고 표시만 빼는 것이라, 끄면 다시 나타난다.
     *
     * 판단 기준은 화면에 적히는 탭 이름이 아니라 `format` 과 `rawId` 다. scope 는
     * 쓸 수 없다 — `others` 에는 귓속말·숨김처럼 묘사가 아닌 탭도 함께 들어간다. */
    const narrationBadge = roll20Narration && !theme.layout.preserveRoll20DescStyle;

    const badge = roll20Narration
      ? (startsGroup && narrationBadge ? '<span class="ccf-narration-tab">▼</span>' : '')
      : showBadge && scope !== 'main' && startsGroup
        ? `<span class="ccf-tab">${escapeText(tab?.displayName ?? message.tab)}</span>`
        : '';
    previousTab = message.tab;

    const next = messages[index + 1];
    if (usesRawDesc(message, theme)) {
      /* 묘사 판끼리는 구분선 없이 붙인다. 아래가 묘사가 아닌 줄이면 선을 살리되
       * 색은 **아랫줄의 scope** 를 따른다(theme/css.js). 묘사와 맞닿은 경계는
       * 위아래 순서와 상관없이 상대 줄의 구분선 색으로 그린다. */
      const edge = next && !usesRawDesc(next, theme) ? scopeOf(next) : null;
      return descRow(message, scope, badge, edge);
    }

    /* 바로 아래가 main 인 그 외 줄은 경계선을 main 색으로 그린다(theme/css.js).
     * 아래가 묘사 판이면 이 줄 자신의 색이 맞으므로 건드리지 않는다. 이어 말하는
     * 줄은 선 자체가 지워지므로 역시 건드리지 않는다. */
    const toMain = scope !== 'main' && !link.joined && Boolean(next)
      && !usesRawDesc(next, theme) && scopeOf(next) === 'main';

    const row = message.type === 'stat' ? statRow(message, scope)
      : message.type === 'dice' ? diceRow(message, scope, badge, info, avatars, decor, link)
      : normalRow(message, scope, badge, info, avatars, decor, theme, link);
    return toMain ? row.replace('class="ccf-msg ', 'class="ccf-msg ccf-to-main ') : row;
  });
}

/* 대사·주사위 줄이 공통으로 쓰는 화자 칸 — 이름표, 두상, 행에 붙일 클래스.
 *
 * 두상 자격은 콜론을 억지로 단 이름표가 아니라 원래 이름표로 판단한다. 이름 없는
 * 줄에 콜론이 붙었다고 원본이 실어 보낸 두상까지 그리면 없던 상자가 생긴다.
 *
 * 이어 말하는 줄의 두상 칸은 비워 두되 자리는 남긴다. 칸째 빼면 그 줄만 대사
 * 시작점이 왼쪽으로 튀어나온다. */
function speakerParts(message, scope, info, avatars, decor, link) {
  const config = noSpeaker(message) ? undefined : info.characters.get(message.speaker);
  const name = config?.displayName ?? message.speaker;
  const plain = nameLabel(name, scope, decor, blankNamed(message));
  const label = plain || decor.blankColon;
  const avatarBox = avatarMarkup(message, config, showsAvatar(message, plain), scope, avatars);

  if (!link?.cont) {
    return { config, label, avatarBox, classes: link?.joined ? ' ccf-joined' : '' };
  }
  return {
    config,
    label: '',
    avatarBox: avatarBox ? '<div class="ccf-avatar"></div>' : '',
    classes: ` ccf-cont${link.joined ? ' ccf-joined' : ''}`,
  };
}

/* 두상은 Info 탭에서 캐릭터별로 지정한 것이 먼저다. 지정이 없으면 로그가 그
 * 메시지에 실어 보낸 두상을 쓴다. 신버전 로그는 같은 화자도 칸마다 다른 두상을
 * 쓸 수 있으므로 캐릭터 하나로 뭉뚱그리면 표정이 전부 사라진다.
 * 반대로 한 얼굴로 통일하고 싶으면 Info 탭에 URL 을 넣으면 된다. */
/* 이름 없는 묘사에도 원본이 빈 이미지/자리표시자 URL 을 실을 수 있다. URL 존재를
 * 실제 두상이 있다는 뜻으로 취급하면 원래 없던 상자가 생긴다. 이 줄에서는 Info 에
 * 사용자가 직접 지정한 두상만 쓰고, 이름 있는 줄은 원본 두상도 사용한다.
 * 그릴 두상이 없으면 요소 자체를 생략해 폭과 본문 사이 간격도 남기지 않는다.
 * 일반 대사와 주사위는 반드시 같은 판단을 사용한다. */
function avatarMarkup(message, config, identity, scope, avatars) {
  const explicitImage = safeImageUrl(config?.imageUrl);
  const image = explicitImage || (identity ? message.sourceImage : '');
  const avatar = avatars.classFor(image, scope);
  return avatar ? `<div class="ccf-avatar${avatar}"></div>` : '';
}

function normalRow(message, scope, badge, info, avatars, decor, theme, link) {
  const { config, label, avatarBox, classes } = speakerParts(message, scope, info, avatars, decor, link);

  return `<div class="ccf-msg ccf-normal ccf-${scope}${classes}" style="${inlineColors(message, config)}">
  ${avatarBox}
  <div class="ccf-content">${badge}${label ? `<div class="ccf-name">${label}</div>` : ''}<div class="ccf-text">${messageText(message, theme)}</div></div>
</div>`;
}

/* 파서가 안전하게 정리해 둔 Roll20 묘사 서식은 사용자가 켠 경우에만 쓴다.
 * 필드가 없는 다른 포맷과 단순 /desc 는 항상 기존 일반 텍스트 경로다. */
const usesRawDesc = (message, theme) =>
  Boolean(theme.layout.preserveRoll20DescStyle && message.roll20DescHtml);

/* 그릴 것이 있는 줄인가.
 *
 * 파서는 그림 한 장만 든 묘사도 남겨 둔다 — `<img>` 는 글자를 한 자도 보태지
 * 않지만 엄연한 내용이라, 글자가 없다는 이유로 버리면 줄째 사라진다. 다만 그
 * 그림이 실제로 그려지는지는 테마가 정한다. 묘사 서식 보존이 꺼져 있으면 글자만
 * 쓰는 길로 가므로 그릴 것이 없고, 그때 줄을 남기면 빈 칸에 구분선만 하나 남는다.
 *
 * 글자가 없어도 그리는 줄이 따로 있으므로(스탯 변동은 내용이 `statChange` 에
 * 있다) 일반 대사에만 건다. */
const hasVisibleContent = (message, theme) =>
  message.type !== 'normal' || Boolean(message.text.trim())
  || Boolean(message.roll20PlainHtml) || usesRawDesc(message, theme);

/* 꾸밈이 있는 `/desc` 는 **원본 판을 그대로 세운다.**
 *
 * `<div class="message desc">` 한 덩이가 곧 한 칸이라, 배경도 안쪽 여백도 그 div
 * 자신이 들고 있다. 그것을 테마 대사창 안에 한 겹 더 넣으면 판이 판 안에 들어가
 * 여백이 이중이 되고, 원본이 가운데로 맞춰 둔 글이 안쪽으로 밀린다. 그래서 이
 * 줄에서는 테마가 칠하는 배경과 안쪽 여백을 비켜 주고(`ccf-desc-raw`, theme/css.js)
 * 원본 판이 칸 전체를 쓴다. 구분선은 묘사가 아닌 줄과 맞닿을 때만 그리고
 * (`edge`), 탭 표시는 테마 몫이므로 그대로 남는다.
 *
 * 이름도 두상도 그리지 않는다. 묘사는 화자가 없는 줄이다(parser/roll20.js).
 * 색은 원본 판이 제 style 로 들고 있으므로 행에 색을 얹지 않는다 — 얹으면 원본이
 * 색을 지정하지 않은 조각까지 테마 색으로 덮인다. */
function descRow(message, scope, badge, edge) {
  const style = message.roll20DescStyle
    ? ` style="${escapeAttribute(message.roll20DescStyle)}"`
    : '';

  /* `.ccf-content` 는 그대로 쓴다. 행이 flex 라 판을 직접 넣으면 글자 폭만큼만
   * 줄어들어 원본처럼 칸을 가득 채우지 못하고, 탭 표시가 쓰는 float 도 깨진다. */
  return `<div class="ccf-msg ccf-normal ccf-desc-raw ccf-${scope}${edge ? ` ccf-desc-edge-${edge}` : ''}">
  <div class="ccf-content">${badge}<div class="ccf-roll20-desc"${style}>${message.roll20DescHtml}</div></div>
</div>`;
}

/* 스위치는 원본의 **꾸밈**만 고른다. 그림은 콘텐츠라 어느 쪽에서도 빠지지 않는다.
 *
 *   켬   원본 판 그대로 — 배경·정렬·글자색·그림
 *   끔   서식을 벗긴 판 — 글자는 이 테마의 것, 그림은 제자리에 그대로
 *
 * 그림이 없는 줄은 꺼진 상태에서 예전처럼 `message.text` 를 쓴다. 파서가 그때는
 * 서식 없는 본문을 만들지 않으므로(`roll20PlainHtml` 이 빈 값) 이 줄로 내려온다.
 *
 * `/desc` 만의 이야기가 아니다. 일반 대사와 `/em` 에 붙은 그림도 같은 값으로 온다. */
function messageText(message, theme) {
  if (usesRawDesc(message, theme)) return message.roll20DescHtml;
  if (message.roll20PlainHtml) return message.roll20PlainHtml;
  return toHtmlText(message.text);
}

/* 이름 칸의 속. 이름이 없으면 빈 문자열 — 칸 자체를 안 그린다.
 *
 * 글리프와 콜론은 **이름에 붙는 장식**이다. 붙을 이름이 없으면 장식도 없다.
 * 켜져 있다는 이유로 이 줄에 글리프를 그리면 아무 이름도 없는 자리에 기호만
 * 하나 떠서, 화자가 있는 줄처럼 보인다. 이름과 두상이 모두 없는 줄은 글자만 남는다.
 *
 * Info 탭에서 표시 이름을 지어 준 화자는 여기 해당하지 않는다. 그때는 name 이
 * 그 이름이라 칸도 서고 장식도 붙는다. */
function nameLabel(name, scope, decor, identity) {
  const label = escapeText(name);
  if (label.trim()) return `${decor.glyphs[scope] ?? ''}${label}${decor.colon}`;

  /* 보일 글자는 없는데 화자는 있는 줄 — Roll20 의 '이름이 공백인 화자'다.
   *
   * 이름을 대사와 한 줄에 두는 레이아웃에서는 콜론만 남긴다(` : 대사`). 원본
   * 채팅창이 그렇게 그리고, 그 자리가 비면 앞뒤 줄과 글 시작점이 어긋난다.
   * 이름을 윗줄에 두는 레이아웃에서는 그릴 것이 없으므로 칸을 만들지 않는다 —
   * 빈 줄이 하나 더 생길 뿐이다. 글리프는 붙이지 않는다. 그건 이름에 붙는
   * 장식이고, 붙을 이름이 없으면 장식도 없다. */
  if (identity && decor.colon) return `${label}${decor.colon}`;
  return '';
}

/* `speakerKnown` 은 Roll20 만 싣는다. 거기서는 화자 칸이 아예 없는 줄(묘사·`/em`)과
 * 칸은 있는데 이름이 공백인 줄이 서로 다른 뜻인데, 화면에 보이는 글자로는 둘을 가를
 * 수 없다. 그 값을 쓰는 곳이 셋인데 필요한 것이 조금씩 다르다.
 *
 * `noSpeaker`   화자가 없다고 **말한** 줄. 캐릭터 설정을 찾지 않는다 — 마침 이름이
 *               공백인 화자가 같은 로그에 있으면 그 사람의 색과 두상이 샌다.
 * `blankNamed`  화자는 있는데 이름이 공백인 줄. 한 줄 레이아웃에서 콜론만 남긴다.
 * `showsAvatar` 두상을 그릴 자격. 다른 포맷은 화자 칸이 언제나 있으므로 예전처럼
 *               '그릴 이름이 있는가'로 판단한다. */
const noSpeaker = (message) => message.speakerKnown === false;
const blankNamed = (message) => message.speakerKnown === true;
const showsAvatar = (message, label) => message.speakerKnown ?? Boolean(label);

/* 주사위에도 일반 대사와 같은 화자·두상이 있다. Roll20 의 판정 표는 `span.by`
 * 바로 뒤에 붙고, CCFOLIA 주사위도 메시지 자체가 화자를 들고 있다. 예전 전용
 * 렌더러는 본문만 그려 이 정보를 버렸으므로, 이름·두상·이름색 선택 순서를 일반
 * 대사와 똑같이 적용한다. 기능 판정에는 상자 범위용 클래스를 하나 더 붙인다. */
function diceRow(message, scope, badge, info, avatars, decor, link) {
  const kind = message.diceKind === 'check' ? ' ccf-dice-check' : '';
  const { config, label, avatarBox, classes } = speakerParts(message, scope, info, avatars, decor, link);

  return `<div class="ccf-msg ccf-dice${kind} ccf-${scope}${classes}" style="${inlineColors(message, config)}">
  ${avatarBox}
  <div class="ccf-content">${badge}${label ? `<div class="ccf-name">${label}</div>` : ''}<div class="ccf-text">${toHtmlText(message.text)}</div></div>
</div>`;
}

function statRow(message, scope) {
  const change = message.statChange;
  const direction = change.new < change.old ? 'loss' : 'gain';

  return `<div class="ccf-msg ccf-stat ccf-stat-${direction} ccf-${scope}">
  <span class="ccf-stat-who">${escapeText(change.who)}</span><span class="ccf-stat-label">${escapeText(change.stat)}</span><span class="ccf-stat-from">${change.old}</span><span class="ccf-stat-arrow">&#8594;</span><span class="ccf-stat-to">${change.new}</span>
</div>`;
}

/* 본문 색은 원본 그대로. 이름 색은 지정이 있을 때만 변수로 얹는다.
 * --ccf-source 는 이름 안에 들어 있는 콜론도 대사색으로 되돌아갈 수 있게 원본
 * 본문색을 별도로 보관한다. 변수를 비워두면 CSS 의 테마 색이, 그것도 없으면
 * 원본 색이 남는다. */
function inlineColors(message, config) {
  const nameColor = config?.nameColor?.trim();
  const sourceColor = escapeAttribute(message.sourceColor);
  return `color:${sourceColor};--ccf-source:${sourceColor}${
    nameColor ? `;--ccf-name:${escapeAttribute(nameColor)}` : ''
  }`;
}

/* 폰트 @import 는 스타일시트 맨 위에 있어야 브라우저가 받아들인다. 그래서
 * 테마 CSS 를 먼저 쓰고, 문서 바깥 여백 규칙을 뒤에 붙인다.
 *
 * **좌우 여백은 0 이다.** 창이 760px 이하면 판이 좌우 끝에 딱 닿는다. 글자가 창
 * 끝에 붙는 일은 없다 — 대사창이 제 안쪽 가로 여백을 갖고 있고 머리말도 같은
 * 값을 탄다(theme/css.js). 바깥에 한 겹 더 띄우면 좁은 화면에서 그 둘이 겹쳐
 * 본문 폭만 깎인다. 넓은 화면에서는 760px 에서 멈추고 가운데 선다 — 한 줄이
 * 화면 끝까지 길어지면 읽기 어렵다. */
function standalone(css, log, title) {
  const heading = escapeText((title ?? 'CCFOLIA log').trim() || 'CCFOLIA log');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>
${css}
body { margin: 0; padding: 24px 0; background: ${cssBackgroundOf(css)}; }
.ccf-wrap { max-width: 760px; margin: 0 auto; }
</style>
</head>
<body>
<div class="ccf-wrap">
${log}
</div>
</body>
</html>`;
}

/** 단독 문서에서는 페이지 전체 배경도 로그 배경과 맞춘다. */
function cssBackgroundOf(css) {
  return css.match(/\.ccf-log \{[^}]*background:\s*([^;]+);/)?.[1]?.trim() ?? '#ffffff';
}
