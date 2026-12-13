# 소설 서재

《반지하검사의 아르카디아》와 《강화의 신은 웃지 않는다》를 읽는 공개 소설 홈페이지입니다.

## 바로 읽기

GitHub Pages 링크에서 작품을 골라 읽을 수 있습니다. 읽기 위치와 설정은 각 독자의 브라우저에 저장됩니다.

## 구조

- `index.html` — 홈페이지 화면(타이틀·OG 기본값)
- `styles.css` — 디자인(밝게·세피아·어둡게 3테마, 44px 터치 타깃)
- `app.js` — 목차, 검색, 읽기 위치 저장, 스와이프, 설정, 화별 타이틀·OG 갱신
- `sw.js` — 서비스 워커(앱 셸·방문한 권 캐시로 오프라인 재열람)
- `manifest.webmanifest`, `icon.svg` — 홈 화면 설치(PWA) 정보
- `data/works.json` — 작품 메타데이터(장르·태그·완결·갱신일·표지)와 권·화 제목 목록
- `data/arcadia/vol-*.json` — 아르카디아 권별 원고
- `data/enhancement/vol-*.json` — 강화의 신 권별 원고

## 수정 방법

1. 원고 수정은 해당 권 JSON 파일에서 화의 `title` 또는 `body`를 고칩니다.
2. 화를 추가하면 `data/works.json`의 해당 권 `chapters` 목록에도 번호와 제목을 추가합니다.
3. 메타데이터(장르·태그·완결 여부·갱신일)는 `data/works.json`의 해당 작품 필드에서 고칩니다.
4. 화면 수정은 `index.html`, `styles.css`, `app.js`를 고칩니다.
5. `sw.js`·`styles.css`·`app.js`를 고치면 `index.html`의 `?v=` 값과 `sw.js`의 `VERSION`을 함께 올려 옛 캐시를 무효화합니다.
6. 커밋 후 GitHub Pages가 자동으로 최신본을 보여 줍니다.

비밀값과 개인정보는 이 저장소에 넣지 않습니다.
