/* 전역 상태 한 곳. 패널들은 여기만 읽고 쓰며 서로를 직접 건드리지 않는다.
 *
 * 캐릭터/탭 키는 사용자 문자열 그대로다(공백뿐인 이름 포함). 임의 문자열을
 * 안전하게 키로 쓰고 순서도 보존해야 하므로 객체가 아니라 Map 을 쓴다.
 */

import { normalizeTheme } from './theme/schema.js';
import { composeTheme } from './theme/presets.js';

const listeners = new Set();

export const state = {
  panel: 'source',

  /** 파싱 결과 + 파일 정보. 원본은 여기서만 들고 있고 누구도 수정하지 않는다. */
  source: null,

  info: {
    title: '',
    cardImage: '',
    /** key → { displayName, imageUrl, nameColor, manual } */
    characters: new Map(),
    /** rawId → { include, displayName } */
    tabs: new Map(),
  },

  /* 프리셋 조합이 기본이다. json 을 불러오거나 Theme edit 에서 값을 만지면
   * custom 이 생기고 그때부터 그게 우선한다. UI 탭의 프리셋은 custom 을 버리고,
   * Theme edit 의 레이아웃·컬러 프리셋은 각자 맡은 부분만 custom 에 덮어쓴다.
   *
   * editLayoutId / editPaletteId 는 Theme edit 탭에서 '시작점'으로 고른 것이다.
   * UI 탭의 layoutId / paletteId 와 일부러 분리해 둔다. Theme edit 에서 다른
   * 프리셋을 깔고 고치는 동안에도 UI 탭이 고른 것은 그대로 남아 있어야 한다. */
  theme: {
    layoutId: 'ccfolia',
    paletteId: 'default',
    editLayoutId: null,
    editPaletteId: null,
    custom: null,
    customSource: null,
  },

  output: { mode: 'fragment' },
};

/** 지금 그려야 할 테마 한 벌. 프리셋은 고를 때마다 새로 합친다. */
export function activeTheme() {
  return state.theme.custom ?? normalizeTheme(composeTheme(state.theme.layoutId, state.theme.paletteId));
}

/** Theme edit 이 값을 하나라도 만지면 그 순간부터 직접 만든 테마가 된다. */
export function setCustomTheme(theme, source = 'edit') {
  state.theme.custom = theme;
  state.theme.customSource = source;
  // 불러온 json 은 어느 프리셋에서 나왔는지 알 수 없다. 시작점 표시를 지운다.
  if (source === 'file') {
    state.theme.editLayoutId = null;
    state.theme.editPaletteId = null;
  }
}

/* Theme edit 에서 고른 레이아웃. 색과 컬러 프리셋 선택은 그대로 유지한다.
 * 파일에서 불러온 색은 어느 내장 팔레트인지 알 수 없으므로 빈 문자열을 써서
 * 컬러 카드가 임의로 선택된 것처럼 보이지 않게 한다. */
export function setEditLayout(layoutId) {
  if (state.theme.customSource === 'file' && state.theme.editPaletteId === null) {
    state.theme.editPaletteId = '';
  }
  state.theme.editLayoutId = layoutId;
}

/** Theme edit 에서 시작점으로 고른 팔레트. 레이아웃은 건드리지 않고 색만 간다. */
export function setEditPalette(paletteId) {
  state.theme.editPaletteId = paletteId;
}

export function clearCustomTheme() {
  state.theme.custom = null;
  state.theme.customSource = null;
  state.theme.editLayoutId = null;
  state.theme.editPaletteId = null;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify() {
  for (const fn of listeners) fn(state);
}

/* 파싱 결과를 Info 탭 항목에 동기화한다.
 *
 * **목록은 지금 불러온 로그의 것만 보인다.** 다른 파일을 불러오면 앞 파일에만
 * 있던 캐릭터와 탭은 목록에서 사라진다. 남겨 두면 Info 탭이 '이 로그에 없음'
 * 줄로 뒤덮여, 실제로 이 로그에 나오는 사람이 어느 줄인지 찾기 어려워진다.
 *
 * 두 로그에 다 나오는 캐릭터의 설정(두상·이름·색)은 그대로 남는다 — 키가 같으면
 * 손대지 않으므로, EP1 에서 맞춰 둔 색을 EP2 에 그대로 얹는 쓰임은 살아 있다.
 * 사라지는 것은 새 로그에 **한 번도 나오지 않는** 사람뿐이다.
 *
 * 사용자가 직접 추가한 인물(`manual`)은 지우지 않는다. 그건 로그가 준 것이 아니라
 * 사용자가 친 것이라, 파일을 바꿨다는 이유로 날리면 입력을 잃는다. 이름을 고칠 수
 * 있는 것도 이쪽뿐이다(panels/info.js 의 `renameManual`) — 파싱된 인물의 키는
 * 메시지가 참조하므로 바뀌지 않는다. 그래서 키로 비교하는 이 판단이 어긋날 일이 없다.
 *
 * 탭에는 `manual` 이 없다. 탭은 사용자가 만들 수 없고 로그가 주는 것뿐이다. */
export function syncFromParse(parsed) {
  const keys = new Set(parsed.characters.map((character) => character.key));
  for (const [key, config] of state.info.characters) {
    if (!keys.has(key) && !config.manual) state.info.characters.delete(key);
  }

  for (const character of parsed.characters) {
    if (state.info.characters.has(character.key)) continue;
    state.info.characters.set(character.key, {
      displayName: character.key,
      imageUrl: '',
      nameColor: '',
      manual: false,
    });
  }

  const rawIds = new Set(parsed.tabs.map((tab) => tab.rawId));
  for (const rawId of [...state.info.tabs.keys()]) {
    if (!rawIds.has(rawId)) state.info.tabs.delete(rawId);
  }

  for (const tab of parsed.tabs) {
    if (state.info.tabs.has(tab.rawId)) continue;
    state.info.tabs.set(tab.rawId, {
      include: tab.include,
      displayName: tab.displayName,
    });
  }
}

export function setSource(source) {
  state.source = source;
  if (source) syncFromParse(source);
  notify();
}

export function clearSource() {
  state.source = null;
  notify();
}
