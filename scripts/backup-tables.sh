# Shared by the backup scripts. Prints "schema.table rows" for every table.
count_rows() {
  local url=$1 table
  psql "$url" -X -At -v ON_ERROR_STOP=1 -c "select table_schema || '.' || table_name from information_schema.tables
    where table_schema in ('public', 'drizzle') and table_type = 'BASE TABLE' order by 1" | tr -d '\r' |
    while read -r table; do
      echo "$table $(psql "$url" -X -At -v ON_ERROR_STOP=1 -c "select count(*) from ${table%%.*}.\"${table#*.}\"" </dev/null | tr -d '\r')"
    done
}
