#!/usr/bin/env bash
# Backs up a small database, restores it somewhere else, and compares. For CI.
# SERVER_URL  a PostgreSQL 18 server whose user may create databases, without a database name
set -euo pipefail
here=$(dirname "$0")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for name in source scratch target; do psql "$SERVER_URL/postgres" -X -q -c "create database backup_$name"; done
export SOURCE_URL=$SERVER_URL/backup_source SCRATCH_URL=$SERVER_URL/backup_scratch TARGET_URL=$SERVER_URL/backup_target
DATABASE_URL=$SOURCE_URL pnpm --filter @drms/api db:migrate
psql "$SOURCE_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
with org as (insert into organizations (name) values ('Kho thử') returning id),
  person as (insert into users (org_id, name, username, role, email) select id, 'Dũng', 'dung', 'driver', 'dung@example.test' from org returning id, org_id),
  shops as (insert into customers (org_id, name, phone, address, note, search_key)
    select org_id, 'Cửa hàng ' || n, '', '', '', '' from person, generate_series(1, 3) n returning id)
insert into customer_photos (customer_id, jpeg, updated_by) select shops.id, decode(md5(shops.id::text), 'hex'), person.id from shops, person;
SQL

age-keygen --output "$work/key" 2>/dev/null
AGE_RECIPIENT=$(age-keygen -y "$work/key")
export AGE_RECIPIENT AGE_KEY_FILE=$work/key
bash "$here/make-backup.sh" data "$work/data.age"
bash "$here/make-backup.sh" photos "$work/photos.age"
if grep -aq 'PGDMP\|Cửa hàng' "$work/data.age"; then echo 'The file is not encrypted.' >&2; exit 1; fi

# A customer that was removed after the photos were saved must not stop the others.
psql "$SOURCE_URL" -X -q -c "delete from customers where name = 'Cửa hàng 3'"
SCRATCH_URL=$SERVER_URL/backup_scratch2
psql "$SERVER_URL/postgres" -X -q -c 'create database backup_scratch2'
SCRATCH_URL=$SCRATCH_URL bash "$here/make-backup.sh" data "$work/data.age"
bash "$here/restore-backup.sh" "$work/data.age" "$work/photos.age"
photos() { psql "$1" -X -At -c "select string_agg(customer_id || md5(jpeg), ',' order by customer_id) from customer_photos"; }
[ -n "$(photos "$TARGET_URL")" ] && [ "$(photos "$SOURCE_URL")" = "$(photos "$TARGET_URL")" ] || { echo 'The photos differ.' >&2; exit 1; }
if bash "$here/restore-backup.sh" "$work/data.age" 2>/dev/null; then echo 'It wrote into a database in use.' >&2; exit 1; fi
echo 'Backup and restore work.'
