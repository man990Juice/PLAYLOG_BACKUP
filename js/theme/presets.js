/* 레이아웃 / 컬러 팔레트 프리셋.
 *
 * 레이아웃 프리셋은 서식·간격과 함께 자기 기본 팔레트를 들고 있다.
 * 팔레트 프리셋을 'default' 로 두면 그 레이아웃의 기본 팔레트가 그대로 쓰이고,
 * 다른 팔레트를 고르면 서식·간격은 그대로 두고 색만 갈아끼운다.
 *
 * 코코포리아 쪽 수치는 채팅창 스크린샷 실측값이다(행 높이 71px, 아바타 40×40,
 * 구분선 1px #383838 on #282828, 말풍선 없음).
 */

export const LAYOUT_PRESETS = [
  {
    id: 'ccfolia',
    name: '코코포리아',
    description: '실측 기반. 말풍선 없이 구분선으로 나누는 채팅창 그대로',
    theme: {
      layout: {
        divider: 'line',
        tabBadge: 'right',
        scopes: {
          main:   { padding: [10, 14], gap: 0, avatar: { shape: 'rounded', size: 40, gap: 10 }, font: { name: 14, text: 15 } },
          others: { padding: [10, 14], gap: 0, avatar: { shape: 'rounded', size: 40, gap: 10 }, font: { name: 14, text: 15 } },
        },
      },
      typography: {
        title: { family: 'pretendard', size: 28 },
        name:  { family: 'pretendard' },
        text:  { family: 'pretendard' },
      },
      colors: {
        page:  { background: '#282828', text: '#e4e4e4' },
        title: '#f2f2f2',
        avatarStroke: { enabled: false, width: 2 },
        scopes: {
          main:   { background: 'transparent', divider: '#383838', name: '', text: '#ececec' },
          others: { background: '#232323',     divider: '#333333', name: '', text: '#9c9c9c' },
        },
      },
    },
  },
  {
    id: 'compact',
    name: 'Roll20',
    description: '이름을 대사와 한 줄에 두고 두상은 동그랗게. 기능 판정은 상자로 묶음',
    theme: {
      layout: {
        /* Roll20 로그를 그리려고 만든 레이아웃이라 묘사 서식 보존도 켜 둔다.
         * 다른 포맷에서는 이 값이 있어도 탈 줄이 없다(parser/roll20.js 전용). */
        preserveRoll20DescStyle: false,
        lineHeight: 1.7,
        divider: 'line',
        tabBadge: 'right',
        /* Roll20 채팅창이 `이름: 대사` 한 줄로 찍는 방식 그대로. */
        nameInline: true,
        /* 기능 판정(`CC<=`, `CC(±n)<=`)만 상자로 띄우고 `1d100 ＞ 15` 같은 단순
         * 굴림은 흐린 글씨로 남긴다. 단순 굴림까지 넣으면 상자가 너무 자주 나온다. */
        diceBox: 'check',
        scopes: {
          main:   { padding: [3, 10], gap: 0, avatar: { shape: 'circle', size: 28, gap: 9 }, font: { name: 13, text: 13 } },
          others: { padding: [3, 10], gap: 0, avatar: { shape: 'circle', size: 28, gap: 9 }, font: { name: 13, text: 13 } },
        },
      },
      typography: {
        title: { family: 'pretendard', size: 24 },
        name:  { family: 'pretendard' },
        text:  { family: 'pretendard' },
      },
      /* Roll20 채팅창 실측색. 본인 발언과 귓속말을 파란 판으로 구분하는 화면이라
       * 그 외 탭을 `#d3e5f5` 로 두고 주사위 상자도 같은 파랑 계열로 맞춘다. */
      colors: {
        page:  { background: '#f1f1f1', text: '#333333' },
        title: '#333333',
        avatarStroke: { enabled: false, width: 1 },
        diceBox: { border: '#b1d9fa', text: '#333333', background: '#d3e5f5' },
        scopes: {
          main:   { background: '#f1f1f1', divider: '#e1e1e1', name: '#333333', text: '#333333' },
          others: { background: '#d3e5f5', divider: '#e1e1e1', name: '#333333', text: '#333333' },
        },
      },
    },
  },
  {
    id: 'ebook',
    name: '이북',
    description: '두상 없이 글만. 넉넉한 줄 간격과 바탕체로 길게 읽기',
    theme: {
      layout: {
        /* 읽기용이라 줄 간격이 핵심이다. 1.6 은 채팅 로그 기준이고, 본문을
         * 쭉 읽으려면 1.85 쯤은 되어야 눈이 줄을 놓치지 않는다. */
        lineHeight: 1.85,
        /* 줄마다 선을 그으면 글이 표처럼 보인다. 대신 메시지 사이 여백(gap)으로
         * 나눈다. 종이책이 문단을 나누는 방식이다. */
        divider: 'none',
        tabBadge: 'right',
        // 판정 굴림만 상자로. 단순 굴림까지 상자면 읽는 흐름이 계속 끊긴다.
        diceBox: 'check',
        scopes: {
          /* main 은 종이 위에 그냥 얹으니 간격만으로 문단을 나눈다.
           *
           * others 의 gap 은 0 이어야 한다. 옅은 판을 깔아 두었는데 간격을 주면
           * 메시지마다 판이 따로 떨어져서, 선을 안 그었어도 판 경계가 칸처럼
           * 보인다. 0 으로 붙이면 이어지는 메시지들이 한 덩어리 판이 되고
           * 경계가 사라진다. 세로 여백이 줄 간격 역할을 한다.
           *
           * **가로 여백은 두 scope 가 같아야 한다.** 한때 others 에만 14px 을
           * 줬는데, 판에 숨 쉴 자리를 준다는 게 잡담만 한 단 들여쓴 꼴이 됐다.
           * 두상이 없는 레이아웃이라 글자 왼쪽 끝이 유일한 세로 기준선인데
           * 그게 탭마다 어긋나면, 판이 main 안에 들어앉은 것처럼 보인다.
           * 값을 같게 두면 제목·main·잡담의 왼쪽 열이 한 줄로 선다.
           * 다른 레이아웃 셋도 전부 두 scope 가 같다. */
          /* 이름과 대사는 같은 크기다. 두상이 없어 가를 단서가 크기밖에 없어서 한때
           * 이름을 4px 줄여 놨는데, 그 차이가 눈에 걸린다. 이름은 굵기(600)와
           * 색으로만 구분한다 — Roll20 과 같은 방식이다.
           *
           * 두상 크기는 0 이 아니라 제대로 된 값을 넣어 둔다. mode 로 칸을 감추고
           * 있을 뿐이라, Theme edit 에서 두상을 '보이기' 로 되돌리면 이 값으로
           * 두상이 나와야 한다. 0 으로 두면 되돌려도 아무것도 안 나와서, 프리셋이
           * 설정을 죽여 놓은 것처럼 보인다. */
          main:   { padding: [0, 14], gap: 8, avatar: { shape: 'circle', size: 34, gap: 12, mode: 'hide' }, font: { name: 14, text: 14 } },
          others: { padding: [1, 14], gap: 0, avatar: { shape: 'circle', size: 30, gap: 10, mode: 'hide' }, font: { name: 13, text: 13 } },
        },
      },
      typography: {
        // 이름과 대사는 언제나 같은 폰트다. 이름은 크기와 색으로 구분한다.
        title: { family: 'gowun-batang', size: 32 },
        name:  { family: 'gowun-batang' },
        text:  { family: 'gowun-batang' },
      },
      colors: {
        page:  { background: '#fbfaf7', text: '#2f2b26' },
        title: '#221f1b',
        avatarStroke: { enabled: false, width: 1 },
        scopes: {
          // main 은 배경 없이 종이 위에 그냥 얹고, 그 외 탭만 옅은 판을 깐다.
          main:   { background: 'transparent', divider: '#e8e4dc', name: '', text: '#2a2620' },
          others: { background: '#f4f1ea',     divider: '#e5e0d6', name: '', text: '#6d675d' },
        },
      },
    },
  },
];

export const PALETTE_PRESETS = [
  {
    id: 'default',
    name: '레이아웃 기본',
    description: '고른 레이아웃에 들어 있는 색을 그대로 씁니다',
    colors: null,
  },
  {
    id: 'ccfolia-dark',
    name: '코코포리아 다크',
    description: '실측 채팅창 색',
    colors: {
      page:  { background: '#282828', text: '#e4e4e4' },
      title: '#f2f2f2',
      scopes: {
        main:   { background: 'transparent', divider: '#383838', text: '#ececec' },
        others: { background: '#232323',     divider: '#333333', text: '#9c9c9c' },
      },
    },
  },
  {
    id: 'paper',
    name: '페이퍼',
    description: '크림 종이와 잉크 갈색',
    colors: {
      page:  { background: '#faf7f0', text: '#3b342c' },
      title: '#2c261f',
      scopes: {
        main:   { background: 'transparent', divider: '#e6ddcd', text: '#2e2822' },
        others: { background: '#f4efe4',     divider: '#e2d8c6', text: '#7d7361' },
      },
    },
  },
  {
    id: 'daylight',
    name: '데이라이트',
    description: '흰 배경에 옅은 회색 대비',
    colors: {
      page:  { background: '#ffffff', text: '#2f3136' },
      title: '#1c1e21',
      scopes: {
        main:   { background: '#ffffff', divider: '#eceef1', text: '#1c1e21' },
        others: { background: '#f5f6f8', divider: '#e5e7eb', text: '#6b7280' },
      },
    },
  },
  /* Roll20 레이아웃이 들고 있는 기본색과 같은 값이다. 레이아웃을 바꿔 가며 이
   * 색만 쓰고 싶을 때가 있어서 팔레트로도 뽑아 둔다. 두 곳이 같은 색을 적어 두는
   * 셈이지만, 팔레트는 색만 갈아끼우고 레이아웃은 서식까지 함께 바꾸는 별개의
   * 선택이므로 한쪽을 다른 쪽에서 끌어다 쓰지 않는다. */
  {
    id: 'roll20-white',
    name: 'Roll20 화이트',
    description: 'Roll20 채팅창의 밝은 회색과 파란 판',
    colors: {
      page:  { background: '#f1f1f1', text: '#333333' },
      title: '#333333',
      diceBox: { border: '#b1d9fa', text: '#333333', background: '#d3e5f5' },
      scopes: {
        main:   { background: '#f1f1f1', divider: '#e1e1e1', name: '#333333', text: '#333333' },
        others: { background: '#d3e5f5', divider: '#bfdaf3', name: '#333333', text: '#333333' },
      },
    },
  },
];

/* 레이아웃 + 팔레트 → 테마 한 벌.
 * 팔레트는 색만 덮어쓰고 서식·간격은 레이아웃 것을 그대로 둔다. */
export function composeTheme(layoutId, paletteId) {
  const layout = LAYOUT_PRESETS.find((p) => p.id === layoutId) ?? LAYOUT_PRESETS[0];
  const palette = PALETTE_PRESETS.find((p) => p.id === paletteId);

  const theme = structuredClone(layout.theme);
  theme.name = palette && palette.colors ? `${layout.name} · ${palette.name}` : layout.name;

  if (!palette?.colors) return theme;

  theme.colors = {
    ...theme.colors,
    ...palette.colors,
    // 두상 테두리는 색이 아니라 레이아웃 성격이라 팔레트가 건드리지 않는다.
    avatarStroke: theme.colors.avatarStroke,
    scopes: {
      main:   { ...theme.colors.scopes.main,   ...palette.colors.scopes.main },
      others: { ...theme.colors.scopes.others, ...palette.colors.scopes.others },
    },
  };

  return theme;
}
