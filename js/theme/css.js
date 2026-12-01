/* 테마 → CSS 문자열.
 *
 * 모든 규칙이 `.ccf-log` 아래에 갇혀 있다. 티스토리처럼 남의 문서에 붙여넣어도
 * 바깥 스킨을 건드리지 않아야 하기 때문이다.
 *
 * 출력 순서가 곧 우선순위다. scope 규칙과 `.ccf-dice` 는 특이도가 같으므로
 * 주사위 줄이 자기 여백을 갖도록 scope 를 먼저 내보낸다.
 *
 * 이름 색 우선순위는 캐릭터별 지정 > 테마 scope > 원본 색이다. 그래서 테마 색은
 * scope 클래스에 `--ccf-name` 으로 얹고, 캐릭터별 지정은 메시지 인라인 스타일로
 * 같은 변수를 덮어쓴다(인라인이 이긴다). 아무것도 없으면 currentColor,
 * 즉 메시지가 원본에서 가져온 색이 그대로 남는다.
 */

import { fontStack, fontImports } from './fonts.js';

const SHAPE_RADIUS = { circle: '50%', rounded: '6px', square: '0' };

/* 로그 상자의 둥근 모서리.
 *
 * `overflow: hidden` 을 같이 건다. 잡담 판은 상자 폭을 꽉 채우므로, 잘라내지
 * 않으면 맨 위·맨 아래 판의 네모난 귀퉁이가 둥근 모서리 밖으로 삐져나온다.
 *
 * 남의 블로그에서 이 값이 살아남는 이유는 style 속성으로도 나가기 때문이다.
 * 스킨은 `ccf-` 클래스를 모르니 덮어쓸 선택자가 없다. */
const LOG_RADIUS = 12;

/* 모든 레이아웃 프리셋과 사용자 테마가 공통으로 쓰는 모바일 기준 폭.
 * 티스토리 모바일 본문이 좌우에 두는 여백을 로그 배경만 뚫고 나간다.
 * 미디어 쿼리는 글에 붙여넣은 <style> 과 함께 지워지므로 쓸 수 없다. 대신
 * clamp() 가 좁은 화면에서만 부모 폭과 viewport 폭의 차이를 음수 margin 으로
 * 바꾼다. 일반적인 모바일 폭에서는 양옆 끝까지, 이 폭 이상에서는 0 이 된다. */
const MOBILE_FULL_BLEED = 768;

/** 값을 따로 갖는 두 갈래. 출력 순서가 곧 CSS 우선순위라 순서를 고정해 둔다. */
const SCOPES = ['main', 'others'];

export function generateCss(theme) {
  const { layout, typography, colors } = theme;

  return [
    // @import 는 스타일시트 맨 위에 있어야 한다.
    fontImports(theme).map((url) => `@import url("${url}");`).join('\n'),
    base(theme),
    header(theme),
    message(theme),
    inlineName(theme),
    scopeRules('main', layout.scopes.main, colors.scopes.main, theme),
    scopeRules('others', layout.scopes.others, colors.scopes.others, theme),
    dividerToMain(theme),
    repeatSpeaker(theme),
    avatar(theme),
    special(theme),
    tabBadge(theme),
    narrationBadge(theme),
    rawDesc(theme),
  ].filter(Boolean).join('\n');
}

/* 원본 서식을 살린 Roll20 묘사 칸.
 *
 * `<div class="message desc">` 한 덩이가 배경도 안쪽 여백도 제 style 로 들고
 * 온다. 테마가 칠하는 배경과 여백을 그대로 두면 판이 판 안에 들어가 여백이
 * 이중이 되고, 원본이 가운데로 맞춰 둔 글이 안쪽으로 밀린다. 그래서 이 줄에서만
 * 둘을 비켜 준다. 구분선은 묘사가 아닌 줄과 맞닿을 때만 남기고, 탭 표시는 테마 몫이라 그대로 남는다.
 *
 * 클래스 둘(`.ccf-msg.ccf-desc-raw`)로 적는다. scope 규칙(`.ccf-others`)과 특이도가
 * 같으면 출력 순서에 기대야 하는데, 이 규칙은 순서가 어떻든 이겨야 한다.
 *
 * 스위치가 꺼져 있으면 이 클래스를 붙인 줄 자체가 없으므로 규칙도 내보내지 않는다. */
function rawDesc(theme) {
  if (!theme.layout.preserveRoll20DescStyle) return '';

  /* 안쪽 여백만은 원본이 아니라 사용자 설정을 따른다.
   *
   * 원본 판은 제 padding 을 들고 오는데(`padding-left:15px` 등) 그대로 두면
   * '그 외 · 대사창 안쪽 여백' 을 아무리 만져도 이 칸만 꿈쩍하지 않는다. 그래서
   * 루트의 여백은 파서가 떼어 두고(parser/roll20.js) 여기서 scope 값을 얹는다.
   * 배경·정렬·글자 서식은 원본 그대로다.
   *
   * 세로 값은 다른 줄과 같은 보정을 거친다. 같은 숫자를 넣었을 때 묘사 칸만
   * 높이가 달라 보이면 설정값을 따른다고 할 수 없다. */
  const box = theme.layout.scopes.others;
  const padY = Math.round((box.padding[0] + halfLeading(theme.layout.lineHeight, box.font.text)) * 10) / 10;

  /* 배경을 칠한 블록만 그 여백을 되돌려 뺀다.
   *
   * 가로는 모든 배경 블록이, 세로는 **판의 맨 위·맨 아래에 닿은 블록만** 뺀다
   * (`-top` · `-bottom` 표시는 파서가 붙인다). 위아래 여백까지 덮어야 구분선과
   * 띠 사이에 판 배경색이 얇게 비치지 않는다. 가운데에 있는 블록은 앞뒤 글과
   * 떨어져 있어야 하므로 세로 여백을 그대로 둔다.
   * 원본에서는 채팅창 좌우 끝까지
   * 닿던 띠라, 여백 안쪽에서 끊기면 양옆에 빈 자리가 생겨 다른 물건이 된다.
   * 음수 폭은 여백 설정을 그대로 뒤집은 값이라 사용자가 여백을 키우면 띠도 같이
   * 따라 넓어진다. 조각 자신의 안쪽 여백은 건드리지 않는다 — 글자가 띠 끝에
   * 붙지 않게 잡아 주는 것이 그 값이다.
   *
   * 바로 아래 자식만 고른다(`>`). 되돌려 빼는 대상은 이 판의 여백 하나뿐이고,
   * 블록 안의 블록까지 걸리면 두 번 빠져 판 밖으로 나간다. */
  /* 구분선은 아예 뺀다. 원본 판이 제 배경을 들고 와서 판과 판 사이에 테마 선이
   * 끼면 원본에 없던 줄이 생긴다. 색만 투명으로 비우면 두께 1px 이 남아 그 자리로
   * 페이지 배경이 비쳐 판 사이에 틈이 보이므로 두께째 없앤다. 'glow' 는 선을
   * background-image 로 그리므로 위의 `background: transparent` 가 이미 지운다. */
  /* 단, 묘사 판 바로 아래가 묘사가 아닌 줄(캐릭터 대사·주사위)이면 그 선은
   * 살린다(render/html.js). 그 경계는 원본에서도 판이 끝나는
   * 자리라, 선이 없으면 묘사와 대사가 한 칸처럼 붙어 보인다. 선 색은 줄의 scope
   * 가 아니라 **맞닿은 상대 줄의 scope** 색이다(`ccf-desc-edge-main` /
   * `-others`). 묘사 위에 다른 줄이 오는 경계는 그 줄 자신의 선이라 원래 그
   * scope 색이므로, 위아래 어느 쪽이든 상대 줄 색이 된다. 'glow' 는 판의 맨 아래
   * 1px 에 그려지는데 원본 판이 제 배경으로 그 자리를 덮으므로 1px 을 비워 둔다. */
  const glow = theme.layout.divider === 'glow' ? '\n  padding-bottom: 1px;' : '';
  const edges = theme.layout.divider === 'none' ? '' : SCOPES.map((scope) => `
.ccf-msg.ccf-desc-raw.ccf-desc-edge-${scope} {${glow}
  ${divider(theme.layout.divider, theme.colors.scopes[scope].divider)}
}`).join('');

  return `.ccf-msg.ccf-desc-raw { padding: 0; background: transparent; border-bottom: 0; }${edges}
.ccf-roll20-desc { display: block; padding: ${padY}px ${box.padding[1]}px; }
.ccf-roll20-desc > .ccf-desc-bleed { margin-left: -${box.padding[1]}px; margin-right: -${box.padding[1]}px; }
.ccf-roll20-desc > .ccf-desc-bleed-top { margin-top: -${padY}px; }
.ccf-roll20-desc > .ccf-desc-bleed-bottom { margin-bottom: -${padY}px; }
${descBadge(theme, padY, box.padding[1])}`;
}

/* 묘사 줄의 탭 표시는 판이 아니라 **행**에 붙여 세운다.
 *
 * 평소 탭 표시는 `float` 이라 같은 칸에 있는 글을 피해 자리를 잡는다. 글이 흘러가는
 * 줄 사이에서는 그게 맞지만, 묘사 판 안에는 제 배경과 여백을 가진 블록과 그림이
 * 들어 있다. 그 옆에서 뜰 자리를 찾다 보면 판 서식이 바뀔 때마다 표시가 아래로
 * 밀리거나 글 뒤로 들어간다. 판 안에서 무슨 일이 일어나든 표시는 같은 자리에
 * 있어야 하므로 흐름에서 빼고 행에 고정한다. `.ccf-msg` 는 이미 position: relative
 * 다(`message`).
 *
 * 들여쓰는 값은 판의 안쪽 여백 그대로다. 이 줄만 행 패딩이 0 이고 그만큼을 판이
 * 들고 있으므로, 같은 값을 쓰면 스위치를 껐을 때 표시가 서던 자리와 같아진다.
 * 높이로 보정하지 않는다 — 판이 높아지든 낮아지든 기준점은 행의 위 모서리다.
 *
 * `above`(대사 위)만 예외다. 그건 float 가 아니라 제 줄을 쓰는 블록이라 판 서식에
 * 흔들릴 일이 없다. 대신 행 패딩이 0 인 만큼 왼쪽으로 붙으므로 그만큼만 들여 준다. */
function descBadge(theme, padY, padX) {
  const anchor = `  position: absolute;
  top: ${padY}px;
  float: none;
  margin: 0;`;

  /* Roll20 묘사 표식은 탭 표시 설정과 무관하게 언제나 오른쪽 위다(render/html.js). */
  const rules = [`.ccf-msg.ccf-desc-raw > .ccf-content > .ccf-narration-tab {
${anchor}
  right: ${padX}px;
}`];

  const position = theme.layout.tabBadge;
  if (position === 'none') return rules.join('\n');

  rules.push(position === 'above'
    ? `.ccf-msg.ccf-desc-raw > .ccf-content > .ccf-tab { margin: 0 0 4px ${padX}px; }`
    : `.ccf-msg.ccf-desc-raw > .ccf-content > .ccf-tab {
${anchor}
  ${position === 'left' ? 'left' : 'right'}: ${padX}px;
}`);

  return rules.join('\n');
}

function base(theme) {
  const { colors, typography, layout } = theme;

  /* base() 는 프리셋보다 위에 있는 공통 경로다. 레이아웃별 scope 값과 무관하게
   * 코코포리아·Roll20·이북·사용자 테마 모두 같은 full-bleed 규칙을 받는다. */
  /* 위아래 여백은 가로와 같은 값을 쓴다(가로는 대사창과 머리말이 각자 갖고 있다).
   * 판이 상자 맨 위·맨 아래에 딱 붙으면 둥근 모서리가 내용을 베어 문다. */
  const inset = layout.scopes.main.padding[1];
  const bleed = `clamp(calc(50% - 50vw), calc(100vw - ${MOBILE_FULL_BLEED}px), 0px)`;

  return `.ccf-log {
  --ccf-mobile-bleed: ${bleed};
  background: ${colors.page.background};
  color: ${colors.page.text};
  font-family: ${fontStack(typography.text.family)};
  line-height: ${layout.lineHeight};
  text-align: left;
  word-break: break-word;
  width: calc(100% - var(--ccf-mobile-bleed) - var(--ccf-mobile-bleed));
  margin-left: var(--ccf-mobile-bleed);
  margin-right: var(--ccf-mobile-bleed);
  padding: ${inset}px 0;
  border-radius: ${LOG_RADIUS}px;
  overflow: hidden;
}
.ccf-log * { box-sizing: border-box; }`;
}

/* 머리말(세션 카드·제목)은 대사창과 같은 가로 여백을 탄다.
 *
 * 대사창에 안쪽 여백이 생기면서 글자 왼쪽 끝이 그만큼 안으로 들어왔다. 머리말만
 * 0 에 두면 제목이 본문보다 왼쪽으로 튀어나온다. 두 scope 의 가로 여백은 언제나
 * 같으므로(presets.js) main 쪽 값을 그대로 쓴다. */
function header({ typography, colors, layout }) {
  return `.ccf-head { margin: 0 0 18px; padding: 0 ${layout.scopes.main.padding[1]}px; }
.ccf-card {
  display: block;
  width: 100%;
  margin: 0 0 12px;
  border-radius: 8px;
  object-fit: cover;
}
.ccf-title {
  display: block;
  margin: 0;
  padding: 0;
  color: ${colors.title};
  font-family: ${fontStack(typography.title.family)};
  font-size: ${typography.title.size}px;
  font-weight: 700;
  line-height: 1.3;
}`;
}

function message(theme) {
  return `.ccf-msg {
  position: relative;
  display: flex;
  align-items: flex-start;
}
.ccf-content { flex: 1; min-width: 0; }
.ccf-name {
  color: var(--ccf-name, currentColor);
  font-family: ${fontStack(theme.typography.name.family)};
  font-weight: ${theme.typography.name.bold ? 600 : 400};
  font-style: ${theme.typography.name.italic ? 'italic' : 'normal'};
}
.ccf-text { white-space: normal; }`;
}

/* 줄 간격이 만드는 여유(leading)는 줄마다 위아래로 반씩 붙는다. 그래서 이름과 대사
 * 사이에는 '반 + 반 = 한 몫'이 들어가지만, 첫 줄 위와 마지막 줄 아래에는 반 몫만
 * 들어간다. 줄 간격을 키울수록 글 덩어리 안쪽만 벌어지고 구분선은 대사에 붙어 있게
 * 된다. 바깥에 반 몫을 한 번 더 얹어 위아래 여유를 안쪽과 같게 맞춘다. 그러면 줄
 * 간격을 늘릴 때 글이 가운데에 남고 위아래로 같이 벌어진다.
 *
 * 프리셋의 '대사창 안쪽 여백' 은 이 보정 위에 더 얹히는 값이다. 그래서 프리셋
 * 여백 값들은 이 보정만큼 미리 빼 두었다 — 기본 줄 간격에서 예전과 같은 높이가
 * 나와야 코코포리아 실측 행 높이가 유지된다. */
function halfLeading(lineHeight, fontSize) {
  return Math.round((lineHeight - 1) * fontSize / 2 * 10) / 10;
}

function scopeRules(scope, box, tone, theme) {
  const padY = Math.round((box.padding[0] + halfLeading(theme.layout.lineHeight, box.font.text)) * 10) / 10;

  /* 구분선은 행의 맨 아래 테두리다. '대사창 사이 간격' 은 그 테두리 뒤에 붙으므로,
   * 간격을 주면 구분선이 위쪽 대사에는 붙고 아래쪽 대사와는 멀어진다. 여백을 아무리
   * 키워도 선이 대사 바로 밑에 붙어 보이는 이유다. 간격을 절반으로 쪼개 선 위와
   * 아래로 나눠 주면 선이 두 대사 사이 가운데에 온다.
   *
   * **선 아래 몫은 margin 이 아니라 다음 행의 padding 이다.** margin 은 페이지
   * 배경이고 padding 은 대사창 배경이다. 선 아래를 margin 으로 두면 구분선과 다음
   * 행의 탭 배경 사이에 페이지 색 띠가 한 줄 껴서, 배경이 선에 못 닿고 벌어져
   * 보인다. 그래서 선을 그릴 때는 margin 을 0 으로 두고 그만큼을 이 행의
   * padding-top 에 얹는다 — 배경이 바로 윗 행의 구분선까지 올라붙는다.
   *
   * 행 사이 총 간격은 그대로다(위 몫 + 아래 몫 = 간격). 맨 첫 행만 위에 선이
   * 없는데도 아래 몫을 얹게 되는데, 거기는 벌어져 보일 선 자체가 없고 `.ccf-log`
   * 의 위 여백 안이라 티가 나지 않는다.
   *
   * 선을 안 그리면 쪼개지 않고 예전처럼 margin 으로 둔다. 그때는 행마다 배경이
   * 따로 떨어진 판으로 보여야 하는데, padding 으로 옮기면 판끼리 맞붙어 한 덩어리가
   * 된다. */
  const round = (value) => Math.round(value * 10) / 10;
  const drawsDivider = theme.layout.divider !== 'none';
  const half = drawsDivider ? round(box.gap / 2) : 0;
  const below = round(box.gap - half);

  const rules = [`.ccf-${scope} {
  margin: 0 0 ${drawsDivider ? 0 : below}px;
  padding: ${drawsDivider ? round(padY + below) : padY}px ${box.padding[1]}px ${round(padY + half)}px;
  background: ${background(tone.background)};
  ${divider(theme.layout.divider, tone.divider)}
}`];

  rules.push(`.ccf-${scope} .ccf-name { font-size: ${box.font.name}px; }`);
  rules.push(`.ccf-${scope} .ccf-text { font-size: ${box.font.text}px; }`);

  /* 콜론은 마크업상 이름 안에 있지만 색은 대사와 한 덩어리다. scope 대사색이
   * 있으면 그대로 쓰고, 비어 있으면 행에 보관한 원본 본문색으로 돌아간다. */
  rules.push(`.ccf-${scope} .ccf-colon { color: ${tone.text || 'var(--ccf-source, currentColor)'}; }`);

  // 비어 있으면 내보내지 않는다 — 그래야 원본 색이 그대로 남는다.
  if (tone.name) rules.push(`.ccf-${scope} { --ccf-name: ${tone.name}; }`);
  if (tone.text) rules.push(`.ccf-${scope} .ccf-text { color: ${tone.text}; }`);

  return rules.join('\n');
}


/* 두상은 scope 마다 따로 정한다. main 은 두상을 띄우고 잡담은 글자 한 자로
 * 눌러 두는 식으로 쓸 수 있어야 하기 때문이다. 두상 크기·프레임과 같은 축이다.
 *
 * 칸을 실제로 쓰는 것은 'show' 뿐이다. 'hide' 는 물론이고 'glyph' 도 글자를 이름
 * 앞에 붙이므로 칸이 필요 없다 — 그래서 둘 다 칸째로 뺀다. 둘 중 무엇이든 그
 * scope 전원이 같은 대접을 받으니 본문 시작점이 어긋날 짝이 없다. */
function avatar(theme) {
  const { scopes } = theme.layout;
  const stroke = theme.colors.avatarStroke;
  const usesBox = (scope) => scopes[scope].avatar.mode === 'show';

  const rules = [];

  /* 이미지는 <img> 가 아니라 배경으로 넣는다. 같은 두상이 수천 칸에 반복되므로
   * 주소는 `.ccf-av-N` 규칙에 한 번만 쓰고(render/html.js) 칸에는 클래스만
   * 붙인다. 실제 이미지가 없는 메시지는 이 요소 자체를 만들지 않아 빈 폭도 없다.
   * 배경색은 background-color 로 지정해 별도 이미지 규칙을 초기화하지 않는다. */
  rules.push(SCOPES.some(usesBox)
    ? `.ccf-avatar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background-color: color-mix(in srgb, var(--ccf-name, currentColor) 15%, transparent);
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
${stroke.enabled ? `  box-shadow: inset 0 0 0 ${stroke.width}px var(--ccf-name, currentColor);\n` : ''}}`
    // 아무 scope 도 칸을 안 쓰면 공통 규칙은 한 줄이면 된다.
    : '.ccf-avatar { display: none; }');

  for (const scope of SCOPES) {
    const { shape, size, gap, mode } = scopes[scope].avatar;

    if (mode === 'show') {
      const fill = avatarFill(theme.colors.scopes[scope].avatarBg);
      rules.push(`.ccf-${scope} .ccf-avatar {
  width: ${size}px;
  height: ${size}px;
  margin-right: ${gap}px;
  border-radius: ${SHAPE_RADIUS[shape]};
${fill ? `  background-color: ${fill};\n` : ''}}`);
      continue;
    }

    // 공통 규칙이 이미 전부 감췄으면 다시 감출 필요가 없다.
    if (SCOPES.some(usesBox)) rules.push(`.ccf-${scope} .ccf-avatar { display: none; }`);

    /* 이미지 대신 글자를 놓는 모드. 글자는 두상 칸이 아니라 **이름 왼쪽**에 붙는다
     * (`▶ 더미 캐릭터 A`). 40px 짜리 빈 칸 하나를 글자 한 자 때문에 남겨 두면
     * 본문이 통째로 밀려 글만 읽는 맛이 사라진다.
     *
     * 이름 안에 들어가므로 판도 테두리도 없다 — 배경은 그냥 투명이다. 색과 크기도
     * 이름을 그대로 탄다. 그래서 이름 색 우선순위(캐릭터별 지정 > 테마 scope >
     * 원본 색)가 이 글자에도 똑같이 걸린다.
     *
     * 글자 자체는 마크업이 들고 있다(render/html.js). CSS 의 생성 콘텐츠로
     * 두면 메시지마다 같은 문자열을 반복하지 않아 출력이 짧아지지만, 티스토리가
     * `<style>` 을 지우는 순간 글자가 통째로 사라진다. 가상 요소는 얹을 태그가
     * 없어 style 속성으로 풀 수 없기 때문이다. 짧은 출력보다 지워지지 않는
     * 출력이 낫다. */
  }

  return rules.join('\n');
}

/* 두상 칸 배경색. 'character' 는 공통 규칙이 이미 칠하므로 덮어쓰지 않는다.
 *
 * 'panel' 은 검정을 살짝 얹는다. 대사창 배경이 투명이면 페이지 배경이 비치므로,
 * 정해진 색이 아니라 '뒤에 있는 것보다 조금 어둡게' 여야 어느 쪽이든 맞는다.
 * 'custom' 은 투명도만큼만 색을 섞어 나머지는 대사창 배경이 비치게 한다. */
function avatarFill(bg) {
  if (bg.mode === 'panel') return 'rgba(0, 0, 0, 0.08)';
  if (bg.mode === 'custom') return `color-mix(in srgb, ${bg.color} ${bg.opacity}%, transparent)`;
  return '';
}

/* Roll20 채팅 로그처럼 이름을 대사와 같은 줄에 두고 뒤에 콜론을 붙인다.
 *
 * 콜론 자체는 마크업의 `.ccf-colon` 이 들고 있다(render/html.js). 여백만 여기서
 * 준다. 이름과 콜론 사이 한 칸은 nbsp 이며, 그 이유도 마크업 쪽에 적어 두었다. */
function inlineName(theme) {
  if (!theme.layout.nameInline) return '';
  return `.ccf-name { display: inline; }
.ccf-colon { margin-right: 4px; }
.ccf-text { display: inline; }`;
}

/* '동일한 화자 생략'. 어느 줄이 이어지는지는 마크업이 정한다(render/html.js).
 *
 * 이어지는 줄은 따로 떨어진 칸이 아니라 **한 칸 안의 다음 단락**처럼 보여야 한다.
 * 그래서 사이의 구분선을 지우고, 윗줄의 아래 여백과 아랫줄의 위 여백(그리고 선을
 * 안 그릴 때 쓰는 행 사이 margin)을 전부 걷는다. 그러면 사이에는 글자 줄 자체의
 * 여유(leading)만 남아 `<br>` 로 줄을 바꾼 것과 같은 간격이 된다. 반 줄, 1/4 줄을
 * 더 띄워 봤지만 이어진 말이 따로 떨어진 칸처럼 보였다. 혼자 서는 칸의 여백은
 * 손대지 않으므로 줄 간격·안쪽 여백 설정이 그대로 먹는다.
 *
 * '가운데만 진하게' 선은 테두리가 아니라 배경 그림이라 그것도 같이 끈다.
 * 클래스 둘 이상으로 적어 scope 규칙(`.ccf-main`)보다 출력 순서와 상관없이 이긴다.
 *
 * 이어 말하는 줄의 두상 칸은 폭만 남기고 높이를 0 으로 접는다. 두상이 대사 한
 * 줄보다 커서, 감추기만 하면 그 키만큼 줄 사이가 도로 벌어진다. 폭은 남겨야
 * 대사 시작점이 윗줄과 맞는다. */
/* main 과 그 외가 맞닿는 경계는 main 의 구분선 색으로 그린다.
 *
 * 구분선은 윗줄의 아래 테두리라 평소엔 윗줄 scope 색을 따른다. 그러면 그 외 줄
 * 아래에 main 줄이 올 때만 경계가 그 외 색이 되어, 같은 경계인데 위아래 순서에
 * 따라 색이 바뀐다. 그래서 바로 아래가 main 인 그 외 줄(`ccf-to-main`,
 * render/html.js)은 선 색만 main 것으로 바꾼다. 굵기·모양은 그대로다.
 *
 * 이어 말하는 줄(`ccf-joined`)에는 이 클래스를 붙이지 않는다 — 그 선은 지워져야
 * 한다. 클래스 둘로 적어 scope 규칙보다 출력 순서와 상관없이 이긴다. */
function dividerToMain(theme) {
  const style = theme.layout.divider;
  if (style === 'none') return '';
  const color = theme.colors.scopes.main.divider;

  return style === 'glow'
    ? `.ccf-msg.ccf-to-main { background-image: linear-gradient(90deg, transparent, ${color}, transparent); }`
    : `.ccf-msg.ccf-to-main { border-bottom-color: ${color}; }`;
}

function repeatSpeaker(theme) {
  if (!theme.layout.skipRepeatName) return '';

  return `.ccf-msg.ccf-joined { border-bottom: 0; background-image: none; margin-bottom: 0; padding-bottom: 0; }
.ccf-msg.ccf-cont { padding-top: 0; }
.ccf-msg.ccf-cont > .ccf-avatar { visibility: hidden; height: 0; }`;
}

/* 주사위 상자를 어떤 줄에 씌울지. 'check' 는 CoC 기능 판정 굴림에만 씌우고
 * 나머지 단순 굴림(`1d100 ＞ 15`)은 흐린 글씨로 남긴다. */
const DICE_BOX_TARGET = {
  all: '.ccf-dice',
  check: '.ccf-dice-check',
};

function special(theme) {
  const target = DICE_BOX_TARGET[theme.layout.diceBox];

  /* 주사위·스탯 줄은 자기 scope 의 값을 따른다. 예전에는 둘 다 main 값을 써서
   * 그 외 탭의 주사위 줄만 그 탭 대사보다 크게 나왔다.
   *
   * 크기는 대사와 똑같이 맞춘다. 주사위 줄은 들여쓰기와 흐린 글씨(또는 테두리
   * 상자)로 이미 충분히 구분되므로 글자까지 줄일 이유가 없다. 주사위도 이제
   * 일반 대사와 같은 화자·두상 칸을 그리므로 별도 margin 들여쓰기는 하지 않는다. */
  const perScope = SCOPES.map((scope) => {
    const box = theme.layout.scopes[scope];
    return `.ccf-${scope}.ccf-dice .ccf-text {
  font-size: ${box.font.text}px;
}
.ccf-${scope}.ccf-stat { font-size: ${box.font.text}px; }`;
  });

  /* 상자 색을 비워 두면 고정값이 아니라 그 줄의 글자색에서 뽑는다. 밝은 테마와
   * 어두운 테마 둘 다에서 배경과 적당히 떨어진 상자가 나온다. 테마가 값을 채우면
   * 그쪽이 이긴다.
   *
   * 대사 색 규칙은 scope 규칙(`.ccf-others .ccf-text`)과 특이도가 같으므로, 여기가
   * 뒤에 나와야 상자 안 글자색이 scope 색을 이긴다. special() 이 scopeRules() 보다
   * 뒤에 있는 것에 기대고 있다 — generateCss 의 순서를 바꾸면 같이 봐야 한다. */
  const tone = theme.colors.diceBox;
  const boxed = target
    ? `${target} .ccf-text {
  display: inline-block;
  padding: 4px 8px;
  border: 1px solid ${tone.border || 'color-mix(in srgb, currentColor 22%, transparent)'};
  border-radius: 3px;
  background: ${tone.background || 'color-mix(in srgb, currentColor 6%, transparent)'};
${tone.text ? `  color: ${tone.text};\n` : ''}}`
    : '';

  // 상자를 못 받은 주사위 줄만 흐리게. 상자가 있는 줄까지 흐리면 테두리가 묻는다.
  const faded = target
    ? `.ccf-dice:not(${target}) .ccf-text { opacity: .78; }`
    : '.ccf-dice .ccf-text { opacity: .78; }';

  return `${perScope.join('\n')}
${[boxed, faded].filter(Boolean).join('\n')}
.ccf-stat {
  justify-content: center;
  gap: 6px;
  opacity: .85;
}
.ccf-stat-arrow { opacity: .6; }
.ccf-stat-loss .ccf-stat-to { color: inherit; }
.ccf-stat-gain .ccf-stat-to { color: #5f9a6a; font-weight: 700; }`;
}

function tabBadge(theme) {
  const position = theme.layout.tabBadge;
  if (position === 'none') return '';

  const chip = badgeChip(theme, '.ccf-tab');

  if (position === 'above') {
    return `${chip}\n.ccf-tab { display: block; width: fit-content; margin: 0 0 4px; }`;
  }
  if (position === 'left') {
    return `${chip}\n.ccf-tab { float: left; margin: 1px 7px 0 0; }`;
  }

  /* 기본값. absolute 로 띄우면 흐름에서 빠져 첫 줄이 긴 메시지의 글자가 배지
   * 밑으로 지나간다. float 로 두면 글이 배지를 피해 감싸므로 겹치지 않는다. */
  return `${chip}\n.ccf-tab { float: right; margin: 1px 0 0 7px; }`;
}

function badgeChip(theme, selector) {
  const tone = theme.colors.scopes.others;
  const othersText = theme.layout.scopes.others.font.text;
  return `${selector} {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 999px;
  background: ${tone.divider};
  color: ${tone.text || 'inherit'};
  font-family: ${fontStack(theme.typography.text.family)};
  font-size: ${othersText}px;
  font-weight: 400;
  line-height: ${theme.layout.lineHeight};
}`;
}

/* Roll20 묘사 표식은 일반 탭 표시를 꺼도 사라지지 않는다. 사용자가 요구한 위치가
 * 오른쪽 위이므로 다른 탭의 위치 설정과도 분리하고, 겹침을 피하려 float 로 둔다. */
function narrationBadge(theme) {
  return `${badgeChip(theme, '.ccf-narration-tab')}
.ccf-narration-tab { float: right; margin: 1px 0 0 7px; }`;
}

function background(value) {
  return typeof value === 'string' ? value : value.color;
}

/** 테마의 구분선 이름을 CSS border-style 로 옮긴다. 'line' 은 CSS 값이 아니다. */
const BORDER_STYLE = { line: 'solid', dashed: 'dashed', dotted: 'dotted' };

function divider(style, color) {
  if (style === 'none') return 'border-bottom: 0;';
  if (style === 'glow') {
    return `border-bottom: 0;
  background-image: linear-gradient(90deg, transparent, ${color}, transparent);
  background-size: 100% 1px;
  background-repeat: no-repeat;
  background-position: bottom;`;
  }
  return `border-bottom: 1px ${BORDER_STYLE[style]} ${color};`;
}
