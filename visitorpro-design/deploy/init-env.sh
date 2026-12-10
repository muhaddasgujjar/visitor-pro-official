#!/bin/sh
# Makes deploy/.env from .env.example with fresh secrets. Refuses to overwrite an existing .env: the
# secrets in it encrypt data already stored.
set -eu
cd "$(dirname "$0")"
if [ -e .env ]; then echo ".env already exists; not touching it." >&2; exit 1; fi
hex() { openssl rand -hex "$1"; }
sed \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=$(hex 32)|" \
  -e "s|^MASTER_KEY=.*|MASTER_KEY=$(openssl rand -base64 32)|" \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(hex 24)|" \
  -e "s|^VP_OWNER_DB_PASSWORD=.*|VP_OWNER_DB_PASSWORD=$(hex 24)|" \
  -e "s|^VP_APP_DB_PASSWORD=.*|VP_APP_DB_PASSWORD=$(hex 24)|" \
  -e "s|^VP_WORKER_DB_PASSWORD=.*|VP_WORKER_DB_PASSWORD=$(hex 24)|" \
  -e "s|^S3_ACCESS_KEY=.*|S3_ACCESS_KEY=vp$(hex 8)|" \
  -e "s|^S3_SECRET_KEY=.*|S3_SECRET_KEY=$(hex 32)|" \
  .env.example > .env
chmod 600 .env
echo "Wrote deploy/.env. Now fill in ACME_EMAIL, RESEND_API_KEY and MAIL_FROM, then keep a copy offline."
