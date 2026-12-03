#!/usr/bin/env python3
"""Search-engine tidy-up for blog articles. Safe to run any number of times.

Netlify runs this on every deploy (before build_sitemap.py), so articles that
the daily publishing task adds get the same treatment automatically. You can
also run it locally and commit the result:

    python3 scripts/seo_build.py

What it does to each /blog/<slug>.html article:
1. <title>: drops the " | VirtualExpert.net" suffix when the title would be
   longer than 65 characters, so Google shows the words that matter instead of
   cutting them off.
2. <meta name="description">: if longer than 160 characters, keeps only the
   whole sentences that fit (never cuts mid-sentence; leaves it alone if the
   first sentence alone is too long).
3. Adds a "Related articles" box (4 links) near the end of the article, picked
   by topic overlap, so every article links to others and new articles get
   links from older ones. The box sits between <!-- related:start --> and
   <!-- related:end --> markers and is rebuilt each run.
"""
import glob
import html
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUFFIX = " | VirtualExpert.net"
MAX_TITLE = 65
MAX_DESC = 160
N_RELATED = 4

STOP = set("""a an and are as at be by can do does for from get how i in into is it its
make of on or should that the their them they this to up use uses using what when
which who why will with without you your yours va vas virtual assistant assistants
ai client clients s x27 one""".split())

TITLE_RE = re.compile(r"<title>(.*?)</title>", re.S)
DESC_RE = re.compile(r'(<meta name="description" content=")([^"]*)(">)')
H1_RE = re.compile(r"<h1>(.*?)</h1>", re.S)
RELATED_RE = re.compile(r"\n        <!-- related:start -->.*?<!-- related:end -->", re.S)
OGDESC_RE = re.compile(r'<meta property="og:description" content="([^"]*)"')


def words(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text)).lower()
    return {w for w in re.findall(r"[a-z]+", text) if w not in STOP and len(w) > 2}


def trim_desc(desc):
    if len(desc) <= MAX_DESC:
        return desc
    parts = re.split(r"(?<=[.?!])\s+", desc)
    out = ""
    for p in parts:
        cand = (out + " " + p).strip()
        if len(cand) > MAX_DESC:
            break
        out = cand
    return out or desc


def load():
    arts = []
    for path in sorted(glob.glob(os.path.join(ROOT, "blog", "*.html"))):
        if path.endswith("index.html"):
            continue
        src = open(path, encoding="utf-8").read()
        slug = os.path.basename(path)[:-5]
        t = TITLE_RE.search(src)
        d = DESC_RE.search(src)
        h1 = H1_RE.search(src)
        title = t.group(1).strip() if t else slug
        # og:description is never trimmed, so picks stay the same run to run.
        og = OGDESC_RE.search(src)
        desc = og.group(1) if og else (d.group(2) if d else "")
        heading = h1.group(1).strip() if h1 else title
        # The slug and title say what the article is about; weight them double.
        key = words(slug.replace("-", " ")) | words(title)
        arts.append({
            "path": path, "slug": slug, "src": src, "heading": heading,
            "key": key, "all": key | words(desc),
        })
    return arts


def related_for(a, arts):
    scored = []
    for b in arts:
        if b is a:
            continue
        score = 2 * len(a["key"] & b["key"]) + len(a["all"] & b["all"])
        scored.append((score, b["slug"], b))
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [b for _, _, b in scored[:N_RELATED]]


def related_html(items):
    lis = "\n".join(
        f'            <li><a href="/blog/{b["slug"]}">{b["heading"]}</a></li>' for b in items
    )
    return (
        "\n        <!-- related:start -->\n"
        '        <nav class="card related-articles" aria-label="Related articles" style="margin-top:32px">\n'
        '          <p class="eyebrow">Related articles</p>\n'
        '          <ul style="margin:8px 0 0;padding-left:20px">\n'
        f"{lis}\n"
        "          </ul>\n"
        '          <p style="margin-top:12px"><a href="/blog">See all articles &rarr;</a></p>\n'
        "        </nav>\n"
        "        <!-- related:end -->"
    )


def main():
    arts = load()
    changed = 0
    for a in arts:
        src = a["src"]
        new = src

        t = TITLE_RE.search(new)
        if t:
            title = t.group(1).strip()
            if title.endswith(SUFFIX) and len(html.unescape(title)) > MAX_TITLE:
                new = new.replace(t.group(0), f"<title>{title[: -len(SUFFIX)]}</title>", 1)

        d = DESC_RE.search(new)
        if d:
            short = trim_desc(d.group(2))
            if short != d.group(2):
                new = new[: d.start()] + d.group(1) + short + d.group(3) + new[d.end():]

        new = RELATED_RE.sub("", new)
        block = related_html(related_for(a, arts))
        # Put the box at the end of the article body, just before </article>.
        m = re.search(r"\n(\s*)</div>\s*\n\s*</article>", new)
        if m:
            new = new[: m.start()] + block + new[m.start():]

        if new != src:
            open(a["path"], "w", encoding="utf-8").write(new)
            changed += 1
    print(f"seo_build: {len(arts)} articles checked, {changed} updated")


if __name__ == "__main__":
    main()
