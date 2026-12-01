/* Tab 3 · UI — 레이아웃 / 팔레트 고르기 + 미리보기.
 *
 * 미리보기는 iframe 안에 단독 문서로 그린다. 최종본 CSS 가 에디터 UI 를
 * 오염시키지 않아야 하고, 반대로 에디터 스타일이 미리보기에 새어 들어가서도
 * 안 되기 때문이다.
 */

import { state, subscribe, activeTheme, setCustomTheme, clearCustomTheme } from '../state.js';
import { normalizeTheme } from '../theme/schema.js';
import { render, STANDALONE } from '../render/html.js';
import { buildPreview } from '../render/preview.js';
import { showPreview } from './preview-frame.js';
import { layoutCards, paletteCards, importCard, bindImportCardDrop } from './preset-cards.js';
import { qs, toast } from '../util.js';

export function initUiPanel() {
  const themeInput = qs('#theme-import');
  const layoutPresets = qs('#layout-presets');

  layoutPresets.addEventListener('click', (event) => {
    const card = event.target.closest('.preset');
    if (!card) return;
    if (card.dataset.action === 'import') {
      themeInput.click();
      return;
    }
    state.theme.layoutId = card.dataset.id;
    clearCustomTheme();
    renderAll();
  });

  qs('#palette-presets').addEventListener('click', (event) => {
    const card = event.target.closest('.preset');
    if (!card) return;
    state.theme.paletteId = card.dataset.id;
    clearCustomTheme();
    renderAll();
  });

  themeInput.addEventListener('change', () => {
    if (themeInput.files[0]) importTheme(themeInput.files[0]);
    themeInput.value = '';
  });
  bindImportCardDrop(layoutPresets, importTheme);

  subscribe(renderAll);
  renderAll();
}

function renderAll() {
  const hasSource = Boolean(state.source);
  qs('#ui-empty').hidden = hasSource;
  qs('#ui-content').hidden = !hasSource;
  if (!hasSource) return;

  renderPresets();
  refreshPreview();
}

/* ──────────────────────────────────────────── 프리셋 목록 */

function renderPresets() {
  const imported = Boolean(state.theme.custom);
  const fromFile = state.theme.customSource === 'file';

  // 직접 만든 테마를 쓰는 중이면 어느 프리셋도 켜진 상태가 아니다.
  qs('#layout-presets').innerHTML = layoutCards(imported ? null : state.theme.layoutId)
    + importCard({ active: fromFile, name: state.theme.custom?.name });
  qs('#palette-presets').innerHTML = paletteCards(imported ? null : state.theme.paletteId);
}

/* ──────────────────────────────────────────── 미리보기 */

function refreshPreview() {
  if (!state.source) return;

  const sample = buildPreview(state.source, state.info);

  const { html } = render({
    parsed: sample.parsed,
    info: sample.info,
    theme: activeTheme(),
    mode: STANDALONE,
    title: state.info.title.trim() || state.source.fileName.replace(/\.html?$/i, ''),
  });

  showPreview(qs('#ui-preview'), html);
}

/* ──────────────────────────────────────────── 테마 불러오기 */

async function importTheme(file) {
  try {
    const raw = JSON.parse(await file.text());
    setCustomTheme(normalizeTheme(raw), 'file');
    renderAll();
    toast(`테마 "${state.theme.custom.name}" 을 불러왔습니다.`);
  } catch (error) {
    toast(`테마 json을 읽지 못했습니다: ${error.message}`, true);
  }
}

export { refreshPreview, renderAll as renderUiPanel };
