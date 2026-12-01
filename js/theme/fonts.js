/* 고를 수 있는 폰트 목록.
 *
 * 테마는 폰트 '이름'이 아니라 여기 id 를 저장한다. 그래야 최종 HTML 에 넣을
 * @import 주소를 같이 끌고 갈 수 있다. 내 컴퓨터에만 있는 폰트를 이름으로 적어두면
 * 남의 화면에서는 그냥 기본 폰트로 보인다.
 *
 * 주의 — 티스토리 편집기는 붙여넣은 HTML 의 <style> 안 @import 를 지우기도 한다.
 * 그래서 stack 에는 언제나 시스템 한글 폰트를 뒤에 붙여, 웹폰트가 죽어도
 * 글자가 깨지지 않고 기본 폰트로 읽히게 한다.
 */

const SYSTEM_TAIL = '"Malgun Gothic", "Apple SD Gothic Neo", -apple-system, system-ui, sans-serif';
const SERIF_TAIL = '"Batang", "Apple SD Gothic Neo", serif';

const GOOGLE = (family, weights = '400;700') =>
  `https://fonts.googleapis.com/css2?family=${family}:wght@${weights}&display=swap`;

export const FONTS = [
  {
    id: 'system',
    name: '시스템 기본',
    stack: SYSTEM_TAIL,
    import: '',
  },
  {
    id: 'pretendard',
    name: 'Pretendard',
    stack: `"Pretendard", ${SYSTEM_TAIL}`,
    import: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
  },
  {
    id: 'noto-sans-kr',
    name: '본고딕 (Noto Sans KR)',
    stack: `"Noto Sans KR", ${SYSTEM_TAIL}`,
    import: GOOGLE('Noto+Sans+KR'),
  },
  {
    id: 'nanum-gothic',
    name: '나눔고딕',
    stack: `"Nanum Gothic", ${SYSTEM_TAIL}`,
    import: GOOGLE('Nanum+Gothic'),
  },
  {
    id: 'nanum-myeongjo',
    name: '나눔명조',
    stack: `"Nanum Myeongjo", ${SERIF_TAIL}`,
    import: GOOGLE('Nanum+Myeongjo'),
  },
  {
    id: 'gowun-batang',
    name: '고운바탕',
    stack: `"Gowun Batang", ${SERIF_TAIL}`,
    import: GOOGLE('Gowun+Batang'),
  },
  {
    id: 'gowun-dodum',
    name: '고운돋움',
    stack: `"Gowun Dodum", ${SYSTEM_TAIL}`,
    import: GOOGLE('Gowun+Dodum', '400'),
  },
  {
    id: 'ibm-plex-kr',
    name: 'IBM Plex Sans KR',
    stack: `"IBM Plex Sans KR", ${SYSTEM_TAIL}`,
    import: GOOGLE('IBM+Plex+Sans+KR'),
  },
  {
    id: 'gaegu',
    name: '개구 (손글씨)',
    stack: `"Gaegu", ${SYSTEM_TAIL}`,
    import: GOOGLE('Gaegu'),
  },
  {
    id: 'black-han-sans',
    name: '검은고딕 (제목용)',
    stack: `"Black Han Sans", ${SYSTEM_TAIL}`,
    import: GOOGLE('Black+Han+Sans', '400'),
  },
];

const BY_ID = new Map(FONTS.map((font) => [font.id, font]));

export const DEFAULT_FONT = 'pretendard';

export const isFontId = (id) => BY_ID.has(id);

export const fontStack = (id) => (BY_ID.get(id) ?? BY_ID.get(DEFAULT_FONT)).stack;

/** 테마가 실제로 쓰는 폰트의 @import 주소만, 중복 없이. */
export function fontImports(theme) {
  const ids = new Set(Object.values(theme.typography).map((role) => role.family));
  return [...ids]
    .map((id) => BY_ID.get(id)?.import)
    .filter(Boolean);
}
