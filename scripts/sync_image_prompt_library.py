#!/usr/bin/env python3
"""Sync the image prompt library from the public AIsenyu prompt-center API.

Usage:
    python3 scripts/sync_image_prompt_library.py [output_path]

Default output: backendcipher/image-prompt-library.json (runtime data, gitignored).
Only stdlib is required. The endpoint is public; no account credentials are used.
"""
import json
import os
import sys
import tempfile
import time
import urllib.request
import urllib.parse

DEFAULT_URL = "https://aisenyu.com/api/prompts"
DEFAULT_OUT = os.path.join("backendcipher", "image-prompt-library.json")


def is_gpt_image_source(source_id, source_name):
    text = f"{source_id or ''} {source_name or ''}".lower()
    return ("gpt-image" in text or "gpt image" in text) and "gpt4o" not in text and "banana" not in text


LOCAL_PROMPT_TEMPLATES = [
    {
        "id": "local-dangzheng:1",
        "title": "新时代党政风主视觉海报（用户参考图）",
        "prompt": "参考多张参考图的新时代党政风/主旋律商业主视觉海报，以用户指定主题与文案为核心：文字内容只用用户给的文案（作为主标题逐字准确呈现），参考图只示范苍劲毛体/书法大字、飞白笔触、金箔/红金材质与排版风格；不要自动添加副标题、导语、落款、角标、印章或额外小字，也不要照搬参考图中的原有文字/口号（用户文案除外）。画面参考并重新融合参考图的山河/长城/江海/城市天际线/高铁/航天等时代意象、朝霞晨雾、金秋冷暖光影、群像与人物叙事、宏大纵深构图与中国红/鎏金/朝霞金橙配色；细节密度高、材质真实、光影层次丰富，文字逐字准确清晰无乱码；不要原样复制参考图画面。",
        "description": "用户提供的党政风海报参考图集合；包含书法标题、山河江海、城市发展、群像与红金主视觉等风格。",
        "tags": ["党政风", "新时代", "主旋律", "海报", "书法", "震撼", "红色", "商业主视觉", "山河", "城市", "群像"],
        "sourceId": "local-user-references",
        "sourceName": "本地用户参考图（党政风）",
        "imageMode": "generate",
        "referenceImageUrls": [f"local:user-dangzheng-{i:02d}.jpg" for i in range(1, 11)],
    }
]


def compact_item(item, reference_image_urls=None):
    return {
        "id": item.get("id") or "",
        "title": item.get("title") or "",
        "prompt": item.get("prompt") or "",
        "description": item.get("description") or "",
        "tags": item.get("tags") or [],
        "sourceId": item.get("sourceId") or "",
        "sourceName": item.get("sourceName") or "",
        "imageMode": item.get("imageMode") or "",
        "referenceImageUrls": list(reference_image_urls or []),
    }


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (PzMCiphertool prompt-library sync)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_source_reference_images(source_list):
    """API 返回的 referenceImageUrls 是站内相对缓存路径；原始来源 JSON 里是可直接下载的绝对 URL。"""
    mapping = {}
    for source in source_list:
        source_id = source.get("id") or ""
        if not is_gpt_image_source(source_id, source.get("name")):
            continue
        source_url = source.get("url") or ""
        if not source_url:
            continue
        try:
            raw_items = fetch_json(source_url)
        except Exception as error:
            print(f"warn: failed to load source images for {source_id}: {error}", file=sys.stderr)
            continue
        if not isinstance(raw_items, list):
            continue
        for raw_item in raw_items:
            if not isinstance(raw_item, dict):
                continue
            urls = []
            for value in raw_item.get("referenceImageUrls") or []:
                url = str(value or "").strip()
                if not url:
                    continue
                if url.startswith("//"):
                    url = "https:" + url
                elif not url.startswith(("http://", "https://")):
                    url = urllib.parse.urljoin(source_url, url)
                if url.startswith(("http://", "https://")):
                    urls.append(url)
            if urls:
                mapping[raw_item.get("id")] = urls[:6]
    return mapping


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    url = os.environ.get("AISENYU_PROMPTS_URL") or DEFAULT_URL
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (PzMCiphertool prompt-library sync)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    raw_items = payload.get("items") or []
    raw_sources = payload.get("sources") or []
    reference_images = load_source_reference_images(raw_sources)
    # 只保留 gpt-image 系列来源（排除 Banana / Nano Banana / GPT-4o 等其他渠道）
    items = [
        compact_item(it, reference_images.get(it.get("id")))
        for it in raw_items
        if (it.get("prompt") or "").strip()
        and is_gpt_image_source(it.get("sourceId"), it.get("sourceName"))
    ]
    sources = [
        {"id": s.get("id"), "name": s.get("name"), "homepage": s.get("homepage")}
        for s in raw_sources
        if is_gpt_image_source(s.get("id"), s.get("name"))
    ]
    for local_item in LOCAL_PROMPT_TEMPLATES:
        items.append(dict(local_item))
        if not any(s.get("id") == local_item["sourceId"] for s in sources):
            sources.append({
                "id": local_item["sourceId"],
                "name": local_item["sourceName"],
                "homepage": "",
            })
    out = {
        "version": 1,
        "syncedAt": int(time.time() * 1000),
        "total": len(items),
        "sources": sources,
        "items": items,
    }
    out_dir = os.path.dirname(os.path.abspath(out_path))
    os.makedirs(out_dir, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".image-prompt-library-", suffix=".json", dir=out_dir)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(out, handle, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp_path, out_path)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
    print(f"prompt library synced: {len(items)} prompts from {len(sources)} sources -> {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    main()
