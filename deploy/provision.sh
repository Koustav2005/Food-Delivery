#!/usr/bin/env bash
# Creates or updates the AWS resources in cloudformation.yml. Costs money.
set -euo pipefail
cd "$(dirname "$0")"
region=${AWS_REGION:-ap-south-1}
stack=${STACK:-tiffin}
type=${INSTANCE_TYPE:-t3.micro}

account=$(aws sts get-caller-identity --query Account --output text)
my_ip=$(curl -fsS https://checkip.amazonaws.com | tr -d '\r\n')
vpc=$(aws ec2 describe-vpcs --region "$region" --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
[ "$vpc" != None ] || { echo "No default VPC in $region."; exit 1; }
subnet=$(aws ec2 describe-subnets --region "$region" --filters Name=vpc-id,Values="$vpc" Name=default-for-az,Values=true --query 'Subnets[0].SubnetId' --output text)

params=("InstanceType=$type" "SshCidr=$my_ip/32" "VpcId=$vpc" "SubnetId=$subnet" "GitHubRepo=${GITHUB_REPO:-Koustav2005/Food-Delivery}")
# Decide about the GitHub login provider only on first creation; updates keep the earlier choice.
if ! aws cloudformation describe-stacks --region "$region" --stack-name "$stack" >/dev/null 2>&1; then
  if aws iam list-open-id-connect-providers --output text | grep -q token.actions.githubusercontent.com; then
    params+=("CreateOidcProvider=false")
  fi
fi

echo "Account $account, region $region, stack $stack"
echo "Will create: 1 x $type, 16 GB disk, 1 Elastic IP, 2 ECR repositories, security group, 2 IAM roles."
echo "Estimated cost: about 14 USD a month while it exists. SSH allowed only from $my_ip."
read -r -p "Type yes to create these billable resources: " answer
[ "$answer" = yes ] || exit 1

if ! aws ec2 describe-key-pairs --region "$region" --key-names tiffin >/dev/null 2>&1; then
  mkdir -p ~/.ssh
  [ ! -e ~/.ssh/tiffin.pem ] || { echo "~/.ssh/tiffin.pem exists; move it first."; exit 1; }
  (umask 077; aws ec2 create-key-pair --region "$region" --key-name tiffin --query KeyMaterial --output text > ~/.ssh/tiffin.pem)
fi

aws cloudformation deploy --region "$region" --stack-name "$stack" --template-file cloudformation.yml \
  --capabilities CAPABILITY_NAMED_IAM --parameter-overrides "${params[@]}"
aws cloudformation describe-stacks --region "$region" --stack-name "$stack" \
  --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
