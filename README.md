# ydhappy.github.io

루트 주소(`https://ydhappy.github.io/`)는 공식 소설 서재 `novel-library/`로 이동합니다. `starboard.html`은 사이드 보존 페이지이고, 아래 문서는 Starboard 탐색 사이트에 대한 설명입니다.

## 소설 서재

`novel-library/`에는 다섯 작품 827화(《반지하검사의 아르카디아》·《강화의 신은 웃지 않는다》·《천 년 뒤의 룸메이트》·《없는 물건 구합니다》·《목성에서 연락 오면》)를 싣습니다. 원고 JSON·정적 페이지·목차·sitemap·내부 링크 일치는 `python3 tools/check_library.py`로 검사합니다. 자세한 구조와 수정 방법은 [novel-library/README.md](novel-library/README.md)에 있습니다.

---

# Starboard — ydhappy.github.io

GitHub 공개 저장소를 별(star) 개수 순으로 보여주는 반응형 탐색 사이트입니다.

## 실행

`index.html`을 브라우저에서 열거나 정적 웹 서버로 제공하면 됩니다. 빌드 도구나 패키지 설치는 필요하지 않습니다.

## AI 에이전트용 정적 카탈로그

JavaScript를 실행하지 않아도(또는 GitHub API 한도에 걸려도) 사이트 구조와 대표 저장소를 읽을 수 있게 두 개의 정적 파일을 둡니다.

| 파일 | 주소 | 내용 |
|---|---|---|
| `llms.txt` | <https://ydhappy.github.io/llms.txt> | 사람·LLM이 바로 읽는 Markdown 카탈로그. 카테고리 트리, GitHub 검색 쿼리, 대표 저장소(별 수·용도·URL) |
| `catalog.json` | <https://ydhappy.github.io/catalog.json> | 같은 내용을 담은 기계용 JSON. `sections` → 카테고리 → `repos`(full_name 목록) + `repositories`(상세) + `github_search_api` |

- `catalog.json`, `llms.txt`, `index.html`의 정적 폴백 카드에 들어 있는 모든 저장소는 `gh api repos/{owner}/{repo}`로 실존 여부·설명·별 수·라이선스를 직접 확인한 것만 넣었습니다(보관된 저장소 제외). 별 수는 갱신 시점의 스냅샷입니다.
- `index.html`은 `<link rel="alternate">`로 두 파일을 가리키고, 각 섹션 그리드에 대표 6개 카드를 정적으로 심어 둡니다. JS가 GitHub API를 불러오면 실시간 목록으로 바뀌고, API 호출이 실패하면 오류 카드와 함께 정적 카드가 다시 표시됩니다.
- 카탈로그 갱신은 위 두 파일과 `index.html`의 정적 카드를 함께 고친 뒤, 저장소 표를 다시 `gh api`로 확인하는 순서로 합니다.

## 데이터

- GitHub Search API에서 공개 저장소를 실시간으로 조회합니다.
- 기본 정렬은 별 개수 내림차순이며, 언어 필터와 키워드 검색을 지원합니다.
- 저장소 유형과 설명, 언어, 별, 포크, 마지막 업데이트 날짜를 카드에 표시합니다.
- 카드에서 요청할 때 GitHub README의 저장소 설명, 개요, 주요 기능, 사용 방법을 추출해 핵심 내용을 보여줍니다. 요약 항목은 저장소 원문 언어 그대로 표시합니다.
- 사이트에는 자체 번역 기능을 두지 않습니다. 다른 언어로 읽고 싶을 때는 Chrome·Edge·Safari의 페이지 번역 기능을 쓰면 됩니다. 문서는 `<html lang="ko">`로 한국어임을 알리고, 번역을 막는 `translate="no"`·`.notranslate` 속성은 쓰지 않습니다.
- 컨텍스트·프롬프트 압축, 프롬프트 캐시, LLM 비용 추적, 토큰 최적화에 더해 모델 라우팅, LLM 서빙·배치, 로컬 추론 저장소를 별 순으로 따로 탐색할 수 있습니다.
- 세 줄 카테고리 버튼을 열어 이미지 제작, 영상 제작, 음악 기반 영상(음악 생성 포함), 쇼츠 제작을 대분류로 선택하고 중분류·소분류로 좁혀 검색할 수 있습니다. 상업적 이용과 모델 가중치는 각 프로젝트의 라이선스를 확인해야 합니다.
- 에이전트 실무 도구함에서 문서·오피스, OCR·PDF, 리서치, 웹 크롤링, 브라우저·앱 자동화, 에이전트 스킬, 데이터·RAG 저장소를 별 순으로 탐색할 수 있습니다.
- GitHub 검색 API의 익명 요청 한도 및 한 검색의 최대 1,000개 결과 제한을 안내합니다.
