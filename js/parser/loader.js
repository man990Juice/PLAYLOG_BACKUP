/* 원본 HTML 을 읽어 DOM 으로 만든다. 원본은 언제나 읽기 전용으로만 다룬다.
 *
 * Roll20 로그는 확장자가 `.txt` 다(내보내기가 없어 채팅창 `<body>` 를 복사해 온다).
 * 그래도 같은 길로 읽는다 — 내용이 태그 조각이고, `text/html` 파서는 <html> 껍데기가
 * 없는 조각도 body 안에 넣어 준다. 포맷 판별은 parser/index.js 가 DOM 을 보고 한다. */

const BOM_UTF8 = [0xef, 0xbb, 0xbf];

/** CCFOLIA 는 UTF-8 로 내보내지만, 사용자가 다른 편집기를 거친 경우를 대비한다.
 *  'euc-kr' 라벨은 WHATWG 인코딩 표준에서 CP949(windows-949) 디코더로 해석된다. */
const ENCODING_CANDIDATES = ['utf-8', 'euc-kr'];

export function decodeHtml(buffer) {
  const bytes = new Uint8Array(buffer);

  if (BOM_UTF8.every((b, i) => bytes[i] === b)) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(BOM_UTF8.length)),
      encoding: 'utf-8-sig',
    };
  }

  for (const encoding of ENCODING_CANDIDATES) {
    try {
      return { text: new TextDecoder(encoding, { fatal: true }).decode(bytes), encoding };
    } catch {
      /* 다음 후보 */
    }
  }

  throw new Error(`인코딩을 알 수 없습니다. 시도: ${ENCODING_CANDIDATES.join(', ')}, utf-8-sig`);
}

/** File → { fileName, encoding, text, doc } */
export async function loadHtmlFile(file) {
  const buffer = await file.arrayBuffer();
  if (!buffer.byteLength) throw new Error(`빈 파일입니다: ${file.name}`);

  const { text, encoding } = decodeHtml(buffer);
  const doc = new DOMParser().parseFromString(text, 'text/html');

  return { fileName: file.name, encoding, text, doc };
}
