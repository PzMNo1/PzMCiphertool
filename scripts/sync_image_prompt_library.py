#!/usr/bin/env python3
"""Sync the image prompt library from the public AIsenyu prompt-center API.

Usage:
    python3 scripts/sync_image_prompt_library.py [output_path]

Default output: backendcipher/image-prompt-library.json (runtime data, gitignored).
Only stdlib is required. The endpoint is public; no account credentials are used.
"""
import json
import re
import os
import sys
import tempfile
import time
import urllib.request

DEFAULT_URL = "https://aisenyu.com/api/prompts"
DEFAULT_OUT = os.path.join("backendcipher", "image-prompt-library.json")


CLICHE_PROMPT_PATTERNS = (
    r"复古宣传",
    r"(八十年代|80\s*年代|1980\s*年代).{0,30}宣传(画|海报)|宣传画.{0,20}(八十年代|80\s*年代)",
    r"红色丝绸|红绸",
    r"红色(的)?竖排艺术家印章|风格像水印一样|印章落款.{0,40}小字标语",
    r"极简国潮鎏金广州塔|鎏金广州塔|新中式极简风格高端城市海报.{0,120}(广州|广州塔)|Flat illustration, high-end oriental fantasy style city poster|平面插画，东方幻想风格高端城市海报",
)


def is_cliche_prompt(item):
    """过滤老套/过时的红色宣传画、红绸+印章城市海报、红印章水印、鎏金国潮广州塔模板。"""
    text = "\n".join(
        str(x or "")
        for x in (
            item.get("title"),
            item.get("prompt"),
            item.get("description"),
            " ".join(item.get("tags") or []),
        )
    )
    return any(re.search(pattern, text, re.S | re.I) for pattern in CLICHE_PROMPT_PATTERNS)


def is_gpt_image_source(source_id, source_name):
    text = f"{source_id or ''} {source_name or ''}".lower()
    return ("gpt-image" in text or "gpt image" in text) and "gpt4o" not in text and "banana" not in text


def compact_item(item):
    return {
        "id": item.get("id") or "",
        "title": item.get("title") or "",
        "prompt": item.get("prompt") or "",
        "description": item.get("description") or "",
        "tags": item.get("tags") or [],
        "sourceId": item.get("sourceId") or "",
        "sourceName": item.get("sourceName") or "",
        "imageMode": item.get("imageMode") or "",
    }


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    url = os.environ.get("AISENYU_PROMPTS_URL") or DEFAULT_URL
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (PzMCiphertool prompt-library sync)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    raw_items = payload.get("items") or []
    # 只保留 gpt-image 系列来源（排除 Banana / Nano Banana / GPT-4o 等其他渠道）
    items = [
        compact_item(it)
        for it in raw_items
        if (it.get("prompt") or "").strip()
        and is_gpt_image_source(it.get("sourceId"), it.get("sourceName"))
        and not is_cliche_prompt(it)
    ]
    sources = [
        {"id": s.get("id"), "name": s.get("name"), "homepage": s.get("homepage")}
        for s in (payload.get("sources") or [])
        if is_gpt_image_source(s.get("id"), s.get("name"))
    ]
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
