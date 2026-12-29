#!/usr/bin/env bash
# Copies the server secrets from backend/.env to the server, once.
# Usage: deploy/push-backend-env.sh ~/.ssh/tiffin.pem <server-ip>
set -euo pipefail
cd "$(dirname "$0")/.."
key=${1:?key file}; host=${2:?server address}
[ "$(grep -cE '^(SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY)=.' backend/.env)" = 2 ] \
  || { echo "backend/.env needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"; exit 1; }
grep -E '^(SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY|OPENROUTER_API_KEY|OPENROUTER_MODEL)=' backend/.env | tr -d '\r' |
  ssh -i "$key" "ubuntu@$host" \
  "sudo sh -c 'mkdir -p /opt/tiffin; if [ -e /opt/tiffin/backend.env ]; then echo \"backend.env already exists; not overwritten.\"; exit 1; fi; umask 077; cat > /opt/tiffin/backend.env; echo Saved.'"
