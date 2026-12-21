#!/bin/sh
# One-shot root setup for webrtc-remote: coturn TURN/STUN server, nginx
# /remote/ reverse proxy (with WebSocket upgrade), and the systemd service.
# Run as root (on this host: drop into ops/root-exec/queue/).
set -e

DEP=/srv/wxbot/workspace/webrtc-remote
CONF=/etc/nginx/sites-enabled/ciphertool
STAMP=$(date +%s)

echo "== [1/4] coturn =="
if ! command -v turnserver >/dev/null 2>&1; then
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq coturn
fi
TURN_SECRET=$(python3 - "$DEP/config.json" <<'PY'
import json, sys
print(json.load(open(sys.argv[1]))["turn"]["secret"])
PY
)
PUBLIC_IP=$(python3 - "$DEP/config.json" <<'PY'
import json, sys
print(json.load(open(sys.argv[1]))["turn"]["host"])
PY
)
PRIVATE_IP=$(ip -4 -o addr show eth0 | awk '{print $4}' | cut -d/ -f1)
cat > /etc/turnserver.conf <<EOF
listening-port=3478
external-ip=${PUBLIC_IP}/${PRIVATE_IP}
relay-ip=${PRIVATE_IP}
min-port=49160
max-port=49260
fingerprint
lt-cred-mech
use-auth-secret
static-auth-secret=${TURN_SECRET}
realm=paomian233.com
server-name=paomian233.com
stale-nonce=600
no-cli
no-tls
no-dtls
no-multicast-peers
mobility
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=::1
EOF
chmod 600 /etc/turnserver.conf
echo 'TURNSERVER_ENABLED=1' > /etc/default/coturn
systemctl enable coturn >/dev/null 2>&1 || true
systemctl restart coturn || true
sleep 1
echo "coturn active: $(systemctl is-active coturn || true)"
ss -lunp 2>/dev/null | grep 3478 || echo "WARN: no udp/3478 listener"
if command -v ufw >/dev/null 2>&1; then
  ufw status 2>/dev/null | head -3 || true
fi

echo "== [2/4] nginx /remote/ =="
if grep -q "location \^~ /remote/" "$CONF"; then
  echo "nginx location already present"
else
  cp -a "$CONF" "$CONF.bak-remote-$STAMP"
  python3 - "$CONF" <<'PY'
import sys
p = sys.argv[1]
s = open(p).read()
block = '''
    # webrtc-remote: web controller + signaling (WebSocket) + APK download
    location = /remote { return 301 /remote/; }
    location ^~ /remote/ {
        proxy_pass http://127.0.0.1:8100/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }
'''
i = s.rstrip().rfind("}")
s = s[:i] + block + s[i:]
open(p, "w").write(s)
print("nginx location inserted")
PY
fi
if nginx -t; then
  systemctl reload nginx
  echo "nginx reloaded"
else
  if [ -f "$CONF.bak-remote-$STAMP" ]; then cp -a "$CONF.bak-remote-$STAMP" "$CONF"; fi
  echo "nginx config test failed, restored backup"
  exit 1
fi

echo "== [3/4] webrtc-remote.service =="
cp "$DEP/webrtc-remote.service" /etc/systemd/system/webrtc-remote.service
systemctl daemon-reload
systemctl enable webrtc-remote >/dev/null 2>&1 || true
systemctl restart webrtc-remote
sleep 1
echo "webrtc-remote active: $(systemctl is-active webrtc-remote || true)"

echo "== [4/4] verify =="
curl -sS -m 5 http://127.0.0.1:8100/healthz || true
echo
curl -sS -m 5 -o /dev/null -w "nginx-local /remote/: %{http_code}\n" http://127.0.0.1:8081/remote/ || true
echo "root-setup done"
