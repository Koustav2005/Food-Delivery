#!/usr/bin/env bash
# Tells the server to release an image, through AWS Systems Manager (no SSH).
# Usage: INSTANCE_ID=i-... PUBLIC_ORIGIN=http://... deploy/ssm-deploy.sh <tag | previous>
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:?image tag}
: "${INSTANCE_ID:?}" "${PUBLIC_ORIGIN:?}"
region=${AWS_REGION:-ap-south-1}
[[ $tag =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Bad tag"; exit 1; }
[[ $PUBLIC_ORIGIN =~ ^https?://[A-Za-z0-9.:-]+$ ]] || { echo "PUBLIC_ORIGIN must look like http://host, with no trailing slash"; exit 1; }
account=$(aws sts get-caller-identity --query Account --output text)
registry="$account.dkr.ecr.$region.amazonaws.com"

# The compose files and release script travel with the command. No secrets do.
bundle=$( { tar -czf - -C deploy docker-compose.prod.yml docker-compose.https.yml release.sh -C ../frontend nginx.https.conf; } | base64 | tr -d '\r\n')

trap 'rm -f .ssm-params.json' EXIT
cat > .ssm-params.json <<JSON
{"commands":[
 "set -e",
 "cloud-init status --wait >/dev/null || true",
 "mkdir -p /opt/tiffin/acme /opt/tiffin/certs",
 "echo $bundle | base64 -d | tar -xzf - -C /opt/tiffin",
 "printf 'ECR_REGISTRY=$registry\\\\nPUBLIC_ORIGIN=$PUBLIC_ORIGIN\\\\nAWS_REGION=$region\\\\n' > /opt/tiffin/deploy.env",
 "bash /opt/tiffin/release.sh $tag"
],"executionTimeout":["600"]}
JSON

id=$(aws ssm send-command --region "$region" --instance-ids "$INSTANCE_ID" \
  --document-name AWS-RunShellScript --parameters file://.ssm-params.json \
  --query Command.CommandId --output text)

status=Pending
for _ in $(seq 1 120); do
  sleep 5
  status=$(aws ssm get-command-invocation --region "$region" --command-id "$id" --instance-id "$INSTANCE_ID" \
    --query Status --output text 2>/dev/null || echo Pending)
  case $status in Pending|InProgress|Delayed) ;; *) break ;; esac
done
aws ssm get-command-invocation --region "$region" --command-id "$id" --instance-id "$INSTANCE_ID" \
  --query '[StandardOutputContent,StandardErrorContent]' --output text
[ "$status" = Success ] || { echo "Deployment status: $status"; exit 1; }
