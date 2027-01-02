#!/usr/bin/env bash
# Writes one encrypted backup file and proves that it can be restored.
#   make-backup.sh data|photos <file to write>
# SOURCE_URL     database to read
# SCRATCH_URL    empty database that the copy is restored into as a test (only for data)
# AGE_RECIPIENT  public key of the owner; only the private key, kept elsewhere, opens the file
set -euo pipefail
source "$(dirname "$0")/backup-tables.sh"
kind=$1
out=$2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

case $kind in
  data)
    # Photos are most of the size and change rarely, so they have a backup of their own.
    pg_dump "$SOURCE_URL" --format=custom --no-owner --no-privileges --exclude-table-data='public.customer_photos' --file="$work/data.dump"
    pg_restore --dbname="$SCRATCH_URL" --no-owner --no-privileges --exit-on-error --single-transaction "$work/data.dump"
    count_rows "$SCRATCH_URL" >"$work/counts.txt"
    grep -q '^public.users [1-9]' "$work/counts.txt" || { echo 'The copy holds no users, so it is not a backup.' >&2; exit 1; }
    ;;
  photos)
    psql "$SOURCE_URL" -X -q -v ON_ERROR_STOP=1 -c '\copy (select customer_id, jpeg, updated_by, updated_at from customer_photos) to stdout with (format binary)' >"$work/photos.bin"
    ;;
  *)
    echo 'Usage: make-backup.sh data|photos <file>' >&2
    exit 2
    ;;
esac
tar -C "$work" -cz . | age --encrypt --recipient "$AGE_RECIPIENT" --output "$out"
echo "Wrote $(wc -c <"$out") bytes"
