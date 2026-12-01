/* Tab 4 · Theme edit — 테마를 직접 만들고 json 으로 저장한다.
 *
 * 값을 하나라도 만지면 그 순간부터 '직접 만든 테마'가 되어 프리셋 선택을 대신한다.
 *
 * 출발점은 세 가지다. 아무것도 안 골랐으면 UI 탭에서 물려받은 테마에서 이어 고치고,
 * '시작할 레이아웃' 은 현재 색을 둔 채 레이아웃·글꼴만 갈아끼우며, '시작할 컬러' 는
 * 레이아웃을 그대로 둔 채 색만 갈아끼운다. 두 프리셋은 서로의 수정값을 건드리지
 * 않는다.
 *
 * 그 선택은 UI 탭의 프리셋과 별개로 들고 있어서, 여기서 다른 프리셋을 깔아 보는
 * 동안에도 UI 탭이 고른 것은 그대로 남는다.
 *
 * main / 그 외 를 따로 지정해야 하는 항목은 2열 표로 묶는다. 같은 항목을 위아래로
 * 늘어놓으면 두 값을 비교하기가 어렵다.
 */

import { state, subscribe, activeTheme, setCustomTheme, setEditLayout, setEditPalette } from '../state.js';
import { AVATAR_SHAPES, AVATAR_GLYPH_MAX, AVATAR_BG_MODES, DIVIDERS, TAB_BADGES, DICE_BOXES } from '../theme/schema.js';
import { FONTS } from '../theme/fonts.js';
import { render, STANDALONE } from '../render/html.js';
import { buildPreview } from '../render/preview.js';
import { showPreview } from './preview-frame.js';
import { layoutCards, paletteCards, importCard, bindImportCardDrop } from './preset-cards.js';
import { composeTheme } from '../theme/presets.js';
import { normalizeTheme } from '../theme/schema.js';
import { download, safeFileName } from '../export.js';
import { qs, toast } from '../util.js';

const SHAPE_NAMES = { circle: '동그라미', rounded: '모서리 둥근 사각형', square: '정사각형' };
const DIVIDER_NAMES = { none: '없음', line: '실선', dashed: '파선', dotted: '점선', glow: '가운데만 진하게' };
const BADGE_NAMES = { none: '표시 안 함', left: '이름 왼쪽', right: '오른쪽 위', above: '대사 위' };
const DICE_BOX_NAMES = { none: '안 씌움', check: '기능 판정만', all: '주사위 전부' };
const AVATAR_BG_NAMES = { panel: '대사창 배경색', character: '캐릭터 고유색', custom: '직접 선택' };

/* 스키마의 AVATAR_MODES 와 같은 순서다. 화면에 늘어놓을 순서이기도 해서 배열로
 * 들고 있다 — 객체로 두면 순서가 코드에 드러나지 않는다. */
const AVATAR_MODE_NAMES = [
  ['show', '보이기'],
  ['hide', '숨기기'],
  ['glyph', '특수문자'],
];
const SCOPES = [['main', 'Main'], ['others', '그 외']];

/** 편집 중인 테마. 아직 한 번도 안 만졌으면 activeTheme() 의 복사본. */
let draft = null;

export function initThemePanel() {
  /* 프리셋을 고르면 레이아웃·글꼴만 draft 에 옮긴다. 현재 colors 는 통째로
   * 보존하므로 직접 맞춘 색은 컬러 프리셋을 누르기 전까지 바뀌지 않는다.
   *
   * 줄 끝의 'json 불러오기' 칸은 완성된 테마 전체를 불러오는 별도 동작이라
   * 파일 고르기만 따로 태운다. */
  const themeInput = qs('#edit-import');
  const editPresets = qs('#edit-presets');
  editPresets.addEventListener('click', (event) => {
    const card = event.target.closest('.preset');
    if (!card) return;
    if (card.dataset.action === 'import') {
      themeInput.click();
      return;
    }
    setEditLayout(card.dataset.id);
    draft = applyLayoutPreset(draft, card.dataset.id);
    setCustomTheme(draft);
    renderAll();
  });

  themeInput.addEventListener('change', () => {
    if (themeInput.files[0]) importTheme(themeInput.files[0]);
    // 같은 파일을 다시 고를 수 있어야 한다. 값이 남아 있으면 change 가 안 뜬다.
    themeInput.value = '';
  });
  bindImportCardDrop(editPresets, importTheme);

  /* 팔레트는 색만 갈아끼운다. 레이아웃 카드와 달리 draft 를 통째로 버리지 않는다 —
   * 여기까지 맞춰 놓은 여백·서식을 색 하나 바꾸려다 잃으면 쓸 수가 없다.
   *
   * 두상 테두리만 draft 것을 지킨다. colors 아래에 있지만 색이 아니라 레이아웃
   * 성격이라, 프리셋을 합칠 때도 팔레트가 건드리지 않는 값이다(theme/presets.js). */
  qs('#edit-palettes').addEventListener('click', (event) => {
    const card = event.target.closest('.preset');
    if (!card) return;
    setEditPalette(card.dataset.id);
    draft.colors = { ...startingColors(card.dataset.id), avatarStroke: draft.colors.avatarStroke };
    setCustomTheme(draft);
    renderAll();
  });

  qs('#edit-save').addEventListener('click', saveJson);

  qs('#edit-name').addEventListener('input', (event) => {
    draft.name = event.target.value;
    commit({ redraw: false });
  });

  subscribe(renderAll);
  renderAll();
}

export function renderAll() {
  const hasSource = Boolean(state.source);
  qs('#edit-empty').hidden = hasSource;
  qs('#edit-content').hidden = !hasSource;
  if (!hasSource) return;

  draft = state.theme.custom ?? structuredClone(activeTheme());
  qs('#edit-name').value = draft.name;

  /* 직접 고른 시작점이 있으면 그것을, 아직 없으면 UI 탭에서 물려받은 것을 켜 둔다.
   * 불러온 json 으로 편집 중이면 프리셋 대신 'json 불러오기' 칸이 켜진다. */
  const fromFile = state.theme.customSource === 'file';
  qs('#edit-presets').innerHTML = layoutCards(
    fromFile ? null : state.theme.editLayoutId ?? state.theme.layoutId,
  ) + importCard({ active: fromFile, name: draft.name });
  qs('#edit-palettes').innerHTML = paletteCards(
    fromFile ? null : state.theme.editPaletteId ?? state.theme.paletteId,
  );

  qs('#edit-layout').replaceChildren(layoutForm());
  qs('#edit-colors').replaceChildren(colorForm());
  refreshPreview();
}

/* '시작할 컬러' 가 깔아 줄 색 한 벌.
 *
 * 팔레트는 색을 전부 들고 있지 않다 — 이름 색처럼 비워 두는 값은 레이아웃 쪽에
 * 있다. 그래서 팔레트만 떼어 쓰지 않고, 시작점 레이아웃 위에 팔레트를 얹는
 * 프리셋 합치기를 그대로 쓴다. '레이아웃 기본' 을 고르면 그 레이아웃이 원래
 * 들고 있던 색으로 돌아간다. */
function startingColors(paletteId) {
  const layoutId = state.theme.editLayoutId ?? state.theme.layoutId;
  return normalizeTheme(composeTheme(layoutId, paletteId)).colors;
}

/* 레이아웃 프리셋에서 색을 제외한 두 축만 가져온다. 새 객체로 돌려줘 호출 전후의
 * 값을 비교하는 검사도 가능하고, 기존 colors 객체는 그대로 보존된다. */
export function applyLayoutPreset(theme, layoutId) {
  const preset = normalizeTheme(composeTheme(layoutId, 'default'));
  return {
    ...theme,
    layout: preset.layout,
    typography: preset.typography,
  };
}

/* 값이 바뀔 때마다 부른다. 입력 도중 폼을 다시 그리면 포커스가 날아가므로,
 * 구조가 바뀌는 변경이 있을 때만 redraw 한다. */
function commit({ redraw = false } = {}) {
  setCustomTheme(draft);
  if (redraw) {
    qs('#edit-colors').replaceChildren(colorForm());
  }
  refreshPreview();
}

/* ──────────────────────────────────────────── 레이아웃 */

function layoutForm() {
  const box = frag();
  const isRoll20 = state.source?.format === 'roll20';

  box.append(
    row('Roll20 · decs 스타일 유지', toggle(draft.layout.preserveRoll20DescStyle, (on) => {
      draft.layout.preserveRoll20DescStyle = on;
      commit();
    }, !isRoll20, 'Roll20 로그에서만 사용할 수 있습니다.')),
    row('탭 표시 위치', select(TAB_BADGES, BADGE_NAMES, draft.layout.tabBadge, (value) => {
      draft.layout.tabBadge = value;
      commit();
    })),
    groupBreak(),
    row('이름을 대사와 한 줄에', toggle(draft.layout.nameInline, (on) => {
      draft.layout.nameInline = on;
      commit();
    })),
    row('동일한 화자 생략', toggle(draft.layout.skipRepeatName, (on) => {
      draft.layout.skipRepeatName = on;
      commit();
    })),
    row('줄 간격', number(draft.layout.lineHeight, 1.2, 2.4, (value) => {
      draft.layout.lineHeight = value;
      commit();
    }, 0.05)),
    row('구분선', select(DIVIDERS, DIVIDER_NAMES, draft.layout.divider, (value) => {
      draft.layout.divider = value;
      commit();
    })),
    row('주사위 테두리 상자', select(DICE_BOXES, DICE_BOX_NAMES, draft.layout.diceBox, (value) => {
      draft.layout.diceBox = value;
      commit();
    })),
    groupBreak(),
  );

  const titleControls = frag();
  titleControls.append(
    fontSelect('title'),
    number(draft.typography.title.size, 10, 96, (value) => {
      draft.typography.title.size = value;
      commit();
    }),
    unit('px'),
  );

  box.append(
    row('제목 폰트', titleControls),
    row('이름 · 대사 폰트', bodyFontSelect()),
  );

  box.append(scopeTable([
    ['대사창 안쪽 여백', (scope) => pair(
      draft.layout.scopes[scope].padding[0], draft.layout.scopes[scope].padding[1], 0, 80,
      (a, b) => { draft.layout.scopes[scope].padding = [a, b]; commit(); },
      '세로', '가로',
    )],
    // 두상 프레임은 별도 행이 아니라 '보이기' 줄 안에 있다(avatarModeControl).
    ['두상', (scope) => avatarModeControl(scope)],
    ['두상 크기', (scope) => withUnit(number(draft.layout.scopes[scope].avatar.size, 0, 160, (value) => {
      draft.layout.scopes[scope].avatar.size = value;
      commit();
    }))],
    ['두상 ~ 본문 간격', (scope) => withUnit(number(draft.layout.scopes[scope].avatar.gap, 0, 60, (value) => {
      draft.layout.scopes[scope].avatar.gap = value;
      commit();
    }))],
    ['이름 크기', (scope) => withUnit(number(draft.layout.scopes[scope].font.name, 8, 48, (value) => {
      draft.layout.scopes[scope].font.name = value;
      commit();
    }))],
    ['대사 크기', (scope) => withUnit(number(draft.layout.scopes[scope].font.text, 8, 48, (value) => {
      draft.layout.scopes[scope].font.text = value;
      commit();
    }))],
  ]));

  return box;
}

/* 보이기 / 숨기기 / 특수문자 중 하나. scope 마다 따로 고른다.
 *
 * 셀렉트가 아니라 고를 수 있는 칸 셋으로 둔다. '특수문자' 에는 글자를 넣을 칸이
 * 따라붙어야 하는데, 셀렉트로 두면 그 칸이 항목과 떨어져 어느 선택에 딸린
 * 것인지 알 수 없다.
 *
 * 셋을 세로로 쌓는다. 항목마다 딸린 칸이 붙기 때문이다 — '보이기' 에는 두상
 * 프레임, '특수문자' 에는 넣을 글자. 가로로 늘어놓으면 그 칸들 때문에 글자가
 * 눌려 줄바꿈되고, 어느 칸이 어느 선택에 딸린 것인지도 읽기 어렵다.
 *
 * **프레임은 '보이기' 줄에 같이 둔다.** 두상을 실제로 그릴 때만 쓰는 값이라,
 * 따로 떨어진 행으로 두면 '숨기기' 를 골라 놓고도 프레임을 고르게 되고 아무 일도
 * 일어나지 않는다. 그래서 '보이기' 가 아닐 때는 아예 잠가 둔다.
 *
 * 라디오 그룹 이름에 scope 를 넣는다. 두 칸이 같은 이름을 쓰면 브라우저가 둘을
 * 한 무리로 보고, Main 을 고르면 '그 외' 쪽 선택이 풀린다.
 *
 * 폼을 다시 그리지 않는다. 입력 도중 다시 그리면 커서가 날아가기 때문에, 라디오는
 * 스스로 갱신되게 두고 딸린 칸은 직접 여닫는다. 글자 칸은 어느 모드에서든 살아
 * 있다 — 거기에 글자를 넣으면 모드가 따라 바뀐다. 칸에 글자를 써 두고 왜 안
 * 나오는지 찾게 만들지 않는다. 프레임은 반대로 잠근다. 고를 수 있게 두면 골라
 * 놓고 아무 변화가 없는 쪽이 더 헷갈린다. */
function avatarModeControl(scope) {
  const avatar = draft.layout.scopes[scope].avatar;
  const box = el('div', 'choice-list');
  const radios = new Map();

  /* '보이기' 줄에 붙는 두상 프레임. 라벨 안에 있어서 누르면 '보이기' 가 같이
   * 켜진다 — 잠겨 있는 동안에는 그것도 안 먹으므로 라디오를 눌러 연다. */
  const shape = select(AVATAR_SHAPES, SHAPE_NAMES, avatar.shape, (value) => {
    avatar.shape = value;
    commit();
  });
  shape.classList.add('choice-field');
  shape.setAttribute('aria-label', '두상 프레임');

  const syncShape = () => { shape.disabled = avatar.mode !== 'show'; };
  syncShape();

  for (const [mode, label] of AVATAR_MODE_NAMES) {
    const item = el('label', 'choice');

    const radio = el('input');
    radio.type = 'radio';
    radio.name = `edit-avatar-mode-${scope}`;
    radio.checked = avatar.mode === mode;
    radio.addEventListener('change', () => {
      avatar.mode = mode;
      syncShape();
      commit();
    });
    radios.set(mode, radio);

    item.append(radio, el('span', 'choice-mark'), text('span', 'choice-label', label));

    if (mode === 'show') item.append(shape);

    if (mode === 'glyph') {
      const field = el('input', 'input input-sm choice-field');
      field.type = 'text';
      field.value = avatar.glyph;
      field.placeholder = '◆';
      field.maxLength = AVATAR_GLYPH_MAX;
      field.setAttribute('aria-label', '두상 자리에 넣을 글자');
      field.addEventListener('input', () => {
        avatar.glyph = field.value;
        if (avatar.mode !== 'glyph') {
          avatar.mode = 'glyph';
          radios.get('glyph').checked = true;
          syncShape();
        }
        commit();
      });
      item.append(field);
    }

    box.append(item);
  }

  return box;
}

/* 주사위 상자의 색 셋. 컬러 테마 에디터의 '두상 테두리' 바로 아래에 둔다.
 *
 * 색 컨트롤 하나가 한 행을 다 먹으면 셋이서 백 픽셀 가까이 잡아먹는다. 모양이 같은
 * 항목이라 페이지·기본 글자·제목 색과 같은 3열 묶음을 쓴다. */
function diceBoxColors() {
  const tone = draft.colors.diceBox;
  const box = el('div', 'color-triple');

  const field = (label, key) => miniField(label, color(tone[key], (value) => {
    tone[key] = value;
    commit();
  }, true, '자동'));

  box.append(field('상자 테두리', 'border'), field('상자 대사', 'text'), field('상자 배경', 'background'));
  return box;
}

function fontSelect(role) {
  return select(
    FONTS.map((font) => font.id),
    Object.fromEntries(FONTS.map((font) => [font.id, font.name])),
    draft.typography[role].family,
    (value) => {
      draft.typography[role].family = value;
      commit();
    },
  );
}

/* 이름과 대사는 한 폰트로 묶는다. 스키마에는 값이 둘로 남아 있고(렌더러와 예전
 * 테마 json 이 그대로 쓴다) 편집기에서만 같이 움직인다. 둘이 다른 json 을 불러온
 * 경우에는 대사 쪽을 보여주고, 한 번 고르면 둘 다 그 값이 된다. */
function bodyFontSelect() {
  const name = draft.typography.name;
  const box = el('div', 'font-stack');

  const styles = el('div', 'style-toggles');
  styles.append(
    styleToggle('B', 'is-bold', '이름 굵게', name.bold, (on) => { name.bold = on; commit(); }),
    styleToggle('I', 'is-italic', '이름 기울임', name.italic, (on) => { name.italic = on; commit(); }),
  );

  box.append(select(
    FONTS.map((font) => font.id),
    Object.fromEntries(FONTS.map((font) => [font.id, font.name])),
    draft.typography.text.family,
    (value) => {
      name.family = value;
      draft.typography.text.family = value;
      commit();
    },
  ), styles);
  return box;
}

/* 누를 때마다 켜고 끄는 버튼. 스위치가 아니라 버튼인 건 글자 자체가 무슨 효과인지
 * 보여 주기 때문이다 — 편집기에서 익숙한 [B] [I] 모양이다. */
function styleToggle(label, className, title, pressed, onChange) {
  const node = text('button', `style-toggle ${className}`, label);
  node.type = 'button';
  node.title = title;
  node.setAttribute('aria-label', title);
  node.setAttribute('aria-pressed', String(pressed));
  node.addEventListener('click', () => {
    const next = node.getAttribute('aria-pressed') !== 'true';
    node.setAttribute('aria-pressed', String(next));
    onChange(next);
  });
  return node;
}

/* ──────────────────────────────────────────── 컬러 */

function colorForm() {
  const box = frag();

  /* 셋 다 '색 피커 하나'로 모양이 같다. 한 항목씩 줄을 차지하면 셋이서 200px 가까이
   * 먹는데, 나란히 두면 한 줄로 끝난다. */
  const triple = el('div', 'color-triple');
  triple.append(
    miniField('페이지 배경', color(draft.colors.page.background, (value) => {
      draft.colors.page.background = value;
      commit();
    })),
    miniField('기본 글자색', color(draft.colors.page.text, (value) => {
      draft.colors.page.text = value;
      commit();
    })),
    miniField('제목 색', color(draft.colors.title, (value) => {
      draft.colors.title = value;
      commit();
    })),
  );
  box.append(triple);

  const stroke = draft.colors.avatarStroke;
  const strokeControls = frag();
  strokeControls.append(toggle(stroke.enabled, (on) => {
    stroke.enabled = on;
    commit({ redraw: true });
  }));
  if (stroke.enabled) {
    strokeControls.append(number(stroke.width, 0, 8, (value) => {
      stroke.width = value;
      commit();
    }), unit('px'));
  }
  box.append(row('두상 테두리', strokeControls));
  box.append(diceBoxColors());

  box.append(scopeTable([
    ['대사창 배경', (scope) => backgroundControl(scope)],
    ['구분선 색', (scope) => color(draft.colors.scopes[scope].divider, (value) => {
      draft.colors.scopes[scope].divider = value;
      commit();
    })],
    ['이름 색', (scope) => color(draft.colors.scopes[scope].name, (value) => {
      draft.colors.scopes[scope].name = value;
      commit();
    }, true)],
    ['대사 색', (scope) => color(draft.colors.scopes[scope].text, (value) => {
      draft.colors.scopes[scope].text = value;
      commit();
    }, true)],
    ['두상 배경색', (scope) => avatarBgControl(scope)],
  ]));

  return box;
}

/* 두상 칸 배경. '직접 선택' 일 때만 색과 투명도 칸을 연다.
 *
 * 칸은 지우지 않고 숨긴다. 폼을 다시 그리면 입력 중이던 칸의 포커스가 날아가고,
 * 다른 모드로 갔다가 돌아왔을 때 골라 둔 색도 그대로 남아 있어야 한다. */
function avatarBgControl(scope) {
  const bg = draft.colors.scopes[scope].avatarBg;
  const box = el('div', 'avatar-bg-control');

  const custom = el('div', 'avatar-bg-custom');
  custom.append(
    color(bg.color, (value) => { bg.color = value; commit(); }),
    number(bg.opacity, 0, 100, (value) => { bg.opacity = value; commit(); }),
    unit('%'),
  );
  custom.title = '투명도 — 0 에 가까울수록 대사창 배경이 비칩니다.';
  custom.hidden = bg.mode !== 'custom';

  box.append(select(AVATAR_BG_MODES, AVATAR_BG_NAMES, bg.mode, (value) => {
    bg.mode = value;
    custom.hidden = value !== 'custom';
    commit();
  }), custom);
  return box;
}

/* 대사창 배경 색 피커를 전용 컨테이너로 감싼다. */
function backgroundControl(scope) {
  const value = draft.colors.scopes[scope].background;
  const box = el('div', 'bg-control');

  box.append(color(value.color, (next) => {
    value.color = next;
    value.type = 'solid';
    commit();
  }));
  return box;
}

/* ──────────────────────────────────────────── 폼 조각 */

function scopeTable(rows) {
  const table = el('div', 'scope-table');

  const head = el('div', 'scope-row scope-head');
  head.append(el('span'), ...SCOPES.map(([, label]) => text('span', null, label)));
  table.append(head);

  for (const [label, build] of rows) {
    const line = el('div', 'scope-row');
    line.append(text('span', 'scope-label', label));
    for (const [scope] of SCOPES) {
      const cell = el('div', 'scope-cell');
      cell.append(build(scope));
      line.append(cell);
    }
    table.append(line);
  }

  return table;
}

/** 성격이 다른 행 묶음 사이에 긋는 굵은 선. 행 사이의 옅은 선과 구분된다. */
const groupBreak = () => el('hr', 'form-group-break');

/** 라벨을 컨트롤 위에 얹은 좁은 칸. 여러 개를 한 행에 나란히 둘 때 쓴다. */
function miniField(label, control) {
  const box = el('div', 'mini-field');
  box.append(text('span', 'mini-label', label), control);
  return box;
}

/* 라벨 한 칸 + 컨트롤 한 칸. 설명은 붙이지 않는다 — 설정이 스무 개가 넘어서
 * 항목마다 두 줄씩 달면 프리뷰를 보려고 스크롤하는 거리가 배로 늘어난다.
 * 각 값이 왜 그런지는 README 와 theme/css.js 주석에 적혀 있다. */
function row(label, control) {
  const box = el('div', 'form-row');
  box.append(text('span', 'form-label', label));
  const controls = el('div', 'form-controls');
  controls.append(control);
  box.append(controls);
  return box;
}

function select(values, names, current, onChange) {
  const node = el('select', 'input input-sm');
  for (const value of values) {
    const option = el('option');
    option.value = value;
    option.textContent = names[value] ?? value;
    option.selected = value === current;
    node.append(option);
  }
  node.addEventListener('change', () => onChange(node.value));
  return node;
}

function number(value, min, max, onChange, step = 1) {
  const node = el('input', 'input input-sm input-num');
  node.type = 'number';
  node.min = min;
  node.max = max;
  node.step = step;
  node.value = value;
  node.addEventListener('input', () => {
    const next = Number(node.value);
    if (!Number.isFinite(next)) return;
    onChange(Math.min(max, Math.max(min, next)));
  });
  return node;
}

function pair(a, b, min, max, onChange, labelA, labelB) {
  const box = frag();
  const first = number(a, min, max, (value) => onChange(value, Number(second.value)));
  const second = number(b, min, max, (value) => onChange(Number(first.value), value));
  first.title = labelA;
  second.title = labelB;
  box.append(first, unit('px'), second, unit('px'));
  return box;
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function color(value, onChange, allowEmpty = false, emptyLabel = '') {
  const box = el('span', 'color-control');

  const picker = el('input', 'dot-picker');
  picker.type = 'color';
  picker.value = HEX_RE.test(value) ? value : '#888888';

  const field = el('input', 'input input-sm input-hex');
  field.type = 'text';
  field.value = value === 'transparent' ? '' : value;
  field.placeholder = emptyLabel || (allowEmpty ? '원본 색' : 'transparent');

  field.addEventListener('input', () => {
    const next = field.value.trim();
    const valid = next === '' || next === 'transparent' || HEX_RE.test(next);
    field.classList.toggle('is-invalid', !valid);
    if (!valid) return;
    if (HEX_RE.test(next)) picker.value = next;
    onChange(next === '' && !allowEmpty ? 'transparent' : next);
  });

  picker.addEventListener('input', () => {
    field.value = picker.value;
    field.classList.remove('is-invalid');
    onChange(picker.value);
  });

  box.append(picker, field);
  return box;
}

function toggle(checked, onChange, disabled = false, disabledTitle = '') {
  const label = el('label', 'switch');
  const box = el('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.disabled = disabled;
  label.classList.toggle('is-disabled', disabled);
  if (disabled && disabledTitle) label.title = disabledTitle;
  box.addEventListener('change', () => onChange(box.checked));
  label.append(box, el('span', 'switch-track'));
  return label;
}

const withUnit = (node) => {
  const box = frag();
  box.append(node, unit('px'));
  return box;
};

const unit = (label) => text('span', 'form-unit', label);

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function text(tag, className, content) {
  const node = el(tag, className);
  if (content != null) node.textContent = content;
  return node;
}

const frag = () => document.createDocumentFragment();

/* ──────────────────────────────────────────── 미리보기 · 저장 */

export function refreshPreview() {
  if (!state.source || !draft) return;

  const sample = buildPreview(state.source, state.info);
  const { html } = render({
    parsed: sample.parsed,
    info: sample.info,
    theme: draft,
    mode: STANDALONE,
    title: state.info.title.trim() || state.source.fileName.replace(/\.html?$/i, ''),
  });

  showPreview(qs('#edit-preview'), html);
}

/* 저장해 둔 테마 json 을 불러와 그 지점부터 이어 고친다.
 *
 * UI 탭에도 같은 불러오기가 있지만 거기서는 '이 테마를 그대로 쓴다' 가 목적이고,
 * 여기서는 '여기서부터 고친다' 가 목적이다. 둘 다 같은 state 에 같은 모양으로
 * 앉으므로(`setCustomTheme(..., 'file')`) 어느 쪽으로 불러왔든 결과는 같다.
 *
 * `normalizeTheme` 을 반드시 거친다. 남이 준 json 이거나 옛 버전에서 저장한
 * json 이면 빠진 값이 있을 수 있는데, 그대로 draft 에 앉히면 폼이 없는 값을
 * 읽다가 터진다. */
async function importTheme(file) {
  try {
    const raw = JSON.parse(await file.text());
    setCustomTheme(normalizeTheme(raw), 'file');
    renderAll();
    toast(`테마 "${state.theme.custom.name}" 에서 이어서 고칩니다.`);
  } catch (error) {
    toast(`테마 json을 읽지 못했습니다: ${error.message}`, true);
  }
}

function saveJson() {
  const name = draft.name.trim() || '테마';
  const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
  download(blob, `${safeFileName(name)}.theme.json`);
  toast(`"${name}" 테마를 저장했습니다.`);
}
