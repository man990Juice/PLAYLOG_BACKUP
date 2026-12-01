/* Tab 1 · Source — 원본 HTML 을 불러와 탭/캐릭터를 동기화한다. */

import { loadHtmlFile } from '../parser/loader.js';
import { parseDocument } from '../parser/index.js';
import { setSource, clearSource, state } from '../state.js';
import { qs, countLabel, escapeHtml, labelForKey, toast } from '../util.js';

/* Roll20 은 로그 내보내기가 없어서 사용자가 채팅창 `<body>` 를 복사해 온다.
 * 그렇게 만든 파일은 확장자가 대개 `.txt` 다. 내용은 어차피 파서가 판별한다. */
const ACCEPTED = /\.(?:html?|txt)$/i;

export function initSourcePanel() {
  const dropzone = qs('#dropzone');
  const input = qs('#file-input');

  dropzone.addEventListener('click', () => input.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });

  input.addEventListener('change', () => {
    if (input.files[0]) handleFile(input.files[0]);
    input.value = '';
  });

  for (const type of ['dragenter', 'dragover']) {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-over');
    });
  }

  for (const type of ['dragleave', 'drop']) {
    dropzone.addEventListener(type, () => dropzone.classList.remove('is-over'));
  }

  dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  // 창 전체에 떨어뜨려도 브라우저가 파일을 열어버리지 않도록 막는다.
  for (const type of ['dragover', 'drop']) {
    window.addEventListener(type, (event) => event.preventDefault());
  }

  qs('#file-clear').addEventListener('click', () => {
    clearSource();
    render();
  });

  render();
}

async function handleFile(file) {
  if (!ACCEPTED.test(file.name)) {
    toast('.html · .htm · .txt 파일만 불러올 수 있습니다.', true);
    return;
  }

  const dropzone = qs('#dropzone');
  dropzone.classList.add('is-busy');

  try {
    const loaded = await loadHtmlFile(file);
    const parsed = parseDocument(loaded.doc);
    setSource({ ...parsed, fileName: loaded.fileName, encoding: loaded.encoding });
    render();
    toast(`${parsed.messages.length.toLocaleString()}개 메시지를 불러왔습니다.`);
  } catch (error) {
    toast(error.message, true);
  } finally {
    dropzone.classList.remove('is-busy');
  }
}

export function render() {
  const source = state.source;
  const result = qs('#source-result');

  qs('#export-btn').disabled = !source;
  qs('#export-copy-btn').disabled = !source;

  if (!source) {
    result.hidden = true;
    return;
  }

  result.hidden = false;

  qs('#file-name').textContent = source.fileName;
  qs('#file-meta').textContent =
    `${source.format} · 확신도 ${source.confidence} · ${source.encoding} · ${source.detectReason}`;

  const byType = { normal: 0, dice: 0, stat: 0 };
  for (const message of source.messages) byType[message.type] += 1;

  qs('#stat-row').innerHTML = [
    stat('total', source.messages.length, '메시지'),
    stat('normal', byType.normal, '일반'),
    stat('dice', byType.dice, '주사위'),
    stat('stat', byType.stat, '스탯 변동'),
    stat('empty', source.droppedEmpty, '빈 줄 제외'),
  ].join('');

  qs('#tab-count').textContent = source.tabs.length;
  qs('#tab-list').innerHTML = source.tabs.map(tabChip).join('');

  qs('#char-count').textContent = source.characters.length;
  qs('#char-list').innerHTML = source.characters.map(characterChip).join('');

  const warnBox = qs('#warn-box');
  warnBox.hidden = source.warnings.length === 0;
  qs('#warn-count').textContent = source.warnings.length;
  qs('#warn-list').innerHTML = source.warnings
    .map((text) => `<li>${escapeHtml(text)}</li>`)
    .join('');
}

/* 좌측 레일과 같은 선 아이콘. 작은 크기에서는 면보다 선이 또렷하다. */
const BUBBLE = 'M20 11.5a7.5 7.5 0 0 1-10.8 6.7L4 19.5l1.4-4.2A7.5 7.5 0 1 1 20 11.5z';

const STAT_ICONS = {
  total: `<path d="${BUBBLE}"/>`,
  normal: `<path d="${BUBBLE}"/><path d="M8.7 11.5h.01M12 11.5h.01M15.3 11.5h.01"/>`,
  dice: `<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M12 12h.01M15 15h.01"/>`,
  stat: `<path d="M12 19.5s-6.8-4-6.8-8.6a3.9 3.9 0 0 1 6.8-2.5 3.9 3.9 0 0 1 6.8 2.5c0 4.6-6.8 8.6-6.8 8.6z"/>`,
  empty: `<circle cx="12" cy="12" r="8" stroke-dasharray="3 3.2"/>`,
};

const stat = (kind, value, label) =>
  `<div class="stat">
     <svg class="stat-icon" viewBox="0 0 24 24" aria-hidden="true">${STAT_ICONS[kind]}</svg>
     <b>${value.toLocaleString()}</b><span>${label}</span>
   </div>`;

function tabChip(tab) {
  return `<li class="chip">
    <span class="chip-name">${escapeHtml(tab.displayName)}</span>
    <span class="chip-count">${tab.messageCount.toLocaleString()}</span>
  </li>`;
}

function characterChip(character) {
  const blank = character.key.trim() === '';
  return `<li class="chip">
    <span class="chip-dot" style="background:${escapeHtml(character.primaryColor)}"></span>
    <span class="chip-name${blank ? ' is-blank' : ''}">${escapeHtml(labelForKey(character.key))}</span>
    <span class="chip-count">${escapeHtml(countLabel(character))}</span>
  </li>`;
}
