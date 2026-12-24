#!/bin/sh
set -eu

echo "Waiting for PostgreSQL at ${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432}..."
python - <<'PY'
import os
import time
import psycopg

host = os.environ.get("POSTGRES_HOST", "db")
port = int(os.environ.get("POSTGRES_PORT", "5432"))
dbname = os.environ.get("POSTGRES_DB", "gatepass")
user = os.environ.get("POSTGRES_USER", "gatepass")
password = os.environ.get("POSTGRES_PASSWORD", "gatepass_dev_password")

for attempt in range(30):
    try:
        with psycopg.connect(
            host=host,
            port=port,
            dbname=dbname,
            user=user,
            password=password,
            connect_timeout=2,
        ):
            print("PostgreSQL is ready.")
            break
    except Exception as exc:
        if attempt == 29:
            raise RuntimeError(f"PostgreSQL did not become ready: {exc}") from exc
        time.sleep(1)
PY

echo "Applying database migrations..."
python manage.py migrate --noinput

echo "Collecting static files..."
python manage.py collectstatic --noinput

exec "$@"
