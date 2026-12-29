#!/usr/bin/env bash
# Runs on the server. Usage: release.sh <image-tag | previous>
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./deploy.env; set +a

[ -f backend.env ] || { echo "Missing /opt/tiffin/backend.env. Run deploy/push-backend-env.sh first."; exit 1; }
tag=${1:?image tag}
current=$(cat current_tag 2>/dev/null || true)
if [ "$tag" = previous ]; then
  tag=$(cat previous_tag 2>/dev/null || true)
  [ -n "$tag" ] || { echo "There is no previous release."; exit 1; }
fi

files=(-f docker-compose.prod.yml)
[ -f certs/fullchain.pem ] && files+=(-f docker-compose.https.yml)

aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY" >/dev/null

start() {
  IMAGE_TAG=$1 docker compose "${files[@]}" pull -q &&
  IMAGE_TAG=$1 docker compose "${files[@]}" up -d --wait --wait-timeout 120 --remove-orphans &&
  curl -fsS --retry 5 --retry-connrefused --retry-delay 3 http://127.0.0.1/health >/dev/null
}

if start "$tag"; then
  if [ -n "$current" ] && [ "$current" != "$tag" ]; then echo "$current" > previous_tag; fi
  echo "$tag" > current_tag
  docker image prune -af --filter until=168h >/dev/null
  echo "Released $tag"
else
  echo "Release of $tag failed."
  IMAGE_TAG=$tag docker compose "${files[@]}" logs --tail 40 || true
  if [ -n "$current" ] && [ "$current" != "$tag" ]; then
    echo "Rolling back to $current"
    start "$current" || echo "Rollback failed too."
  fi
  exit 1
fi
