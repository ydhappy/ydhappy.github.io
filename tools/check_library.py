#!/usr/bin/env python3
"""소설 서재(novel-library) 정합 검사.

- data/works.json 목차(권·화 번호·제목·총화) ↔ data/<작품>/vol-*.json
- 원고 JSON 본문 ↔ 정적 화면 works/<작품>/<화>.html 본문(문단 단위, `<br>`·엔티티 정규화)
- 작품 소개 목차 works/<작품>/index.html 의 링크·제목 ↔ works.json
- sitemap.xml 수록 URL ↔ 실제 파일(화별 페이지·소개 페이지·첫 페이지)
- HTML 내부 링크(href·src) 대상 파일 존재
- 작품 표지: works.json cover.image 파일 존재, 작품 소개·화별 페이지 og:image 지정(작품별 같은 표지)

사용:
    python3 tools/check_library.py
    python3 tools/check_library.py --root <저장소 루트>
종료 코드: 0 통과, 1 불일치, 2 입력 오류.
"""
from __future__ import annotations

import argparse
import html
import json
import pathlib
import re
import sys


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def json_paragraphs(body: str) -> list[str]:
    out = []
    for raw in re.split(r"\n{2,}", body.strip("\n")):
        p = raw.strip("\n")
        if p.strip():
            out.append(norm_ws(p))
    return out


def tag_text(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    return html.unescape(s)


def page_paragraphs(page: str) -> list[str] | None:
    if '<p class="meta">' in page:
        m = re.search(r'(<p class="meta">[^<]*</p>\n?)(.*?)(\n?<nav>)', page, re.S)
        if not m:
            return None
        area = m.group(2)
    else:
        m = re.search(r"<main>(.*?)</main>", page, re.S)
        if not m:
            return None
        area = re.sub(r"^<h1>.*?</h1>", "", m.group(1), count=1, flags=re.S)
    ps = re.findall(r'<p(?: class="[^"]*")?>(.*?)</p>', area, re.S)
    return [norm_ws(tag_text(p)) for p in ps if norm_ws(tag_text(p))]


def load_chapters(data: pathlib.Path, slug: str) -> list[dict]:
    chapters: list[dict] = []
    for f in sorted((data / slug).glob("vol-*.json")):
        chapters.extend(json.loads(f.read_text(encoding="utf-8")))
    chapters.sort(key=lambda c: c["number"])
    return chapters


def check(root: pathlib.Path) -> list[str]:
    nl = root / "novel-library"
    data = nl / "data"
    works_path = data / "works.json"
    if not works_path.is_file():
        raise FileNotFoundError(works_path)
    works = json.loads(works_path.read_text(encoding="utf-8"))
    errors: list[str] = []
    seen_slugs: set[str] = set()

    for meta in works:
        slug = meta.get("slug", "")
        if slug in seen_slugs:
            errors.append(f"{slug}: works.json slug 중복")
        seen_slugs.add(slug)
        # RUNBOOK 배포 전 체크리스트: works.json 필수 메타 필드
        for key in ("slug", "title", "total", "volumes", "intro", "genre", "tags", "status", "updated", "cover"):
            if not meta.get(key):
                errors.append(f"{slug}: works.json 필수 필드 '{key}' 누락")
        if meta.get("updated") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(meta["updated"])):
            errors.append(f"{slug}: updated 형식이 YYYY-MM-DD가 아님: {meta['updated']!r}")
        cov = meta.get("cover") if isinstance(meta.get("cover"), dict) else {}
        cov_img = cov.get("image")
        if cov_img and not (nl / cov_img).is_file():
            errors.append(f"{slug}: works.json cover.image 파일 없음: {cov_img}")
        og_image = f'<meta property="og:image" content="https://ydhappy.github.io/novel-library/{cov_img}">' if cov_img else None
        chapters = load_chapters(data, slug)
        toc: list[tuple[int, str]] = []
        for vol in meta.get("volumes", []):
            for ch in vol.get("chapters", []):
                toc.append((ch["number"], ch["title"]))
        if len(chapters) != meta.get("total"):
            errors.append(f"{slug}: 화 수 {len(chapters)} ≠ total {meta.get('total')}")
        if len(toc) != len(chapters):
            errors.append(f"{slug}: 목차 항목 {len(toc)} ≠ 원고 화 수 {len(chapters)}")
        by_num = {c["number"]: c for c in chapters}
        for n, title in toc:
            ch = by_num.get(n)
            if ch is None:
                errors.append(f"{slug}: 목차 {n}화가 원고에 없음")
            elif ch["title"] != title:
                errors.append(f"{slug}: {n}화 제목 불일치 · 목차 '{title}' / 원고 '{ch['title']}'")
        if sorted(by_num) != list(range(1, len(chapters) + 1)):
            errors.append(f"{slug}: 화 번호가 1..{len(chapters)} 연속이 아님")

        # 작품 소개 목차 페이지
        idx = nl / "works" / slug / "index.html"
        if not idx.is_file():
            errors.append(f"{slug}: works/{slug}/index.html 없음")
        else:
            text = idx.read_text(encoding="utf-8")
            links = dict(re.findall(r'<li><a href="(\d+)\.html">(.*?)</a></li>', text))
            single = not links
            if single:
                # 단편 소개 페이지는 목록 대신 '단편 읽기' 링크 하나만 둔다.
                links = dict(re.findall(r'<a href="(\d+)\.html">(.*?)</a>', text))
            for c in chapters:
                label = links.get(str(c["number"]))
                if label is None:
                    errors.append(f"{slug}: 목차 페이지에 {c['number']}화 링크 없음")
                    continue
                if single:
                    continue
                plain = html.unescape(re.sub(r"^\d+화\.\s*", "", label))
                if plain != c["title"]:
                    errors.append(f"{slug}: 목차 페이지 {c['number']}화 제목 '{plain}' ≠ '{c['title']}'")
            if og_image and og_image not in text:
                errors.append(f"{slug}: 작품 소개 페이지 og:image 누락/불일치({cov_img})")

        # 화별 정적 페이지
        for c in chapters:
            n = c["number"]
            p = nl / "works" / slug / f"{n}.html"
            if not p.is_file():
                errors.append(f"{slug}: works/{slug}/{n}.html 없음")
                continue
            page = p.read_text(encoding="utf-8")
            want = json_paragraphs(c["body"])
            got = page_paragraphs(page)
            if got is None:
                errors.append(f"{slug}: {n}.html 본문 영역 형식 인식 실패")
            elif got != want:
                errors.append(f"{slug}: {n}화 정적 페이지 본문이 JSON과 다름(문단 {len(got)} vs {len(want)})")
            esc_title = html.escape(c["title"], quote=False)
            if esc_title not in html.unescape(page):
                errors.append(f"{slug}: {n}화 정적 페이지에 제목 '{c['title']}' 없음")
            m = re.search(r'<meta name="description" content="([^"]*)">', page)
            if not m or not m.group(1).strip():
                errors.append(f"{slug}: {n}화 정적 페이지 description 비어 있음")
            for tag in ('<link rel="canonical"', 'property="og:title"', 'property="og:description"',
                        'property="og:url"', 'property="og:image"', 'name="twitter:card"'):
                if tag not in page:
                    errors.append(f"{slug}: {n}화 정적 페이지 공유 메타 누락({tag})")
            if og_image and og_image not in page:
                errors.append(f"{slug}: {n}화 정적 페이지 og:image 불일치({cov_img})")
            cm = re.search(r'<link rel="canonical" href="([^"]+)"', page)
            om = re.search(r'<meta property="og:url" content="([^"]+)"', page)
            if cm and om and cm.group(1) != om.group(1):
                errors.append(f"{slug}: {n}화 canonical≠og:url")

    # sitemap
    sm = nl / "sitemap.xml"
    if not sm.is_file():
        errors.append("sitemap.xml 없음")
    else:
        base = "https://ydhappy.github.io/novel-library/"
        locs = re.findall(r"<loc>(.*?)</loc>", sm.read_text(encoding="utf-8"))
        expected = {base} | {f"{base}works/{m['slug']}/" for m in works}
        for m in works:
            expected |= {f"{base}works/{m['slug']}/{c['number']}.html" for c in load_chapters(data, m["slug"])}
        got = set(locs)
        if len(locs) != len(got):
            errors.append("sitemap.xml URL 중복")
        for u in sorted(expected - got):
            errors.append(f"sitemap.xml 누락: {u}")
        for u in sorted(got - expected):
            errors.append(f"sitemap.xml 추가 URL: {u}")

    # 서재 첫 페이지 og:image 대상
    home = nl / "index.html"
    if not home.is_file():
        errors.append("novel-library/index.html 없음")
    else:
        ht = home.read_text(encoding="utf-8")
        m = re.search(r'<meta property="og:image" content="https://ydhappy\.github\.io/novel-library/([^"]+)">', ht)
        if not m:
            errors.append("novel-library/index.html: og:image 누락")
        elif not (nl / m.group(1)).is_file():
            errors.append(f"novel-library/index.html: og:image 대상 파일 없음: {m.group(1)}")

    # 내부 링크
    for f in sorted(nl.rglob("*.html")):
        text = f.read_text(encoding="utf-8")
        for m in re.finditer(r'(?:href|src)="([^"]+)"', text):
            u = m.group(1)
            if u.startswith(("http://", "https://", "#", "mailto:", "data:", "tel:")):
                continue
            target = u.split("#", 1)[0].split("?", 1)[0]
            if not target:
                continue
            path = (f.parent / target).resolve()
            if not path.exists():
                errors.append(f"깨진 내부 링크: {f.relative_to(nl)} → {u}")
    return errors


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=None, help="저장소 루트(기본: 이 파일의 상위 폴더)")
    ap.add_argument("--max-print", type=int, default=30)
    args = ap.parse_args(argv)
    root = pathlib.Path(args.root).resolve() if args.root else pathlib.Path(__file__).resolve().parents[1]
    try:
        errors = check(root)
    except (OSError, ValueError, KeyError) as exc:
        print(f"검사 오류: {exc}", file=sys.stderr)
        return 2
    if errors:
        print(f"실패: 불일치 {len(errors)}건")
        for e in errors[: args.max_print]:
            print("  -", e)
        return 1
    nl = root / "novel-library"
    works = json.loads((nl / "data/works.json").read_text(encoding="utf-8"))
    total = sum(m.get("total", 0) for m in works)
    print(f"통과: 작품 {len(works)}개 · {total}화 · 정적 페이지·목차·sitemap·링크 일치")
    return 0


if __name__ == "__main__":
    sys.exit(main())
