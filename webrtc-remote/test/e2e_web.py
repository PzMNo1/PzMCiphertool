#!/usr/bin/env python3
"""End-to-end browser test for the WebRTC remote controller.

Runs two Chromium pages: a simulated phone (canvas.captureStream over WebRTC +
DataChannel input handling) and the real web controller page. Verifies video
arrives over WebRTC, the network line is detected as direct P2P, and touch /
key / text commands reach the phone over the DataChannel.

Usage:
  LD_LIBRARY_PATH=/srv/wxbot/tools/libs/usr/lib/x86_64-linux-gnu:/srv/wxbot/tools/libs/usr/lib \
  /srv/wxbot/tools/shotvenv/bin/python test/e2e_web.py \
      --web-base http://127.0.0.1:8100/ \
      --sim-url 'http://127.0.0.1:8100/__test/phone-sim.html?ws=ws://127.0.0.1:8100/ws&token=TOKEN' \
      --token TOKEN --shots-dir /tmp/shots
"""
import argparse
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--web-base", required=True)
    ap.add_argument("--sim-url", required=True)
    ap.add_argument("--token", required=True)
    ap.add_argument("--shots-dir", default="")
    ap.add_argument("--label", default="local")
    ap.add_argument("--skip-replace", action="store_true")
    args = ap.parse_args()
    shots = args.shots_dir
    if shots:
        os.makedirs(shots, exist_ok=True)

    def shot(page, name, full=False):
        if not shots:
            return
        path = os.path.join(shots, f"{args.label}-{name}.png")
        page.screenshot(path=path, full_page=full)
        print("shot:", path)

    result = {"ok": False, "checks": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            args=[
                "--no-sandbox",
                "--autoplay-policy=no-user-gesture-required",
                "--disable-features=WebRtcHideLocalIpsWithMdns",
            ]
        )
        try:
            # ---- phone simulator ----
            phone_ctx = browser.new_context(viewport={"width": 430, "height": 932})
            phone = phone_ctx.new_page()
            phone.on("console", lambda m: print("[phone]", m.text) if m.type == "error" else None)
            phone.goto(args.sim_url)
            phone.wait_for_function("window.__sim && window.__sim.wsState === 'open'", timeout=15000)

            # ---- web controller: wrong token gate first ----
            bad_ctx = browser.new_context(viewport={"width": 390, "height": 844})
            bad = bad_ctx.new_page()
            bad.goto(args.web_base)
            bad.wait_for_selector("#authGate:not(.hidden)")
            bad.fill("#authToken", "wrong-token-xyz")
            bad.click("#authSubmit")
            bad.wait_for_function(
                "document.querySelector('#authError').textContent.length > 0", timeout=10000
            )
            bad_err = bad.inner_text("#authError")
            result["checks"]["bad_token_rejected"] = bool(bad_err)
            bad_ctx.close()

            # ---- web controller (mobile viewport) ----
            web_ctx = browser.new_context(
                viewport={"width": 390, "height": 844}, device_scale_factor=2
            )
            web = web_ctx.new_page()
            errors = []
            web.on("pageerror", lambda e: errors.append(str(e)))
            web.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
            web.goto(args.web_base + "#key=" + args.token)
            web.wait_for_selector("#videoWrap.live", timeout=20000)
            web.wait_for_function(
                "() => { const v = document.querySelector('#video'); return v && v.videoWidth > 0 && v.currentTime > 0.2; }",
                timeout=15000,
            )
            vw = web.evaluate("document.querySelector('#video').videoWidth")
            vh = web.evaluate("document.querySelector('#video').videoHeight")
            result["checks"]["video_dimensions"] = [vw, vh]

            phone.wait_for_function("window.__sim.dcState === 'open'", timeout=15000)
            # wait for stats to settle
            web.wait_for_function(
                "document.querySelector('#netPill').textContent.includes('P2P')", timeout=10000
            )
            time.sleep(1.6)
            net_pill = web.inner_text("#netPill")
            lat_pill = web.inner_text("#latPill")
            result["checks"]["net_pill"] = net_pill
            result["checks"]["lat_pill"] = lat_pill
            result["checks"]["direct_p2p"] = "P2P" in net_pill
            shot(web, "mobile-live")

            # ---- compute video content box for pointer mapping ----
            box = web.evaluate(
                """() => {
                  const v = document.querySelector('#video');
                  const wrap = document.querySelector('#videoWrap');
                  const r = wrap.getBoundingClientRect();
                  const s = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
                  const cw = v.videoWidth * s, ch = v.videoHeight * s;
                  return { x: r.left + (r.width - cw) / 2, y: r.top + (r.height - ch) / 2, w: cw, h: ch };
                }"""
            )

            def at(nx, ny):
                return box["x"] + box["w"] * nx, box["y"] + box["h"] * ny

            # tap
            tx, ty = at(0.5, 0.28)
            web.mouse.move(tx, ty)
            web.mouse.down()
            time.sleep(0.06)
            web.mouse.up()
            # swipe
            x0, y0 = at(0.3, 0.55)
            x1, y1 = at(0.72, 0.66)
            web.mouse.move(x0, y0)
            web.mouse.down()
            for i in range(1, 9):
                web.mouse.move(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8)
                time.sleep(0.02)
            web.mouse.up()

            # keys
            for key in ("back", "home", "notifications", "wake"):
                web.click(f'.key-btn[data-key="{key}"]')
                time.sleep(0.08)

            # text
            web.fill("#textInput", "你好，直连远控测试 520")
            web.click("#btnSend")
            time.sleep(0.5)

            received = phone.evaluate("window.__sim.received")
            touches = [m for m in received if m.get("t") == "touch"]
            downs = [m for m in touches if m.get("a") == "down"]
            ups = [m for m in touches if m.get("a") == "up"]
            moves = [m for m in touches if m.get("a") == "move"]
            keys = [m.get("key") for m in received if m.get("t") == "key"]
            texts = [m.get("text") for m in received if m.get("t") == "text"]
            wakes = [m for m in received if m.get("t") == "wake"]
            result["checks"]["touch_down_count"] = len(downs)
            result["checks"]["touch_up_count"] = len(ups)
            result["checks"]["touch_move_count"] = len(moves)
            result["checks"]["tap_coords"] = downs[0] if downs else None
            result["checks"]["keys"] = keys
            result["checks"]["texts"] = texts
            result["checks"]["wakes"] = len(wakes)

            tap_ok = False
            if downs and ups:
                d0, u0 = downs[0], ups[0]
                tap_ok = abs(d0["x"] - 0.5) < 0.03 and abs(d0["y"] - 0.28) < 0.03 and abs(u0["x"] - 0.5) < 0.03
            swipe_ok = False
            if len(downs) >= 2 and len(ups) >= 2:
                d1, u1 = downs[1], ups[1]
                swipe_ok = abs(d1["x"] - 0.3) < 0.03 and abs(d1["y"] - 0.55) < 0.03 and abs(u1["x"] - 0.72) < 0.03 and abs(u1["y"] - 0.66) < 0.03 and len(moves) >= 3
            result["checks"]["tap_ok"] = tap_ok
            result["checks"]["swipe_ok"] = swipe_ok
            result["checks"]["keys_ok"] = keys[:4] == ["back", "home", "notifications"] and len(wakes) >= 1
            result["checks"]["text_ok"] = texts == ["你好，直连远控测试 520"]

            time.sleep(1.0)
            shot(web, "mobile-live-after-input")
            shot(phone, "phone-sim-after-input")

            # settings sheet
            web.click("#btnSettings")
            web.wait_for_selector("#sheet:not(.hidden)")
            time.sleep(0.5)
            result["checks"]["sheet"] = web.evaluate(
                """() => ({
                  net: document.querySelector('#setNet').textContent,
                  rtt: document.querySelector('#setRtt').textContent,
                  res: document.querySelector('#setRes').textContent,
                  fps: document.querySelector('#setFps').textContent,
                  bitrate: document.querySelector('#setBitrate').textContent,
                  loss: document.querySelector('#setLoss').textContent,
                  codec: document.querySelector('#setCodec').textContent,
                  device: document.querySelector('#setDevice').textContent,
                  server: document.querySelector('#setServer').textContent,
                  apk: document.querySelector('#setApk').getAttribute('href'),
                })"""
            )
            shot(web, "mobile-sheet")
            web.click("#btnCloseSheet")
            time.sleep(0.2)

            # desktop viewport
            web.set_viewport_size({"width": 1280, "height": 800})
            time.sleep(0.8)
            shot(web, "desktop-live")
            web.click("#btnSettings")
            time.sleep(0.4)
            shot(web, "desktop-sheet")
            web.click("#btnCloseSheet")
            web.set_viewport_size({"width": 390, "height": 844})

            # ---- replaced controller flow ----
            if not args.skip_replace:
                web2_ctx = browser.new_context(viewport={"width": 390, "height": 844})
                web2 = web2_ctx.new_page()
                web2.goto(args.web_base + "#key=" + args.token)
                web2.wait_for_selector("#videoWrap.live", timeout=20000)
                web.wait_for_selector("#phRetry:not(.hidden)", timeout=10000)
                replaced_title = web.inner_text("#phTitle")
                result["checks"]["replaced_title"] = replaced_title
                shot(web, "mobile-replaced")
                # retake control
                web.click("#phRetry")
                web.wait_for_selector("#videoWrap.live", timeout=20000)
                web.wait_for_function(
                    "() => { const v = document.querySelector('#video'); return v && v.videoWidth > 0; }",
                    timeout=10000,
                )
                result["checks"]["retake_ok"] = True
                web2_ctx.close()

            result["checks"]["page_errors"] = errors
            result["ok"] = bool(
                result["checks"]["direct_p2p"]
                and result["checks"]["tap_ok"]
                and result["checks"]["swipe_ok"]
                and result["checks"]["keys_ok"]
                and result["checks"]["text_ok"]
                and not [e for e in errors if not e.startswith("console:Failed to load resource")]
            )
        finally:
            browser.close()

    print(json.dumps(result, ensure_ascii=False, indent=2))
    sys.exit(0 if result["ok"] else 1)


if __name__ == "__main__":
    main()
