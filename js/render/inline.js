/* 스타일시트 → 각 태그의 style 속성.
 *
 * 티스토리는 붙여넣은 글에서 `<style>` 블록을 지운다(`<iframe>` 과 인라인
 * style 속성은 남긴다 — 실측). 그래서 조각 출력은 같은 규칙을 두 번 싣는다.
 * 스킨 CSS 를 손본 사람에게는 `<style>` 이, 그냥 붙여넣은 사람에게는 여기서
 * 박아 넣은 style 속성이 화면을 지킨다.
 *
 * 우리가 만든 CSS 만 상대한다. 중첩도 미디어 쿼리도 없고 규칙은 전부
 * `선택자 { 선언 }` 한 겹이라, 범용 CSS 파서가 필요 없다.
 *
 * 짝맞추기는 브라우저의 `Element.matches()` 에 맡긴다. 선택자 문법을 직접
 * 해석하면 `:not()` 이나 `.a.b` 같은 데서 우리 해석과 브라우저 해석이 갈릴 수
 * 있는데, 그건 미리보기와 출력이 어긋난다는 뜻이다.
 */

/* 두상 이미지도 data: URI 여부와 관계없이 style 속성에 포함한다. 다만 실제 주소는
 * 로그 루트의 CSS 사용자 속성에 한 번만 들어가고, 각 두상은 짧은 var() 로 참조한다.
 * 그래서 <style> 이 지워져도 이미지가 남으면서 base64 가 메시지마다 반복되지 않는다. */

/* `@import` 는 어떤 태그에도 속하지 않아 인라인할 수 없다. 웹폰트는
 * `<style>` 이 살아남는 곳에서만 뜨고, 아니면 font-family 목록의 다음
 * 후보로 떨어진다. 그 목록은 inline 으로 같이 나가므로 글꼴 분위기는 남는다.
 *
 * 세미콜론까지 잘라내면 안 된다. 구글 폰트 주소에는 따옴표 안에 세미콜론이
 * 들어 있어(`wght@400;700`) 거기서 끊기면 남은 꼬리가 선택자로 둔갑한다.
 * 우리 생성기는 @import 를 한 줄에 하나씩 쓰므로 줄 단위로 걷는다. */
const AT_RULE = /^\s*@[\w-]+[^\n]*$/gm;

/** `selector { decls }` 한 겹만 읽는다. 주석과 at-rule 은 미리 걷어낸다. */
function parseRules(css, doc) {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(AT_RULE, '');
  const rules = [];
  const probe = doc.createElement('div');

  for (const match of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const body = match[2].trim();
    if (!body) continue;

    for (const selector of match[1].split(',')) {
      const target = selector.trim();
      // 가상 요소는 태그가 없으니 얹을 자리도 없다. 그래서 css.js 는 글자를
      // 내보내는 ::before / ::after 를 쓰지 않고 render/html.js 가 span 을 찍는다.
      if (!target || target.includes('::')) continue;

      /* 여기서 한 번 신어 본다. 선택자 하나가 잘못되면 matches() 가 예외를
       * 던지는데, 그게 요소를 도는 중에 터지면 내보내기 자체가 통째로 실패한다.
       * 못 읽는 규칙은 버리고 `<style>` 쪽에 맡긴다 — 그쪽은 브라우저가 읽는다. */
      try { probe.matches(target); } catch { continue; }

      rules.push({ selector: target, body, rank: specificity(target), order: rules.length });
    }
  }

  return rules;
}

/* 출력 순서만으로 덮어쓰면 특이도가 높은 규칙이 뒤에 오는 규칙에 집니다.
 * 실제로 `.ccf-log .ccf-av-0` 은 뒤에 오는 규칙을 이기려고 일부러 특이도를
 * 2로 만들어 둔 자리다. 그래서 (특이도, 순서) 로 정렬해 브라우저와 맞춘다. */
function specificity(selector) {
  // `:not()` / `:is()` / `:where()` 는 껍데기만 지운다. 특이도는 괄호 안이 낸다.
  const flat = selector.replace(/:(?:not|is|where)\(/g, '(');
  const ids = (flat.match(/#[\w-]+/g) ?? []).length;
  const classes = (flat.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) ?? []).length;
  const types = (flat.match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) ?? []).length;
  return ids * 10000 + classes * 100 + types;
}

/* 세미콜론은 값 안에도 있다 — `url("data:image/png;base64,…")` 가 그렇다.
 * 괄호나 따옴표 안에서는 자르지 않는다. 콜론도 마찬가지라 속성 이름은 괄호
 * 밖 첫 콜론까지로 본다. */
function* splitTop(text, mark) {
  let depth = 0;
  let quote = '';
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === mark && depth === 0) { yield text.slice(start, i); start = i + 1; }
  }
  yield text.slice(start);
}

/** `a: b; c: d` → Map. */
function declarations(body, into = new Map()) {
  for (const part of splitTop(body, ';')) {
    const [head, ...rest] = splitTop(part, ':');
    if (!rest.length) continue;

    const prop = head.trim();
    const value = rest.join(':').trim();
    if (!prop || !value) continue;
    into.set(prop, value);
  }
  return into;
}

/* 공백을 넣지 않는다. 사람이 읽을 물건이 아니고, 메시지가 몇 천이면 선언마다
 * 두 바이트씩이 수십 KB 가 된다. 브라우저가 읽는 결과는 같다. */
function serialize(map) {
  return [...map].map(([prop, value]) => `${prop}:${value}`).join(';');
}

/* CSS 가 자식에게 물려주는 속성. 부모가 같은 값을 이미 갖고 있으면 자식은 적지
 * 않아도 된다 — 상속이 같은 값을 준다. 조각 출력에서 `font-family` 목록이 메시지
 * 마다 반복되던 것이 이 목록에서 걸린다.
 *
 * 사용자 속성(`--ccf-*`)은 넣지 않는다. 역시 상속되지만 `var()` 의 대체값과 얽혀
 * 있어, 아껴지는 몇 바이트를 위해 따질 일이 아니다. */
const INHERITED = new Set([
  'color', 'font', 'font-family', 'font-size', 'font-style', 'font-weight',
  'font-variant', 'font-variant-caps', 'letter-spacing', 'line-height',
  'text-align', 'text-indent', 'text-transform', 'text-shadow', 'visibility',
  'white-space', 'word-break', 'word-spacing', 'overflow-wrap', 'list-style',
]);

/* `box-sizing` 은 안쪽 여백이나 테두리가 **있어야** 뜻이 있다. 둘 다 없는 상자는
 * 어느 쪽이든 크기가 같다. 그런데 스타일시트는 `.ccf-log *` 로 한 번에 깔아서
 * 조각에서는 태그 수만큼 복제됐다(2,000 메시지에 9,202번).
 *
 * 크기(`width` 등)가 아니라 여백·테두리를 기준으로 삼는다. 남의 블로그 스킨이
 * 우리 `div` 에 폭을 줄 수도 있는데, 그때 여백을 가진 상자가 content-box 로
 * 떨어지면 폭이 밀려 나간다. 여백도 테두리도 없는 상자는 그런 일이 없다. */
const BOX_AFFECTED = /^(?:padding|border)(?:$|-)/;

/** 부모에게서 내려오는 값 + 이 요소가 정한 값. 자식이 비교할 기준이다. */
function inheritedAfter(parent, own) {
  const next = new Map();
  for (const [prop, value] of parent) if (INHERITED.has(prop)) next.set(prop, value);
  for (const [prop, value] of own) if (INHERITED.has(prop)) next.set(prop, value);
  return next;
}

/* 같은 값을 짧게 적는다. **선언을 지우지는 않는다.**
 *
 * 부모와 값이 같으면 지워도 상속이 같은 값을 준다 — 우리 문서 안에서는 그렇다.
 * 하지만 조각은 남의 블로그에 들어간다. 스킨에 `div { font-family: … }` 한 줄만
 * 있어도, 선언이 빠진 자식은 상속이 아니라 그 규칙을 따라간다. 상속은 직접
 * 걸린 규칙에 지기 때문이다. 의미 태그를 일부러 쓰지 않는 이유와 같은 문제다.
 *
 * 그래서 `inherit` 로 바꿔 쓴다. 선언이 그대로 남아 스킨 규칙을 이기면서,
 * 글꼴 목록 같은 긴 값이 메시지마다 반복되지는 않는다. 원래 값보다 짧을 때만
 * 바꾸므로 `line-height: 1.6` 처럼 짧은 값은 그대로 둔다. */
function compact(style, parent) {
  const boxMatters = [...style.keys()].some((prop) => BOX_AFFECTED.test(prop));
  const out = new Map();

  for (const [prop, value] of style) {
    if (prop === 'box-sizing' && !boxMatters) continue;

    if (INHERITED.has(prop) && parent.get(prop) === value
      && 'inherit'.length < value.length) {
      out.set(prop, 'inherit');
      continue;
    }
    out.set(prop, value);
  }

  return out;
}

/* 후보 규칙을 미리 줄인다. 선택자 맨 끝 클래스가 그 요소에 없으면 대형 로그의 모든
 * 요소에서 matches() 를 반복 호출할 필요가 없다. */
function keyOf(selector) {
  const last = selector.split(/[\s>+~]+/).pop();
  const cls = last.match(/\.([\w-]+)/g);
  return cls ? cls[cls.length - 1].slice(1) : null;
}

/**
 * 조각 HTML 의 모든 태그에 style 속성을 채운다.
 * @param {string} css   generateCss() 가 만든 스타일시트
 * @param {string} html  `<div class="ccf-log">…</div>`
 * @returns {string} 같은 마크업에 style 속성만 채워진 것
 */
export function inlineStyles(css, html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;

  const rules = parseRules(css, doc).sort((a, b) => a.rank - b.rank || a.order - b.order);
  const byKey = new Map();
  const universal = [];
  for (const rule of rules) {
    const key = keyOf(rule.selector);
    if (key === null) { universal.push(rule); continue; }
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(rule);
  }

  /* 로그 하나에 `ccf-msg ccf-normal ccf-others` 짜리 줄이 많이 반복된다. 클래스가
   * 같고 조상의 클래스까지 같으면 어떤 선택자든 똑같이 걸리므로, 한 번 셈한
   * 결과를 그대로 써 불필요한 matches() 반복 호출을 막는다. */
  const shared = new Map();
  const contextOf = (element) => {
    const chain = [];
    for (let node = element; node && node !== root; node = node.parentElement) {
      chain.push(node.getAttribute('class') ?? '');
    }
    return chain.join('>');
  };

  /* 요소 → 그 아래로 내려가는 값. 문서 순서로 도므로 부모가 언제나 먼저 들어온다. */
  const inherited = new Map();

  for (const element of [root, ...root.querySelectorAll('*')]) {
    const key = contextOf(element);
    let base = shared.get(key);

    if (base === undefined) {
      const candidates = [...universal];
      for (const name of element.classList) {
        const found = byKey.get(name);
        if (found) candidates.push(...found);
      }
      candidates.sort((a, b) => a.rank - b.rank || a.order - b.order);

      base = new Map();
      for (const rule of candidates) {
        if (element.matches(rule.selector)) declarations(rule.body, base);
      }
      shared.set(key, base);
    }

    // 원래 붙어 있던 인라인 스타일이 마지막이다. 메시지별 원본 색과
    // 캐릭터별 이름 색(`--ccf-name`)이 테마 규칙을 이겨야 한다.
    const own = element.getAttribute('style') ?? '';
    const parent = inherited.get(element.parentElement) ?? new Map();

    if (!base.size && !own) {
      inherited.set(element, parent);
      continue;
    }

    const style = declarations(own, new Map(base));
    inherited.set(element, inheritedAfter(parent, style));

    const emit = compact(style, parent);
    if (emit.size) element.setAttribute('style', serialize(emit));
    else element.removeAttribute('style');
  }

  return root.outerHTML;
}
