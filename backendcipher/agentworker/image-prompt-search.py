#!/usr/bin/env python3
"""Search the local image prompt library (JSON). Stdlib only."""
import json, os, re, sys, math

LIB_PATH = os.environ.get("PROMPT_LIBRARY_PATH") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "image-prompt-library.json")
ASCII_RE = re.compile(r"[a-z0-9]+")
CJK_RE = re.compile(r"[\u3400-\u9fff]+")
STOP = set("的 了 和 与 及 在 是 我 你 他 她 它 们 一个 一张 一幅 画 生成 图片 图像 风格 效果 可以 请 把 将 为 用 到 中 上 下 里 这 那 个 张 幅 需要 要求 想要 一下 来 吗 呢 吧 啊 the a an and or of to in on for with by from as at is are be this that my your our".split())

def tokenize(text):
    t = (text or "").lower()
    tokens = []
    for w in ASCII_RE.findall(t):
        if len(w) >= 2 and w not in STOP:
            tokens.append(w)
    for seg in CJK_RE.findall(t):
        if len(seg) == 1:
            if seg not in STOP: tokens.append(seg)
            continue
        for i in range(len(seg) - 1):
            bg = seg[i:i+2]
            if bg not in STOP: tokens.append(bg)
    return tokens

def build_index(items):
    docs = []
    for item in items:
        title = item.get("title") or ""
        tags = item.get("tags") or []
        desc = item.get("description") or ""
        prompt = item.get("prompt") or ""
        fields = [
            (tokenize(title), 5.0),
            (tokenize(" ".join(tags)), 4.0),
            (tokenize(desc), 2.0),
            (tokenize(prompt), 1.0),
        ]
        tf = {}
        for toks, weight in fields:
            for tok in toks:
                tf[tok] = tf.get(tok, 0.0) + weight
        docs.append(tf)
    n = len(docs)
    df = {}
    for tf in docs:
        for tok in tf:
            df[tok] = df.get(tok, 0) + 1
    idf = {tok: math.log((n + 1.0) / (c + 1.0)) + 1.0 for tok, c in df.items()}
    return docs, idf

def search(items, query, limit=8):
    docs, idf = build_index(items)
    q = {}
    for tok in tokenize(query):
        q[tok] = q.get(tok, 0) + 1
    scored = []
    for idx, tf in enumerate(docs):
        score = 0.0
        for tok, qc in q.items():
            if tok in tf:
                score += (1.0 + math.log(1.0 + tf[tok])) * idf.get(tok, 1.0) * (1.0 + 0.2 * (qc - 1))
        if score > 0:
            scored.append((score, idx))
    scored.sort(key=lambda x: -x[0])
    return [(s, items[i]) for s, i in scored[:limit]]

def main():
    args = sys.argv[1:]
    if not args:
        print("usage: search_prompts.py <query> [--limit N] | --id <prompt-id>")
        return 2
    if args[0] == "--id":
        pid = args[1] if len(args) > 1 else ""
        data = json.load(open(LIB_PATH, encoding="utf-8"))
        for it in data.get("items") or []:
            if it.get("id") == pid:
                print(json.dumps(it, ensure_ascii=False, indent=2))
                return 0
        print("not found", pid)
        return 1
    limit = 8
    query_parts = []
    i = 0
    while i < len(args):
        if args[i] == "--limit" and i + 1 < len(args):
            limit = max(1, min(30, int(args[i+1])))
            i += 2
        else:
            query_parts.append(args[i]); i += 1
    query = " ".join(query_parts).strip()
    if not query:
        print("empty query")
        return 2
    data = json.load(open(LIB_PATH, encoding="utf-8"))
    items = data.get("items") or []
    results = search(items, query, limit)
    if not results:
        print("[]")
        return 0
    out = []
    for score, it in results:
        out.append({
            "id": it.get("id"),
            "score": round(score, 3),
            "title": it.get("title"),
            "tags": it.get("tags"),
            "sourceName": it.get("sourceName"),
            "imageMode": it.get("imageMode"),
            "referenceImageUrls": it.get("referenceImageUrls") or [],
            "prompt": (it.get("prompt") or "")[:2500],
        })
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
