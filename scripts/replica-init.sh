#!/bin/sh
set -e
psql -v ON_ERROR_STOP=1 --username postgres --dbname netkit <<'SQL'
\getenv pass NK_REPL_PASSWORD
CREATE ROLE nk_stream WITH REPLICATION LOGIN PASSWORD :'pass';
SQL
printf '%s\n' 'host replication nk_stream samenet scram-sha-256' >> "$PGDATA/pg_hba.conf"
