#!/usr/bin/env bash
# Puts a backup into an EMPTY database and compares the number of rows.
#   restore-backup.sh <data file> [photos file]
# TARGET_URL    empty database, such as a new one in Neon; never the one in use
# AGE_KEY_FILE  file with the private key
set -euo pipefail
source "$(dirname "$0")/backup-tables.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
open() {
  mkdir -p "$work/$2"
  age --decrypt --identity "$AGE_KEY_FILE" "$1" | tar -C "$work/$2" -xz
}

if [ -n "$(count_rows "$TARGET_URL")" ]; then
  echo 'This database already has tables. Restore into an empty one.' >&2
  exit 1
fi
open "$1" data
pg_restore --dbname="$TARGET_URL" --no-owner --no-privileges --exit-on-error --single-transaction "$work/data/data.dump"
if ! diff "$work/data/counts.txt" <(count_rows "$TARGET_URL"); then
  echo 'The number of rows differs from the backup.' >&2
  exit 1
fi
echo 'All rows are back:'
cat "$work/data/counts.txt"

if [ -n "${2:-}" ]; then
  open "$2" photos
  # Older or newer than the data by some days, so photos of customers that are not there are left out.
  {
    echo 'create temp table incoming (customer_id uuid, jpeg bytea, updated_by uuid, updated_at timestamptz);'
    echo "\\copy incoming from '$work/photos/photos.bin' with (format binary)"
    echo 'insert into customer_photos (customer_id, jpeg, updated_by, updated_at)
      select i.* from incoming i join customers c on c.id = i.customer_id join users u on u.id = i.updated_by;'
    echo "select count(*) || ' photos in the file' from incoming;"
    echo "select count(*) || ' photos are back' from customer_photos;"
  } >"$work/photos.sql"
  psql "$TARGET_URL" -X -At -q -v ON_ERROR_STOP=1 --single-transaction -f "$work/photos.sql"
fi
