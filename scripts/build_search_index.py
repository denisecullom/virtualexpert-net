#!/usr/bin/env python3
"""Build blog/search-index.json for the search box on /blog.

Netlify runs this on every deploy (see netlify.toml), so new articles become
searchable automatically. You can also run it locally:

    python3 scripts/build_search_index.py

For each article in /blog it stores the URL, title, description, date, the
section headings and a compact list of the distinct words in the article body.
The search box (blog-search.js) loads this file the first time someone types.
"""
import glob
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://virtualexpert.net"

STOP = set("""
a about above after again against all also am an and any are as at be because been
before being below between both but by can could did do does doing down during each
few for from further had has have having he her here hers herself him himself his how
i if in into is it its itself just let me more most my myself no nor not now of off on
once only or other our ours ourselves out over own same she should so some such than
that the their theirs them themselves then there these they this those through to too
under until up very was we were what when where which while who whom why will with
would you your yours yourself yourselves one two get got make makes made way ways
use used using it's you're they're that's don't can't i'm i've you'll we'll
""".split())


def text(fragment):
    fragment = re.sub(r"<(script|style)\b.*?</\1>", " ", fragment, flags=re.S | re.I)
    fragment = re.sub(r"<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", html.unescape(fragment)).strip()


def first(pattern, src, default=""):
    m = re.search(pattern, src, re.S | re.I)
    return text(m.group(1)) if m else default


def article(path):
    with open(path, encoding="utf-8") as f:
        src = f.read()
    canon = re.search(r'<link\s+rel="canonical"\s+href="([^"]+)"', src, re.I)
    url = canon.group(1) if canon else "/blog/" + os.path.basename(path)[:-5]
    if url.startswith(SITE):
        url = url[len(SITE):]
    body = re.search(r"<article\b.*?</article>", src, re.S | re.I)
    body = body.group(0) if body else src
    # Leave out the related-articles box and the sales box at the end.
    body = re.sub(r"<!-- related:start -->.*?<!-- related:end -->", " ", body, flags=re.S)
    body = re.sub(r'<div class="card article-cta">.*?</div>\s*</div>', " ", body, flags=re.S)
    headings = [text(h) for h in re.findall(r"<h[23][^>]*>(.*?)</h[23]>", body, re.S | re.I)]
    headings = [h for h in headings if h and h.lower() != "frequently asked questions"]
    words = []
    seen = set()
    for w in re.findall(r"[a-z0-9][a-z0-9'\-]*[a-z0-9]", text(body).lower()):
        w = w.replace("’", "'")
        if len(w) < 3 or w in STOP or w in seen:
            continue
        seen.add(w)
        words.append(w)
    return {
        "url": url,
        "title": first(r"<h1[^>]*>(.*?)</h1>", src),
        "description": html.unescape(first(r'<meta\s+name="description"\s+content="([^"]*)"', src)),
        "date": (re.search(r'"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})', src) or [None, ""])[1],
        "headings": headings,
        "words": " ".join(words),
    }


def main():
    files = sorted(glob.glob(os.path.join(ROOT, "blog", "*.html")))
    items = []
    for path in files:
        if os.path.basename(path) == "index.html":
            continue
        with open(path, encoding="utf-8") as f:
            if re.search(r'<meta\s+name="robots"\s+content="[^"]*noindex', f.read(), re.I):
                continue
        items.append(article(path))
    items.sort(key=lambda a: a["date"], reverse=True)
    out = os.path.join(ROOT, "blog", "search-index.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
    print(f"blog/search-index.json: {len(items)} articles, {os.path.getsize(out) // 1024} KB")


if __name__ == "__main__":
    sys.exit(main())
