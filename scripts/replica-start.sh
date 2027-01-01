#!/bin/sh
set -eu
if [ "$(id -u)" = 0 ]; then
  mkdir -p "$(dirname "$PGDATA")"
  chown postgres:postgres "$(dirname "$PGDATA")"
  exec gosu postgres sh "$0"
fi
umask 077
export PGPASSFILE=/tmp/standby-pass
printf 'primary:5432:replication:nk_stream:%s\n' "$NK_REPL_PASSWORD" > "$PGPASSFILE"
unset NK_REPL_PASSWORD
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  temp=$(mktemp -d "$(dirname "$PGDATA")/bootstrap.XXXXXXXX")
  pg_basebackup -d "host=primary user=nk_stream passfile=$PGPASSFILE application_name=netkit_standby" -D "$temp" -X stream -R -w
  if [ -d "$PGDATA" ]; then rmdir "$PGDATA"; fi
  mv "$temp" "$PGDATA"
fi
test -f "$PGDATA/standby.signal" || { echo "Refusing to start a writable standby"; exit 1; }
exec postgres -D "$PGDATA" -c hot_standby=on
