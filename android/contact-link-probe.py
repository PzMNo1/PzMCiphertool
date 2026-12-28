#!/usr/bin/env python3
"""Open 联系我们 → 关于作者, locate an author image link and tap its visible side.

Usage: contact-link-probe.py [bilibili|gongzhonghao|zhihu] [--no-tap] [--screenshot PATH]
Assumes: DevTools is forwarded on tcp:9222 and the app has loaded the site.
"""
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

from cdp_eval import WS, find_page

HREF_HINTS = {
    "bilibili": "space.bilibili.com",
    "gongzhonghao": "mp.weixin.qq.com",
    "zhihu": "zhihu.com/people",
}
TARGET_NAMES = {
    "bilibili": "Bilibili",
    "gongzhonghao": "公众号",
    "zhihu": "知乎",
}


def adb(*args, timeout=25):
    return subprocess.run(["adb", *args], capture_output=True, text=True, timeout=timeout)


def ui_dump():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", timeout=25)
    out = adb("pull", "/sdcard/ui.xml", "/tmp/ui.xml", timeout=20)
    if out.returncode != 0:
        return None
    try:
        return ET.parse("/tmp/ui.xml").getroot()
    except Exception:
        return None


def ui_bounds(root, text=None, desc=None, text_prefix=None):
    if root is None:
        return None
    for node in root.iter("node"):
        if text is not None and node.attrib.get("text") != text:
            continue
        if desc is not None and node.attrib.get("content-desc") != desc:
            continue
        if text_prefix is not None and not node.attrib.get("text", "").startswith(text_prefix):
            continue
        if text is None and desc is None and text_prefix is None:
            continue
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
        if m:
            return tuple(map(int, m.groups()))
    return None


def main():
    args = sys.argv[1:]
    key = next((a for a in args if not a.startswith("--")), "bilibili")
    do_tap = "--no-tap" not in args
    screenshot_path = None
    if "--screenshot" in args:
        idx = args.index("--screenshot")
        if idx + 1 < len(args):
            screenshot_path = args[idx + 1]
    hint = HREF_HINTS[key]
    title = TARGET_NAMES[key]

    page = find_page(timeout=120)
    ws = WS(page["webSocketDebuggerUrl"])

    # 1) Wait until the live page JS has built 联系我们, then make sure 关于作者 is open.
    open_js = r"""
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100; i++) {
    if (document.querySelector('.menu-item[data-target="yijianfankui"]')) break;
    await wait(200);
  }
  let content = document.getElementById('yijianfankui-content');
  if (!content || !document.getElementById('guanyuzuozhe') ||
      getComputedStyle(content).display === 'none') {
    const menu = document.querySelector('.menu-item[data-target="yijianfankui"]');
    if (!menu) return {ok:false, reason:'no-contact-menu'};
    menu.click();
    await wait(800);
  }
  for (let i = 0; i < 100; i++) {
    const author = document.getElementById('guanyuzuozhe');
    if (author && author.classList.contains('active') &&
        author.querySelector('a.author-image-link img')) break;
    await wait(200);
  }
  const author = document.getElementById('guanyuzuozhe');
  if (!author || !author.classList.contains('active')) {
    return {ok:false, reason:'contact-not-active'};
  }
  const nav = document.querySelector('.contact-submodule-btn[data-target="guanyuzuozhe"]');
  const nr = nav ? nav.getBoundingClientRect() : null;
  return {
    ok: true,
    url: location.href,
    navRect: nr ? {x: nr.left, y: nr.top, w: nr.width, h: nr.height} : null,
    dpr: window.devicePixelRatio,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    title: document.title,
    targetName: "%TITLE%",
  };
})()
""".replace("%TITLE%", title)
    info = ws.evaluate(open_js)
    if not info or not info.get("ok"):
        print(json.dumps({"ok": False, "stage": "open", "info": info}, ensure_ascii=False))
        return 1

    # 2) Scroll the target author image link into view and measure it.
    link_js = r"""
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const link = document.querySelector('#guanyuzuozhe a.author-image-link[href*="%HINT%"]');
  if (!link) return {ok:false, reason:'no-author-link'};
  const img = link.querySelector('img');
  link.scrollIntoView({block:'center'});
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await wait(400);
  const r = link.getBoundingClientRect();
  return {
    ok: true,
    url: location.href,
    href: link.href,
    imageSrc: img ? img.currentSrc || img.src : null,
    rect: {x: r.left, y: r.top, w: r.width, h: r.height},
  };
})()
""".replace("%HINT%", hint)
    link_info = ws.evaluate(link_js)
    if not link_info or not link_info.get("ok"):
        print(json.dumps({"ok": False, "stage": "link", "info": link_info}, ensure_ascii=False))
        return 1
    info.update(link_info)

    root = ui_dump()
    dpr = info["dpr"]
    # Prefer the native accessibility bounds of the actual link node.
    target = ui_bounds(root, desc=title)
    if target:
        x1, y1, x2, y2 = target
        tap_x = int(round(x1 + (x2 - x1) * 0.85))
        tap_y = (y1 + y2) // 2
        info["targetBounds"] = list(target)
    else:
        # Fall back to aligning the DOM nav rect with its native node.
        nav_ui = ui_bounds(root, text_prefix="关于作者")
        offset = None
        if nav_ui and info.get("navRect"):
            nr = info["navRect"]
            offset = (
                (nav_ui[0] + nav_ui[2]) // 2 - (nr["x"] + nr["w"] / 2) * dpr,
                (nav_ui[1] + nav_ui[3]) // 2 - (nr["y"] + nr["h"] / 2) * dpr,
            )
        rect = info["rect"]
        # The expanded sidebar can cover the left part of the page on mobile;
        # tap the right side of the author image link, like a user tapping the visible card.
        tap_css_x = rect["x"] + rect["w"] * 0.85
        tap_css_y = rect["y"] + rect["h"] * 0.5
        if offset:
            tap_x = int(round(tap_css_x * dpr + offset[0]))
            tap_y = int(round(tap_css_y * dpr + offset[1]))
        else:
            tap_x = int(round(tap_css_x * dpr))
            tap_y = int(round(tap_css_y * dpr)) + 128
        info["offset"] = offset
    info["tap"] = [tap_x, tap_y]

    if screenshot_path:
        shot = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=30)
        if shot.returncode == 0:
            open(screenshot_path, "wb").write(shot.stdout)

    if do_tap:
        adb("shell", "input", "tap", str(tap_x), str(tap_y), timeout=20)
    print(json.dumps(info, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
