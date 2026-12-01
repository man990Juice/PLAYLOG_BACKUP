/* 테마 스키마 한 곳.
 *
 * 탭 이름은 파일마다 다르므로 테마는 탭이 아니라 scope 에 값을 저장한다.
 * scope 는 main / others 둘뿐이고, 실제 탭을 어느 scope 에 넣을지는 탭 모델이 정한다.
 *
 * 색이 비어 있으면(`''`) '원본을 그대로 쓴다'는 뜻이다. CCFOLIA 로그는 메시지마다
 * 색을 따로 들고 있고 같은 화자도 여러 색을 쓸 수 있어, 기본값은 언제나 원본 보존이다.
 * 값을 채우면 그 scope 전체를 그 색으로 덮어쓴다.
 */

import { DEFAULT_FONT, isFontId } from './fonts.js';

export const AVATAR_SHAPES = ['circle', 'rounded', 'square'];
export const DIVIDERS = ['none', 'line', 'dashed', 'dotted', 'glow'];
export const TAB_BADGES = ['none', 'left', 'right', 'above'];

/** 주사위 줄을 테두리 상자에 넣는 범위. check 는 CoC 기능 판정 굴림만. */
export const DICE_BOXES = ['none', 'check', 'all'];

/** 두상 칸에 무엇을 그릴지. glyph 는 이미지 대신 글자를 놓는다. */
export const AVATAR_MODES = ['show', 'hide', 'glyph'];

/* 두상 칸의 배경. 이미지가 칸을 다 덮지 못할 때(투명 PNG, 비율이 다른 그림)
 * 드러나는 색이다.
 * panel     대사창 배경보다 조금 어둡게
 * character 캐릭터 고유색(이름 색)을 옅게
 * custom    직접 고른 색 + 투명도. 투명도 0 이면 대사창 배경이 그대로 보인다. */
export const AVATAR_BG_MODES = ['panel', 'character', 'custom'];

/* 두상 자리에 넣는 글자의 길이 상한.
 *
 * 이 글자는 이름 바로 왼쪽에 붙는다(theme/css.js). 길어질수록 정작 읽어야 할
 * 이름이 오른쪽으로 밀리므로 표식으로 쓸 만한 길이에서 자른다. */
export const AVATAR_GLYPH_MAX = 8;

export const DEFAULT_THEME = {
  format: 'ccfolia-theme',
  version: 1,
  name: '기본',

  layout: {
    /** Roll20 묘사 중 실제 꾸밈이 있는 줄만 원문의 글자 서식을 살린다. */
    preserveRoll20DescStyle: false,
    /** 본문 줄 간격 배수. 길게 읽는 레이아웃은 이걸 키워야 눈이 편하다. */
    lineHeight: 1.6,
    /** 말풍선이 쌓일 때 사이에 들어가는 구분선. */
    divider: 'line',
    /** 탭이 바뀐 첫 메시지에만 붙는 표시. main 에는 어떤 경우에도 붙지 않는다. */
    tabBadge: 'right',
    /** 이름을 대사 위가 아니라 같은 줄에 `이름:` 으로. Roll20 채팅 로그 방식. */
    nameInline: false,
    /** 같은 화자가 이어 말하면 첫 줄만 이름을 적고, 사이 구분선을 배경색으로 지운다. */
    skipRepeatName: false,
    /** 'none' | 'check'(기능 판정만) | 'all'. 상자는 Roll20 방식. */
    diceBox: 'none',
    scopes: {
      main:   scopeLayout(15, 2, 40, 14, 15),
      others: scopeLayout(13, 2, 36, 13, 14),
    },
  },

  /** family 는 폰트 이름이 아니라 fonts.js 의 id 다. @import 주소를 같이 끌고 가야 한다. */
  typography: {
    title: { family: DEFAULT_FONT, size: 30 },
    /* 굵게 · 기울임은 이름에만 있다. 굵게가 기본으로 켜져 있는 건 이 값이 생기기
     * 전에도 이름이 늘 굵게 나갔기 때문이다 — 예전 json 을 불러와도 모습이 같다. */
    name:  { family: DEFAULT_FONT, bold: true, italic: false },
    text:  { family: DEFAULT_FONT },
  },

  colors: {
    page:  { background: '#ffffff', text: '#2b2b2f' },
    title: '#1d1d20',
    /** 두상 테두리. 선 색은 그 캐릭터의 이름 색을 그대로 쓴다. */
    avatarStroke: { enabled: false, width: 2 },
    /* 주사위 테두리 상자의 색 셋. 비우면 메시지 색에서 뽑아 쓴다(theme/css.js).
     *
     * 기본이 '비움' 이어야 하는 이유는 로그마다 주사위 줄 색이 다르기 때문이다.
     * 고정색을 박으면 어두운 팔레트에서 상자만 허옇게 뜨거나 밝은 팔레트에서
     * 상자가 사라진다. 뽑아 쓰면 어느 테마에서나 배경과 적당히 떨어진다.
     * 그래도 직접 정하고 싶을 때가 있어서 셋 다 덮어쓸 수 있게 열어 둔다. */
    diceBox: { border: '', text: '', background: '' },
    /* 대사 색은 이름 색과 분리한다. 이름은 캐릭터 색(원본)을 따라가지만, 대사까지
     * 그 색으로 쓰면 색이 옅은 캐릭터의 대사가 안 읽힌다.
     * main 은 배경과 대비를 세게, 그 외 탭은 배경에 가깝게 눌러 주연/배경을 나눈다. */
    scopes: {
      main:   scopeColors('transparent', '#e9e9ec', '#22242a'),
      others: scopeColors('#f6f7f9', '#e4e5e8', '#6b7280'),
    },
  },
};

function scopeLayout(padY, padX, avatarSize, nameSize, textSize) {
  return {
    padding: [padY, padX],
    /** 메시지 사이 바깥 여백. */
    gap: 0,
    /* mode 는 이 scope 의 두상을 어떻게 다룰지다.
     * 'show' 칸에 이미지 / 'hide' 칸째로 없앰 / 'glyph' 칸을 없애고 이름 왼쪽에 글자.
     *
     * 평소에는 이미지가 없어도 칸을 남겨야 한다 — 빼면 이미지를 넣은 화자와 아닌
     * 화자의 본문 시작점이 어긋나 로그가 들쭉날쭉해진다. 'hide' 와 'glyph' 는
     * 그 scope 전원이 같은 대접을 받으므로 어긋날 짝이 없다.
     *
     * glyph 는 이름 안으로 들어가는 글자다. 색도 크기도 이름을 그대로 따라가고
     * 판이나 테두리는 없다.
     *
     * scope 마다 따로 두는 이유는 두상 크기·프레임과 같다. main 은 두상을 띄워
     * 두고 잡담은 글자 한 자로 눌러 두는 식으로 쓴다. */
    avatar: { shape: 'rounded', size: avatarSize, gap: 10, mode: 'show', glyph: '' },
    font: { name: nameSize, text: textSize },
  };
}

function scopeColors(background, divider, text) {
  return {
    background: { type: 'solid', color: background },
    divider,
    /** 비우면 원본 색(캐릭터 색)을 그대로 쓴다. */
    name: '',
    text,
    /* 기본이 character 인 건 이 값이 생기기 전 두상 배경이 늘 이름 색을 15%
     * 섞은 색이었기 때문이다. 예전 json 도 모습이 같다. */
    avatarBg: { mode: 'character', color: '#888888', opacity: 50 },
  };
}

/* 불러온 json 을 기본값 위에 얹는다. 빠진 항목은 기본값, 모르는 항목은 버린다.
 * 사용자가 손으로 고친 json 이나 예전 버전 파일이 들어와도 죽지 않아야 한다. */
export function normalizeTheme(raw) {
  const theme = structuredClone(DEFAULT_THEME);
  if (!raw || typeof raw !== 'object') return theme;

  if (typeof raw.name === 'string' && raw.name.trim()) theme.name = raw.name.trim();

  const layout = raw.layout ?? {};
  theme.layout.preserveRoll20DescStyle = Boolean(layout.preserveRoll20DescStyle);
  theme.layout.lineHeight = decimal(layout.lineHeight, 1.2, 2.4, theme.layout.lineHeight);
  theme.layout.divider = pick(layout.divider, DIVIDERS, theme.layout.divider);
  theme.layout.tabBadge = pick(layout.tabBadge, TAB_BADGES, theme.layout.tabBadge);
  theme.layout.nameInline = Boolean(layout.nameInline);
  theme.layout.skipRepeatName = Boolean(layout.skipRepeatName);
  theme.layout.diceBox = diceBoxMode(layout.diceBox, theme.layout.diceBox);

  /* 두상은 예전에 테마 전체에 하나였다. scope 별 값이 없으면 그 값을 양쪽에 깐다. */
  const legacyAvatar = { mode: legacyAvatarMode(layout), glyph: glyph(layout.avatarGlyph) };

  for (const scope of ['main', 'others']) {
    mergeScopeLayout(theme.layout.scopes[scope], layout.scopes?.[scope], legacyAvatar);
    mergeScopeColors(theme.colors.scopes[scope], raw.colors?.scopes?.[scope]);
  }

  for (const role of ['title', 'name', 'text']) {
    const from = raw.typography?.[role];
    if (!from) continue;
    if (isFontId(from.family)) theme.typography[role].family = from.family;
    if (role === 'title') {
      theme.typography.title.size = num(from.size, 10, 96, theme.typography.title.size);
    }
    if (role === 'name') {
      if (typeof from.bold === 'boolean') theme.typography.name.bold = from.bold;
      if (typeof from.italic === 'boolean') theme.typography.name.italic = from.italic;
    }
  }

  const colors = raw.colors ?? {};
  theme.colors.page.background = color(colors.page?.background, theme.colors.page.background);
  theme.colors.page.text = color(colors.page?.text, theme.colors.page.text);
  theme.colors.title = color(colors.title, theme.colors.title);
  theme.colors.avatarStroke.enabled = Boolean(colors.avatarStroke?.enabled);
  theme.colors.avatarStroke.width = num(colors.avatarStroke?.width, 0, 8, theme.colors.avatarStroke.width);

  for (const key of ['border', 'text', 'background']) {
    theme.colors.diceBox[key] = color(colors.diceBox?.[key], theme.colors.diceBox[key], true);
  }

  return theme;
}

function mergeScopeLayout(target, from, legacyAvatar) {
  /* 두상은 scope 값이 없으면 예전 방식(테마 전체 하나)에서 물려받는다.
   * from 자체가 없어도 이건 해야 한다 — 예전 json 은 scope 안에 두상 칸이 없다. */
  target.avatar.mode = pick(from?.avatar?.mode, AVATAR_MODES, legacyAvatar?.mode ?? target.avatar.mode);
  target.avatar.glyph = typeof from?.avatar?.glyph === 'string'
    ? glyph(from.avatar.glyph)
    : legacyAvatar?.glyph ?? target.avatar.glyph;

  if (!from) return;
  if (Array.isArray(from.padding)) {
    target.padding = [
      num(from.padding[0], 0, 80, target.padding[0]),
      num(from.padding[1], 0, 80, target.padding[1]),
    ];
  }
  target.gap = num(from.gap, 0, 60, target.gap);
  target.avatar.shape = pick(from.avatar?.shape, AVATAR_SHAPES, target.avatar.shape);
  target.avatar.size = num(from.avatar?.size, 0, 160, target.avatar.size);
  target.avatar.gap = num(from.avatar?.gap, 0, 60, target.avatar.gap);
  target.font.name = num(from.font?.name, 8, 48, target.font.name);
  target.font.text = num(from.font?.text, 8, 48, target.font.text);
}

function mergeScopeColors(target, from) {
  if (!from) return;
  target.divider = color(from.divider, target.divider);
  target.name = color(from.name, target.name, true);
  target.text = color(from.text, target.text, true);

  const avatarBg = from.avatarBg;
  if (avatarBg && typeof avatarBg === 'object') {
    target.avatarBg.mode = pick(avatarBg.mode, AVATAR_BG_MODES, target.avatarBg.mode);
    target.avatarBg.color = color(avatarBg.color, target.avatarBg.color);
    target.avatarBg.opacity = num(avatarBg.opacity, 0, 100, target.avatarBg.opacity);
  }

  const background = from.background;
  if (typeof background === 'string') {
    target.background = { type: 'solid', color: color(background, target.background.color) };
    return;
  }
  if (!background || typeof background !== 'object') return;

  /* 그라데이션을 사용하던 예전 테마도 첫 색을 단색 배경으로 바꿔 받는다. */
  target.background = {
    type: 'solid',
    color: color(
      background.color,
      color(background.from, color(background.to, target.background.color)),
    ),
  };
}

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/* diceBox 는 예전에 true/false 였다. 그때 저장한 테마 json 이 들어와도 살아야 한다. */
function diceBoxMode(value, fallback) {
  if (value === true) return 'all';
  if (value === false) return 'none';
  return pick(value, DICE_BOXES, fallback);
}

/* 두상 설정은 예전에 테마 전체에 하나뿐이었고, 그보다 더 전에는 `hideAvatar:
 * true/false` 였다. 두 세대 모두 받아 준다 — diceBox 와 같은 방식이다.
 * scope 안에 값이 있으면 그쪽이 이긴다(mergeScopeLayout). */
function legacyAvatarMode(layout) {
  if (AVATAR_MODES.includes(layout.avatarMode)) return layout.avatarMode;
  if (typeof layout.hideAvatar === 'boolean') return layout.hideAvatar ? 'hide' : 'show';
  return null;
}

/* 두상 자리 글자. 줄바꿈은 한 칸짜리 자리에 들어갈 수 없으므로 공백으로 바꾸고,
 * 앞뒤 공백은 버린다 — 가운데 정렬이라 보이지도 않으면서 글자 수만 잡아먹는다. */
function glyph(value) {
  if (typeof value !== 'string') return '';
  return [...value.replace(/\s+/g, ' ').trim()].slice(0, AVATAR_GLYPH_MAX).join('');
}

function num(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** 줄 간격처럼 소수여야 하는 값. 픽셀 값은 num() 을 쓴다. */
function decimal(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

/* CSS 색 문자열만 통과시킨다. 사용자가 손으로 고친 json 이 그대로 style 속성에
 * 들어가므로, 여기서 막지 않으면 임의의 CSS 를 주입할 수 있다. */
const COLOR_RE = /^(?:#[0-9a-f]{3,8}|transparent|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/]+\)|[a-z]{3,20})$/i;

function color(value, fallback, allowEmpty = false) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return allowEmpty ? '' : fallback;
  return COLOR_RE.test(trimmed) ? trimmed : fallback;
}
