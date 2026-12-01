/* 프리뷰 iframe 을 내용 높이에 맞춰 늘린다.
 *
 * 프리뷰 안에서 스크롤이 생기면 색을 만질 때마다 아래쪽 메시지를 보려고 프레임
 * 안을 따로 스크롤해야 한다. 미리보기는 탭당 다섯 줄뿐이라 전부 펼쳐 두는 게 낫다.
 *
 * 높이는 한 번에 정해지지 않는다. srcdoc 이 파싱된 뒤에도 웹폰트(@import)와
 * 세션 카드 이미지가 늦게 도착하면서 글줄이 밀린다. 그래서 load 한 번으로
 * 끝내지 않고 fonts.ready 와 ResizeObserver 로 계속 따라간다.
 *
 * 프레임 안의 문서는 최종 출력과 같은 문자열이지만, 여기서 건드리는 것은 iframe
 * 의 살아 있는 DOM 과 iframe 자체의 높이뿐이다. 내보내는 HTML 에는 영향이 없다.
 */

/** 내용이 비었을 때도 프레임이 사라지지 않게. */
const MIN_HEIGHT = 80;

/** 관찰자를 프레임별로 하나만 유지한다. 프리뷰는 값 하나 만질 때마다 다시 그려진다. */
const observers = new WeakMap();

export function showPreview(frame, html) {
  release(frame);
  frame.addEventListener('load', () => fitToContent(frame), { once: true });
  frame.srcdoc = html;
}

function fitToContent(frame) {
  const doc = frame.contentDocument;
  if (!doc) return;

  /* 프레임 안쪽 스크롤바는 아예 끈다. 높이를 내용에 맞추더라도 폰트가 늦게
   * 오거나 소수점 높이가 반올림되는 순간 1~2px 이 남아 안쪽 스크롤바가 잠깐씩
   * 생긴다. 그러면 바깥 칸(.work-preview) 스크롤바와 두 줄로 겹쳐 보인다.
   * 높이는 아래 fit() 이 따라가므로 잘리는 내용은 없다. 내보내는 HTML 이 아니라
   * 프레임의 살아 있는 DOM 에만 붙인다. */
  const lock = doc.createElement('style');
  lock.textContent = 'html, body { overflow: hidden !important; }';
  (doc.head ?? doc.documentElement).append(lock);

  /* 높이는 body 의 박스에서 잰다. documentElement.scrollHeight 를 쓰면 안 된다.
   * 그건 '내용과 뷰포트 중 큰 값'이라서, 프레임을 한 번 키운 뒤에는 더 짧은
   * 내용이 들어와도 계속 뷰포트 높이가 나온다. 그러면 프레임이 줄어들지 못하고
   * 짧은 레이아웃 아래에 빈 칸이 남는다. body 높이는 내용만 따른다. */
  const fit = () => {
    const view = doc.defaultView;
    if (!doc.body || !view) return;

    const style = view.getComputedStyle(doc.body);
    const content = doc.body.getBoundingClientRect().height
      + (parseFloat(style.marginTop) || 0)
      + (parseFloat(style.marginBottom) || 0);
    if (!content) return;

    /* 프레임에 테두리가 있으면 안쪽 뷰포트가 그만큼 좁다. 내용 높이만 그대로
     * 주면 테두리 두께(위아래 1px씩)만큼 스크롤이 남는다. */
    const border = frame.offsetHeight - frame.clientHeight;
    const next = Math.max(MIN_HEIGHT, Math.ceil(content) + Math.max(0, border));
    // 1px 미만의 흔들림으로 높이를 다시 쓰면 관찰자가 또 깨어나 서로를 깨운다.
    if (Math.abs(parseFloat(frame.style.height) - next) < 1) return;
    frame.style.height = `${next}px`;
  };

  fit();
  doc.fonts?.ready.then(fit).catch(() => { /* 폰트를 못 받아도 높이는 맞춰야 한다 */ });

  /* body 를 관찰한다. 내용이 늘면 높이가, 창을 좁히면 너비가 바뀌어(글이 다시
   * 접히며 높이도 바뀐다) 둘 다 여기로 들어온다. 프레임 높이를 우리가 바꿔도
   * body 높이는 내용만 따르므로 서로 깨우는 순환이 생기지 않는다. */
  const observer = new ResizeObserver(fit);
  observer.observe(doc.body);
  observers.set(frame, observer);
}

/* 다시 그리기 전에 끊는다. 끊지 않으면 이전 문서의 요소를 붙잡은 관찰자가
 * 남아서, 프리뷰를 만진 횟수만큼 쌓인다. */
function release(frame) {
  observers.get(frame)?.disconnect();
  observers.delete(frame);
}
