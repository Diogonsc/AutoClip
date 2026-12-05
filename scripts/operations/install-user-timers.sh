#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
project=${AUTOCLIP_SUPABASE_PROJECT_REF:?Defina AUTOCLIP_SUPABASE_PROJECT_REF}
[[ $project =~ ^[a-z0-9]+$ ]] || exit 1
base="$HOME/.local/share/autoclip-operations"
units="$HOME/.config/systemd/user"
mkdir -p "$base" "$units"
install -m 700 "$(dirname "$0")/backup.sh" "$base/backup.sh"
install -m 700 "$(dirname "$0")/monitor.mjs" "$base/monitor.mjs"
node_bin=$(command -v node)
supabase_dir=$(dirname "$(command -v supabase)")
cat > "$units/autoclip-backup.service" <<UNIT
[Unit]
Description=AutoClipe logical export and storage copy
[Service]
Type=oneshot
Environment=AUTOCLIP_SUPABASE_PROJECT_REF=$project
Environment=PATH=$supabase_dir:/usr/local/bin:/usr/bin:/bin
ExecStart=$base/backup.sh
UNIT
cat > "$units/autoclip-backup.timer" <<'UNIT'
[Unit]
Description=Daily AutoClipe backup
[Timer]
OnCalendar=daily
Persistent=true
RandomizedDelaySec=15m
[Install]
WantedBy=timers.target
UNIT
cat > "$units/autoclip-monitor.service" <<UNIT
[Unit]
Description=AutoClipe local health checks
[Service]
Type=oneshot
ExecStart=$node_bin $base/monitor.mjs
UNIT
cat > "$units/autoclip-monitor.timer" <<'UNIT'
[Unit]
Description=AutoClipe monitoring every five minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now autoclip-backup.timer autoclip-monitor.timer
systemctl --user start autoclip-monitor.service || true
systemctl --user list-timers --all --no-pager autoclip-backup.timer autoclip-monitor.timer
