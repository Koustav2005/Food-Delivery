#!/usr/bin/env bash
# Builds both images and pushes them to ECR from this PC. Usage: deploy/build-push.sh [tag]
set -euo pipefail
cd "$(dirname "$0")/.."
region=${AWS_REGION:-ap-south-1}
tag=${1:-$(git rev-parse --short HEAD)-$(date +%Y%m%d%H%M)}
account=$(aws sts get-caller-identity --query Account --output text)
registry="$account.dkr.ecr.$region.amazonaws.com"
aws ecr get-login-password --region "$region" | docker login --username AWS --password-stdin "$registry"
export IMAGE_PREFIX="$registry/" IMAGE_TAG="$tag"
docker compose build
docker compose push
echo "Pushed tag: $tag"
