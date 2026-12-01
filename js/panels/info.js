/* Tab 2 · Info — 세션 정보 / 캐릭터 / 탭 노출.
 *
 * 입력 핸들러는 state 만 고치고 다시 그리지 않는다. 타이핑 도중 목록을 다시
 * 그리면 포커스와 커서 위치가 날아가기 때문이다. 다시 그리는 시점은 파일을
 * 새로 불러왔을 때와 인물을 추가/삭제했을 때뿐이다.
 */

import { state, subscribe, notify } from '../state.js';
import { qs, countLabel, labelForKey, toast } from '../util.js';
import { DEFAULT_COLOR } from '../model/character.js';

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function initInfoPanel() {
  qs('#session-title').addEventListener('input', (event) => {
    state.info.title = event.target.value;
  });

  qs('#session-card').addEventListener('input', (event) => {
    state.info.cardImage = event.target.value.trim();
    updateCardPreview();
  });

  qs('#char-add').addEventListener('click', addCharacter);
  qs('#char-sheet-load').addEventListener('click', () => qs('#char-sheet-input').click());
  qs('#char-sheet-input').addEventListener('change', () => {
    const file = qs('#char-sheet-input').files[0];
    if (file) importCharacterSheet(file);
    // 같은 파일을 다시 고를 수 있어야 한다. 값이 남아 있으면 change 가 안 뜬다.
    qs('#char-sheet-input').value = '';
  });
  bindSheetDrop(qs('#char-sheet-load'));
  qs('#char-sheet-save').addEventListener('click', saveCharacterSheet);

  subscribe(render);
  render();
}

/* 캐릭터 시트 파일을 '불러오기' 버튼 위에 끌어다 놓아도 읽는다. 누르는 것과
 * 같은 경로(importCharacterSheet)를 탄다. */
function bindSheetDrop(button) {
  for (const type of ['dragenter', 'dragover']) {
    button.addEventListener(type, (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      button.classList.add('is-over');
    });
  }

  button.addEventListener('dragleave', (event) => {
    if (event.relatedTarget && button.contains(event.relatedTarget)) return;
    button.classList.remove('is-over');
  });

  button.addEventListener('drop', (event) => {
    event.preventDefault();
    button.classList.remove('is-over');
    const file = event.dataTransfer?.files?.[0];
    if (file) importCharacterSheet(file);
  });
}

function render() {
  const hasSource = Boolean(state.source);
  qs('#info-empty').hidden = hasSource;
  qs('#info-content').hidden = !hasSource;
  if (!hasSource) return;

  const titleInput = qs('#session-title');
  titleInput.value = state.info.title;
  titleInput.placeholder = defaultTitle();

  qs('#session-card').value = state.info.cardImage;
  updateCardPreview();

  renderCharacters();
  renderTabs();
}

export function defaultTitle() {
  return (state.source?.fileName ?? '').replace(/\.html?$/i, '');
}

function updateCardPreview() {
  const url = state.info.cardImage;
  const figure = qs('#card-preview');
  const img = qs('#card-preview-img');
  figure.hidden = !url;
  if (url) img.src = url;
}

/* ──────────────────────────────────────────── 캐릭터 */

function parsedCharacters() {
  return new Map((state.source?.characters ?? []).map((c) => [c.key, c]));
}

function renderCharacters() {
  const parsed = parsedCharacters();
  const list = qs('#char-rows');
  list.replaceChildren();

  for (const [key, config] of state.info.characters) {
    list.append(characterRow(key, config, parsed.get(key) ?? null));
  }

  qs('#info-char-count').textContent = state.info.characters.size;
}

function characterRow(key, config, parsed) {
  const row = el('li', 'row row-grid-char');

  const sourceColor = parsed?.primaryColor ?? DEFAULT_COLOR;

  // ── 이름. 왼쪽 칸은 두상 이미지 미리보기다.
  //    이미지가 없어도 칸은 남겨서 이름 입력칸이 행마다 어긋나지 않게 한다.
  const nameCell = el('div', 'row-cell row-name');
  const slot = el('span', 'avatar-slot');
  const thumb = el('img', 'avatar-prev');
  thumb.alt = '';
  thumb.decoding = 'async';
  // 일부 이미지 서버는 외부 페이지의 Referer가 붙은 요청을 막는다.
  thumb.referrerPolicy = 'no-referrer';
  slot.append(thumb);

  const nameInput = input('input input-sm', config.displayName);
  nameInput.setAttribute('aria-label', '이름');

  // 공백뿐인 이름은 입력칸에서도 보이지 않으므로 무엇인지 알려준다.
  if (key.trim() === '') nameInput.title = labelForKey(key);

  nameInput.addEventListener('input', () => {
    config.displayName = nameInput.value;
  });

  // 수동 추가 인물은 이름이 곧 키라 목록을 다시 그려야 한다. 그래서 타이핑 중이
  // 아니라 입력이 끝났을 때만 바꾼다. input 에서 하면 글자마다 입력칸이 새로
  // 만들어져 포커스가 날아간다.
  if (config.manual) {
    nameInput.addEventListener('change', () => renameManual(key, nameInput.value));
  }

  nameCell.append(slot, nameInput);

  /* ── 두상 이미지 URL
   *
   * 신버전 로그는 두상을 직접 들고 온다. 그때 입력칸은 비워 두고 '로그의 두상을
   * 쓰는 중' 임을 안내한다. 주소가 base64 data URI 라 입력칸에 그대로 넣으면
   * 긴 문자열이 칸을 채우고, 그걸 한 글자라도 건드리면 두상이 깨진다.
   * 비워 두면 칸마다 다른 두상이 그대로 살고, 여기에
   * URL 을 넣으면 그 화자만 한 얼굴로 통일된다. */
  const imageCell = el('div', 'row-cell row-image');
  const imageInput = input('input input-sm', config.imageUrl);
  imageInput.placeholder = parsed?.primaryImage ? '로그의 두상 사용 중' : 'https://…';
  imageInput.setAttribute('aria-label', '두상 이미지 URL');

  const showThumb = () => applyThumb(slot, thumb, config.imageUrl || parsed?.primaryImage);
  imageInput.addEventListener('input', () => {
    config.imageUrl = imageInput.value.trim();
    showThumb();
  });
  showThumb();
  imageCell.append(imageInput);

  // ── 이름 색. 왼쪽 색칩이 곧 컬러 피커고, 비우면 원본 색을 그대로 쓴다.
  const colorCell = el('div', 'row-cell row-color');
  const picker = el('input', 'dot-picker');
  picker.type = 'color';
  picker.value = normalizeHex(config.nameColor || sourceColor);
  picker.title = '이름 색 고르기';

  const colorInput = input('input input-sm input-hex', config.nameColor);
  colorInput.placeholder = sourceColor;
  colorInput.setAttribute('aria-label', '이름 색');

  colorInput.addEventListener('input', () => {
    const value = colorInput.value.trim();
    const valid = value === '' || HEX_RE.test(value);
    colorInput.classList.toggle('is-invalid', !valid);
    if (!valid) return;
    config.nameColor = value;
    picker.value = normalizeHex(value || sourceColor);
  });

  picker.addEventListener('input', () => {
    config.nameColor = picker.value;
    colorInput.value = picker.value;
    colorInput.classList.remove('is-invalid');
  });

  colorCell.append(picker, colorInput);

  // ── 메타 / 삭제
  const metaCell = el('div', 'row-cell row-meta');
  /* 이 로그에 없는데 목록에 남아 있는 인물은 사용자가 직접 추가한 것뿐이다.
   * 앞 파일에서 넘어온 인물은 파일을 바꿀 때 목록에서 빠진다(state.js). */
  if (parsed) {
    metaCell.append(text('span', 'chip-count', countLabel(parsed)));
  } else {
    metaCell.append(text('span', 'row-flag', '추가함'));
  }

  if (config.manual) {
    const remove = text('button', 'icon-btn', '×');
    remove.type = 'button';
    remove.title = '삭제';
    remove.addEventListener('click', () => {
      state.info.characters.delete(key);
      notify();
    });
    metaCell.append(remove);
  }

  row.append(nameCell, imageCell, colorCell, metaCell);
  return row;
}

export function applyThumb(slot, thumb, url) {
  const source = String(url ?? '').trim();
  slot.classList.remove('has-image', 'is-error');

  if (!source) {
    thumb.onload = null;
    thumb.onerror = null;
    slot.title = '';
    thumb.removeAttribute('src');
    return;
  }

  slot.title = '이미지를 불러오는 중…';
  thumb.onload = () => {
    // 입력 직후 다른 URL로 바뀌어 이전 요청이 늦게 끝난 경우는 무시한다.
    if (thumb.getAttribute('src') !== source) return;
    slot.classList.add('has-image');
    slot.classList.remove('is-error');
    slot.title = '설정한 두상 이미지';
  };
  thumb.onerror = () => {
    if (thumb.getAttribute('src') !== source) return;
    slot.classList.remove('has-image');
    slot.classList.add('is-error');
    slot.title = '이미지를 불러오지 못했습니다. URL을 확인하세요.';
  };
  thumb.src = source;

  // 메모리 캐시에서 즉시 끝나 load 이벤트를 기다릴 필요가 없는 경우도 반영한다.
  if (thumb.complete && thumb.naturalWidth > 0) {
    slot.classList.add('has-image');
    slot.title = '설정한 두상 이미지';
  }
}

function addCharacter() {
  const key = uniqueKey('새 인물');
  state.info.characters.set(key, {
    displayName: key,
    imageUrl: '',
    nameColor: '',
    manual: true,
  });
  notify();
}

function uniqueKey(base) {
  if (!state.info.characters.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base} ${n}`;
    if (!state.info.characters.has(candidate)) return candidate;
  }
}

/* 수동으로 추가한 인물은 키가 곧 이름이다. 파싱된 인물의 키는 메시지가 참조하므로
 * 절대 바꾸지 않는다. 빈 이름이나 중복 이름이면 키를 바꾸지 않고 표시만 둔다. */
/* 캐릭터 시트는 사람이 메모장으로 열어도 깨지지 않도록 JSON 을 TXT 안에 담는다.
 * 이름을 키로 삼고, 현재 Info 탭에서 보이는 이름·두상 URL·이름 색만 저장한다.
 * 비어 있는 값도 그대로 저장해야 다음에 불러와 값을 지우는 용도로 쓸 수 있다. */
function saveCharacterSheet() {
  const characters = [...state.info.characters].map(([key, config]) => ({
    name: config.displayName,
    imageUrl: config.imageUrl.trim(),
    nameColor: config.nameColor.trim(),
    // 표시명을 나중에 바꿔도 원본 로그 이름으로 찾을 수 있게 보조 키를 남긴다.
    sourceName: key,
  }));
  const sheet = {
    format: 'ccfolia-character-sheet',
    version: 1,
    characters,
  };
  const blob = new Blob([`${JSON.stringify(sheet, null, 2)}\n`], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sheetFileName()}_캐릭터시트.txt`;
  link.click();
  URL.revokeObjectURL(url);
  toast(`${characters.length}명의 캐릭터 시트를 저장했습니다.`);
}

function sheetFileName() {
  const sourceName = state.source?.fileName ?? 'ccfolia';
  return sourceName
    .replace(/\.html?$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'ccfolia';
}

async function importCharacterSheet(file) {
  try {
    const raw = JSON.parse(await file.text());
    if (raw?.format !== 'ccfolia-character-sheet' || !Array.isArray(raw.characters)) {
      throw new Error('CCFOLIA 캐릭터 시트 형식이 아닙니다.');
    }

    const saved = new Map();
    for (const entry of raw.characters) {
      if (!entry || typeof entry !== 'object') continue;
      for (const name of [entry.name, entry.sourceName]) {
        if (typeof name === 'string' && !saved.has(name)) saved.set(name, entry);
      }
    }

    let matched = 0;
    for (const [key, config] of state.info.characters) {
      const entry = saved.get(config.displayName) ?? saved.get(key);
      if (!entry) continue;

      config.imageUrl = typeof entry.imageUrl === 'string' ? entry.imageUrl.trim() : '';
      const nameColor = typeof entry.nameColor === 'string' ? entry.nameColor.trim() : '';
      config.nameColor = nameColor === '' || HEX_RE.test(nameColor) ? nameColor : '';
      matched += 1;
    }

    notify();
    toast(`${matched}명의 캐릭터 시트를 불러왔습니다.`);
  } catch (error) {
    toast(`캐릭터 시트를 읽지 못했습니다: ${error.message}`, true);
  }
}

function renameManual(oldKey, newName) {
  const name = newName.trim();
  if (!name || name === oldKey || state.info.characters.has(name)) return;

  const entries = [...state.info.characters];
  state.info.characters.clear();
  for (const [key, config] of entries) {
    state.info.characters.set(key === oldKey ? name : key, config);
  }
  notify();
}

/* ──────────────────────────────────────────── 탭 */

/* 탭 목록은 지금 로그의 탭과 언제나 일치한다. 파일을 바꾸면 앞 파일에만 있던
 * 탭은 빠지고(state.js), 탭은 사용자가 따로 만들 수도 없다. */
function renderTabs() {
  const parsed = new Map((state.source?.tabs ?? []).map((t) => [t.rawId, t]));
  const list = qs('#tab-rows');
  list.replaceChildren();

  for (const [rawId, config] of state.info.tabs) {
    const tab = parsed.get(rawId);
    if (tab) list.append(tabRow(rawId, config, tab));
  }

  qs('#info-tab-count').textContent = state.info.tabs.size;
}

function tabRow(rawId, config, parsed) {
  const row = el('li', 'row row-grid-tab');

  const nameCell = el('div', 'row-cell row-name');
  nameCell.append(text('span', 'row-tab-name', config.displayName));
  if (config.displayName !== rawId) nameCell.append(text('span', 'row-raw', rawId));
  if (rawId === 'main') nameCell.append(text('span', 'row-badge', 'main'));

  const metaCell = el('div', 'row-cell row-meta');
  metaCell.append(text('span', 'chip-count', parsed.messageCount.toLocaleString()));

  const toggle = el('label', 'switch');
  const checkbox = el('input');
  checkbox.type = 'checkbox';
  checkbox.checked = config.include;
  checkbox.addEventListener('change', () => { config.include = checkbox.checked; });
  toggle.append(checkbox, el('span', 'switch-track'));

  row.append(nameCell, metaCell, toggle);
  return row;
}

/* ──────────────────────────────────────────── DOM 헬퍼 */

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function text(tag, className, content) {
  const node = el(tag, className);
  node.textContent = content;
  return node;
}

function input(className, value) {
  const node = el('input', className);
  node.type = 'text';
  node.value = value;
  return node;
}

function normalizeHex(value) {
  if (!HEX_RE.test(value)) return DEFAULT_COLOR;
  if (value.length === 7) return value.toLowerCase();
  const [, r, g, b] = value;
  return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
}
