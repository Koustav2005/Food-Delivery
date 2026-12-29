#!/usr/bin/env bash
# Run ON the server, after one successful release and after the domain points here.
# Usage: sudo bash enable-https.sh example.com you@example.com
set -euo pipefail
domain=${1:?domain}; email=${2:?email for expiry notices}
apt-get update -q && apt-get install -yq certbot
cat > /etc/letsencrypt-tiffin-hook.sh <<HOOK
#!/bin/sh
# Nginx runs as user 101 and cannot read Let's Encrypt's own files.
install -o 101 -g 101 -m 644 /etc/letsencrypt/live/$domain/fullchain.pem /opt/tiffin/certs/fullchain.pem
install -o 101 -g 101 -m 600 /etc/letsencrypt/live/$domain/privkey.pem /opt/tiffin/certs/privkey.pem
docker ps -q --filter name=tiffin-frontend | xargs -r docker restart >/dev/null
HOOK
chmod +x /etc/letsencrypt-tiffin-hook.sh
certbot certonly --webroot -w /opt/tiffin/acme -d "$domain" -m "$email" --agree-tos --non-interactive \
  --deploy-hook /etc/letsencrypt-tiffin-hook.sh
echo "Certificate ready. Deploy again with PUBLIC_ORIGIN=https://$domain"
