/* 최종 HTML 내보내기.
 *
 * 미리보기와 같은 render() 를 쓴다. 눈으로 본 것과 저장한 것이 다를 수 없다.
 */

import { state, activeTheme } from './state.js';
import { render, STANDALONE, SKIN } from './render/html.js';
import { toast } from './util.js';

/** 출력 방식마다 파일 이름·형식·안내 문구가 다르다. 한 곳에 모아 둔다. */
const OUTPUT = {
  [STANDALONE]: { suffix: '', extension: 'html', type: 'text/html', paste: '' },
  fragment: {
    suffix: '_tistory',
    extension: 'html',
    type: 'text/html',
    paste: '티스토리 HTML 모드에 붙여넣으세요.',
  },
  [SKIN]: {
    suffix: '_skin',
    extension: 'css',
    type: 'text/css',
    paste: '블로그 관리 → 스킨 편집 → html/css 편집의 CSS 맨 아래에 붙여넣으세요.',
  },
};

export function outputTitle() {
  return state.info.title.trim() || state.source.fileName.replace(/\.html?$/i, '');
}

/** 켜진 탭에 속한 메시지 수. 개수만 필요할 때 전체를 렌더하지 않으려고 따로 둔다. */
export function includedMessageCount() {
  if (!state.source) return 0;
  const included = new Set(
    [...state.info.tabs].filter(([, config]) => config.include).map(([rawId]) => rawId),
  );
  return state.source.messages.reduce((n, message) => n + (included.has(message.tab) ? 1 : 0), 0);
}

export function buildOutput(mode) {
  return render({
    parsed: state.source,
    info: state.info,
    theme: activeTheme(),
    mode,
    title: outputTitle(),
  });
}

export function downloadOutput(mode) {
  if (!state.source) return;

  const { html, messageCount } = buildOutput(mode);
  if (!messageCount) {
    toast('내보낼 메시지가 없습니다. Info 탭에서 탭을 하나 이상 켜주세요.', true);
    return;
  }

  const out = OUTPUT[mode] ?? OUTPUT[STANDALONE];
  download(
    new Blob([html], { type: `${out.type};charset=utf-8` }),
    `${safeFileName(outputTitle())}${out.suffix}.${out.extension}`,
  );
  toast(mode === SKIN
    ? `스킨 CSS 를 내보냈습니다. ${out.paste}`
    : `${messageCount.toLocaleString()}개 메시지를 내보냈습니다.`);
}

export async function copyOutput(mode) {
  if (!state.source) return;

  const { html, messageCount } = buildOutput(mode);
  if (!messageCount) {
    toast('내보낼 메시지가 없습니다. Info 탭에서 탭을 하나 이상 켜주세요.', true);
    return;
  }

  try {
    await navigator.clipboard.writeText(html);
    const out = OUTPUT[mode] ?? OUTPUT[STANDALONE];
    toast(mode === SKIN
      ? `스킨 CSS 를 복사했습니다. ${out.paste}`
      : `${messageCount.toLocaleString()}개 메시지를 복사했습니다. ${out.paste}`.trim());
  } catch (error) {
    toast(`복사하지 못했습니다: ${error.message}`, true);
  }
}

export function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function safeFileName(name) {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'untitled';
}
