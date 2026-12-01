import { initSourcePanel } from './panels/source.js';
import { initInfoPanel } from './panels/info.js';
import { initUiPanel, renderUiPanel } from './panels/ui.js';
import { initThemePanel, renderAll as renderThemePanel } from './panels/theme.js';
import { downloadOutput, copyOutput, includedMessageCount } from './export.js';
import { FRAGMENT, STANDALONE } from './render/html.js';
import { state, subscribe } from './state.js';
import { qs } from './util.js';

function initRail() {
  qs('#rail').addEventListener('click', (event) => {
    const button = event.target.closest('.rail-tab');
    if (button) showPanel(button.dataset.panel);
  });
}

function showPanel(name) {
  state.panel = name;

  for (const button of document.querySelectorAll('.rail-tab')) {
    button.classList.toggle('is-active', button.dataset.panel === name);
  }
  for (const panel of document.querySelectorAll('.panel')) {
    panel.classList.toggle('is-active', panel.dataset.panel === name);
  }

  /* Info 탭에서 바꾼 탭 on/off 와 캐릭터 이미지, Theme edit 에서 고른 프리셋은
   * notify 를 거치지 않는다. 그 탭으로 넘어올 때 패널을 통째로 다시 그린다.
   * 미리보기만 다시 그리면 프리셋 카드와 상태 문구가 옛 값에 머물러, 화면에는
   * 직접 만든 테마가 그려지는데 카드는 프리셋이 켜져 있는 상태가 된다. */
  if (name === 'ui') { renderUiPanel(); updateExportState(); }
  if (name === 'theme') renderThemePanel();
}

/* 개수만 필요하므로 전체를 렌더하지 않는다. */
function updateExportState() {
  if (!state.source) return;
  qs('#export-state').textContent = `${includedMessageCount().toLocaleString()}개 메시지 · 복사: 티스토리용 HTML 조각 · 다운로드: 단독 HTML 문서`;
}

function initExport() {
  qs('#export-download').addEventListener('click', () => downloadOutput(STANDALONE));
  qs('#export-copy').addEventListener('click', () => copyOutput(FRAGMENT));
  qs('#export-btn').addEventListener('click', () => downloadOutput(STANDALONE));
  qs('#export-copy-btn').addEventListener('click', () => copyOutput(FRAGMENT));

  subscribe(updateExportState);
}

initRail();
initSourcePanel();
initInfoPanel();
initUiPanel();
initThemePanel();
initExport();
