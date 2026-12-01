/* 프리셋 카드 마크업. UI 탭과 Theme edit 탭이 같은 카드를 쓴다.
 *
 * 두 탭이 각자 그리면 모양이 갈라지고, 프리셋을 하나 추가했을 때 한쪽에만
 * 나타나는 사고가 난다. 그래서 카드를 만드는 곳은 여기 하나다.
 */

import { LAYOUT_PRESETS, PALETTE_PRESETS } from '../theme/presets.js';
import { escapeHtml, toast } from '../util.js';

const SHAPE_RADIUS = { circle: '50%', rounded: '5px', square: '0' };

export function layoutCards(activeId) {
  return LAYOUT_PRESETS
    .map((preset) => card(preset, preset.id === activeId, layoutMock(preset)))
    .join('');
}

export function paletteCards(activeId) {
  return PALETTE_PRESETS
    .map((preset) => card(preset, preset.id === activeId, paletteChips(preset)))
    .join('');
}

/* 프리셋 줄 끝에 붙는 'json 불러오기' 칸. UI 탭과 Theme edit 탭이 함께 쓴다.
 *
 * 따로 떨어진 버튼이 아니라 프리셋과 같은 칸으로 둔다. 시작점을 고르는 자리가
 * 여기 하나뿐이어야, 저장해 둔 테마도 프리셋과 똑같이 '거기서부터 이어 고치는
 * 것' 으로 읽힌다. 불러온 테마로 편집 중이면 이 칸이 켜진 칸이 된다 — 그때는
 * 어느 프리셋도 켜지지 않아서, 표시가 없으면 무엇에서 출발했는지 알 수 없다. */
export function importCard({ active, name }) {
  return `<button type="button" class="preset preset-import${active ? ' is-active' : ''}" data-action="import">
    <span class="preset-swatches"><span class="preset-plus" aria-hidden="true">+</span></span>
    <span class="preset-name">${active ? escapeHtml(name || '불러온 테마') : 'json 불러오기'}</span>
    <span class="preset-desc">${active
      ? '다시 누르거나 다른 json 을 끌어놓아 교체합니다.'
      : '누르거나 저장한 json 을 이 칸에 끌어놓으세요.'}</span>
  </button>`;
}

/* 동적으로 다시 그려지는 json 카드의 드롭 처리. 리스너는 사라지는 카드가 아니라
 * 고정된 프리셋 목록에 달아 UI와 Custom 탭이 다시 렌더되어도 계속 동작한다. */
export function bindImportCardDrop(container, onFile) {
  const cardAt = (event) => {
    const card = event.target.closest?.('.preset-import');
    return card && container.contains(card) ? card : null;
  };

  for (const type of ['dragenter', 'dragover']) {
    container.addEventListener(type, (event) => {
      const card = cardAt(event);
      if (!card) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      card.classList.add('is-over');
    });
  }

  container.addEventListener('dragleave', (event) => {
    const card = cardAt(event);
    if (!card) return;
    // 카드 안의 자식 요소 사이를 이동한 것은 카드를 떠난 것이 아니다.
    if (event.relatedTarget && card.contains(event.relatedTarget)) return;
    card.classList.remove('is-over');
  });

  container.addEventListener('drop', (event) => {
    const card = cardAt(event);
    if (!card) return;
    event.preventDefault();
    card.classList.remove('is-over');

    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (!/\.json$/i.test(file.name)) {
      toast('.json 파일만 불러올 수 있습니다.', true);
      return;
    }
    onFile(file);
  });
}

function card(preset, active, swatches) {
  return `<button type="button" class="preset${active ? ' is-active' : ''}" data-id="${escapeHtml(preset.id)}">
    <span class="preset-swatches">${swatches}</span>
    <span class="preset-name">${escapeHtml(preset.name)}</span>
    <span class="preset-desc">${escapeHtml(preset.description)}</span>
  </button>`;
}

/* 레이아웃은 색이 아니라 모양을 보여줘야 하므로 줄 모형을 그린다.
 * 두상을 숨기는 레이아웃은 모형에서도 빼야 카드만 보고 구분할 수 있다.
 * 모형은 한 줄짜리라 main 의 두상 설정을 대표로 쓴다. */
function layoutMock(preset) {
  const { scopes } = preset.theme.layout;
  const shape = SHAPE_RADIUS[scopes.main.avatar.shape];
  const page = preset.theme.colors.page.background;

  return `<span class="preset-mock" style="background:${escapeHtml(page)}">
    ${scopes.main.avatar.mode === 'hide' ? '' : `<span class="preset-mock-dot" style="border-radius:${shape}"></span>`}
    <span class="preset-mock-lines"><i></i><i></i></span>
  </span>`;
}

function paletteChips(preset) {
  const colors = preset.colors
    ? [preset.colors.page.background, preset.colors.scopes.others.background, preset.colors.page.text]
    : ['transparent', 'transparent', 'transparent'];

  return colors
    .map((color) => `<span class="preset-chip" style="background:${escapeHtml(solid(color))}"></span>`)
    .join('');
}

const solid = (value) => (typeof value === 'string' ? value : value.color ?? 'transparent');
