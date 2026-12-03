#!/bin/bash
# Engineering job sandbox: run the worker inside a disposable container.
# The container gets only the job dir, read-only runtime mounts, no host FS,
# no Docker socket, no root, and Docker-enforced memory/CPU/PID limits.
set -euo pipefail

JOB_DIR="$(readlink -f "${1:?job dir}")"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKER_SCRIPT="$ROOT_DIR/agentworker/run-engineering-job.js"

resolve_path() {
    case "$1" in
        /*) printf '%s' "$1" ;;
        *) printf '%s/%s' "$ROOT_DIR" "$1" ;;
    esac
}

DSH_BIN="$(resolve_path "${ENGINEERING_DSH_BIN:?ENGINEERING_DSH_BIN is required}")"
case "$DSH_BIN" in
    */lib/node_modules/*) DSH_ROOT="${DSH_BIN%%/lib/node_modules/*}" ;;
    *) DSH_ROOT="$(dirname "$(dirname "$DSH_BIN")")" ;;
esac
DSH_HOME="$(resolve_path "${ENGINEERING_DSH_HOME:-$DSH_ROOT/home}")"
VENV_BIN="$(resolve_path "${ENGINEERING_VENV_BIN:-$ROOT_DIR/agentworker/runtime/venv/bin}")"
VENV_ROOT="$(dirname "$VENV_BIN")"
PROFILE_PATCH="${ENGINEERING_PROFILE_PATCH:-}"
if [ -n "$PROFILE_PATCH" ]; then
    PROFILE_PATCH="$(resolve_path "$PROFILE_PATCH")"
fi
NODE_BIN="$(command -v node)"
NODE_DIR="$(dirname "$NODE_BIN")"
IMAGE="${ENGINEERING_SANDBOX_IMAGE:-engineering-sandbox:24.04}"
NAME="eng-$(basename "$JOB_DIR" | tr -c 'A-Za-z0-9_.-' '-')"

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    echo "engineering sandbox image missing: $IMAGE" >&2
    exit 78
fi

cleanup() {
    docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

mounts=(
    -v "$JOB_DIR:$JOB_DIR:rw"
    -v "$WORKER_SCRIPT:$WORKER_SCRIPT:ro"
    -v "$DSH_ROOT:$DSH_ROOT:ro"
    -v "$DSH_HOME:$DSH_HOME:ro"
    -v "$VENV_ROOT:$VENV_ROOT:ro"
    -v "$NODE_DIR:$NODE_DIR:ro"
)
if [ -n "$PROFILE_PATCH" ] && [ -f "$PROFILE_PATCH" ]; then
    mounts+=(-v "$(dirname "$PROFILE_PATCH"):$(dirname "$PROFILE_PATCH"):ro")
fi

env_args=()
pass_env() {
    local name="$1"
    if [ -n "${!name-}" ]; then
        env_args+=(-e "$name=${!name}")
    fi
}
for name in PATH HOME TMPDIR LANG LC_ALL TZ NODE_ENV PYTHONUNBUFFERED PYTHONDONTWRITEBYTECODE \
            ENGINEERING_DSH_BIN ENGINEERING_DSH_HOME ENGINEERING_VENV_BIN ENGINEERING_PROFILE_PATCH \
            ENGINEERING_TIMEOUT_MS ENGINEERING_MAX_MEMORY_MB ENGINEERING_MODEL DEEPSEEK_BASE_URL DEEPSEEK_API_KEY; do
    pass_env "$name"
done

docker run --rm --name "$NAME" \
    --user 1000:1000 \
    --read-only \
    --tmpfs /tmp:rw,exec,size=256m \
    --shm-size=256m \
    --memory 3g --memory-swap 3g \
    --cpus 2 --pids-limit 512 \
    --cap-drop ALL --security-opt no-new-privileges \
    --network bridge \
    --stop-timeout 5 \
    -w "$JOB_DIR/workspace" \
    "${mounts[@]}" \
    "${env_args[@]}" \
    "$IMAGE" \
    "$NODE_BIN" "$WORKER_SCRIPT" "$JOB_DIR"
