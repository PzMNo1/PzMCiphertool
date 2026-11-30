#!/bin/sh
# 安装工程任务运行环境：DSH headless 运行时 + Python 交付物工具链。
#
# 运行环境放在 backendcipher/agentworker/runtime/（已 gitignore，不提交）：
#   runtime/dsh/          DSH npm 全局安装的副本（含 lib/bin.js）
#   runtime/dsh-home/     profile（headless）
#   runtime/venv/         python-pptx / python-docx / openpyxl 等
#
# 用法（站点部署用户执行）：
#   DSH_RUNTIME_SOURCE=/path/to/npm-global sh install-engineering-runtime.sh
set -eu

HERE="$(cd "$(dirname "$0")" && pwd)"
RUNTIME="$HERE/runtime"
DSH_SOURCE="${DSH_RUNTIME_SOURCE:-/srv/wxbot/sa-home/runtime/npm-global}"
PROFILE_SOURCE="${DSH_PROFILE_SOURCE:-/srv/wxbot/sa-home/profiles/headless}"

mkdir -p "$RUNTIME"
if [ ! -f "$RUNTIME/dsh/lib/node_modules/@deepseek-ai/dsh/lib/bin.js" ]; then
  echo "copying DSH runtime from $DSH_SOURCE"
  rm -rf "$RUNTIME/dsh"
  cp -a "$DSH_SOURCE" "$RUNTIME/dsh"
fi

mkdir -p "$RUNTIME/dsh-home/profiles"
if [ ! -f "$RUNTIME/dsh-home/profiles/headless/cordis.yml" ]; then
  echo "copying headless profile from $PROFILE_SOURCE"
  rm -rf "$RUNTIME/dsh-home/profiles/headless"
  cp -a "$PROFILE_SOURCE" "$RUNTIME/dsh-home/profiles/headless"
fi

if [ ! -x "$RUNTIME/venv/bin/python" ]; then
  echo "creating Python venv"
  python3 -m venv "$RUNTIME/venv"
fi
"$RUNTIME/venv/bin/pip" install --disable-pip-version-check -q \
  python-pptx python-docx openpyxl pypdf PyMuPDF matplotlib reportlab pillow

chmod -R a+rX "$RUNTIME"
echo "engineering runtime ready: $RUNTIME"
