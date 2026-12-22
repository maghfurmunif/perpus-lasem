#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${DATABASE_URL:?Isi LASEM_DATABASE_URL}"
: "${AGE_RECIPIENT:?Isi LASEM_AGE_RECIPIENT}"
: "${RCLONE_CONFIG_DATA:?Isi LASEM_RCLONE_CONFIG}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export TZ=Asia/Jakarta
printf '%s\n' "$RCLONE_CONFIG_DATA" > "$work/drive.conf"
export RCLONE_CONFIG="$work/drive.conf"
export RCLONE_DRIVE_ROOT_FOLDER_ID=1jnNFxt0cX6hlWKMi_i7UOCpwgpCnE0lI
export PGDATABASE="$DATABASE_URL" PGSSLMODE=require
# Dedicated private folder. Never touch files outside the managed prefix.
root=lasem:Backup-Terang-Literasi-v1
stamp=$(date +%Y%m%d-%H%M%S)
file="lasem-$stamp.dump.age"
docker run --rm -e PGDATABASE -e PGSSLMODE postgres:18 sh -ec 'pg_dump -d "$PGDATABASE" -Fc --no-owner --schema=public' > "$work/data.dump"
docker run --rm -i postgres:18 pg_restore --list < "$work/data.dump" > "$work/manifest"
grep -q 'TABLE DATA public books ' "$work/manifest"
grep -q 'TABLE DATA public profiles ' "$work/manifest"
docker run --rm -i postgres:18 pg_restore -f /dev/null < "$work/data.dump"
age -r "$AGE_RECIPIENT" -o "$work/$file" "$work/data.dump"
save(){
  local path="$root/$1" count="$2"
  rclone copyto "$work/$file" "$path/$file" --immutable
  rclone cat "$path/$file" | cmp "$work/$file" -
  rclone lsf "$path" --files-only --max-depth 1 | grep -E '^lasem-[0-9]{8}-[0-9]{6}\.dump\.age$' | sort -r | tail -n "+$((count+1))" |
    while IFS= read -r old; do rclone deletefile "$path/$old" --drive-use-trash=true; done
}
save harian 7
if [[ $(date +%u) == 7 ]]; then save mingguan 4; fi
if [[ $(date +%d) == 01 ]]; then save bulanan 12; fi
echo "Backup terverifikasi $stamp"
