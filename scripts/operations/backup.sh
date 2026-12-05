#!/usr/bin/env bash
# Logical export and object copy. This is not a point-in-time-consistent backup.
set -Eeuo pipefail
umask 077
project=${AUTOCLIP_SUPABASE_PROJECT_REF:?Defina AUTOCLIP_SUPABASE_PROJECT_REF}
[[ $project =~ ^[a-z0-9]+$ ]] || { echo 'Referência de projeto inválida.' >&2; exit 1; }
root=${AUTOCLIP_BACKUP_DIR:-"$HOME/.local/share/autoclip-backups"}
mkdir -p "$root"
chmod 700 "$root"
exec 9>"$root/.backup.lock"
flock -n 9 || { echo 'Já existe uma cópia em andamento.' >&2; exit 1; }
work=$(mktemp -d "$root/.incomplete-XXXXXXXX")
trap 'echo "Backup incompleto preservado em $work" >&2' ERR
for command in supabase sha256sum find sort; do command -v "$command" >/dev/null || { echo "Programa ausente: $command" >&2; exit 1; }; done
printf 'project=%s\nstarted_utc=%s\n' "$project" "$(date -u +%FT%TZ)" > "$work/manifest.txt"
supabase db dump --project-ref "$project" -f "$work/schema.sql" >"$work/schema.log" 2>&1
supabase db dump --project-ref "$project" --data-only --use-copy -f "$work/data.sql" >"$work/data.log" 2>&1
supabase db dump --project-ref "$project" --data-only --use-copy --schema auth,storage -f "$work/auth-storage-data.sql" >"$work/auth-storage.log" 2>&1
supabase storage ls --experimental --project-ref "$project" >"$work/buckets.raw" 2>"$work/storage-list.log"
node - "$work/buckets.raw" >"$work/buckets.txt" <<'NODE'
const fs = require('node:fs');
const text = fs.readFileSync(process.argv[2], 'utf8').trim();
let paths;
try { paths = JSON.parse(text).paths; } catch { paths = text ? text.split(/\r?\n/) : []; }
if (!Array.isArray(paths) || paths.some(p => typeof p !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*\/$/.test(p))) {
  throw new Error('Resposta inesperada ao listar buckets');
}
process.stdout.write(paths.map(p => `${p}\n`).join(''));
NODE
mkdir "$work/storage"
while IFS= read -r bucket; do
  bucket=${bucket%/}
  [[ $bucket =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || { echo 'Nome de bucket inesperado; cópia interrompida.' >&2; exit 1; }
  mkdir "$work/storage/$bucket"
  supabase storage cp --experimental --project-ref "$project" -r "ss:///$bucket" "$work/storage/$bucket" >"$work/storage-$bucket.log" 2>&1
done < "$work/buckets.txt"
printf 'finished_utc=%s\n' "$(date -u +%FT%TZ)" >> "$work/manifest.txt"
(cd "$work" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS && sha256sum -c SHA256SUMS >/dev/null)
final="$root/$(date -u +%Y%m%dT%H%M%SZ)-${work##*-}"
mv "$work" "$final"
trap - ERR
printf 'Backup concluído: %s\n' "$final"
