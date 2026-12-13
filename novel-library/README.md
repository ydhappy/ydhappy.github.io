# 소설 서재

《반지하검사의 아르카디아》와 《강화의 신은 웃지 않는다》를 읽는 공개 소설 홈페이지입니다.

## 바로 읽기

GitHub Pages 링크에서 작품을 골라 읽을 수 있습니다. 읽기 위치와 설정은 각 독자의 브라우저에 저장됩니다.

## 구조

- `index.html` — 홈페이지 화면
- `styles.css` — 디자인
- `app.js` — 목차, 검색, 읽기 위치 저장, 스와이프, 설정
- `data/works.json` — 작품·권·화 제목 목록
- `data/arcadia/vol-*.json` — 아르카디아 권별 원고
- `data/enhancement/vol-*.json` — 강화의 신 권별 원고

## 수정 방법

1. 원고 수정은 해당 권 JSON 파일에서 화의 `title` 또는 `body`를 고칩니다.
2. 화를 추가하면 `data/works.json`의 해당 권 `chapters` 목록에도 번호와 제목을 추가합니다.
3. 화면 수정은 `index.html`, `styles.css`, `app.js`를 고칩니다.
4. 커밋 후 GitHub Pages가 자동으로 최신본을 보여 줍니다.

비밀값과 개인정보는 이 저장소에 넣지 않습니다.
