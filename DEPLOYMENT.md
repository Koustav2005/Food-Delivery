# Deploying Tiffin to AWS

## Architecture

    Browser ── 80/443 ──> [ EC2: Nginx container ] ── private network ──> [ Node container :4000 ]
       │                        serves the React build                          │
       └──────────────── Supabase (auth, database, realtime, storage) <─────────┘

- **frontend**: multi-stage build, then unprivileged Nginx (user 101). Serves the app, gzips,
  caches hashed assets, and forwards `/socket.io/`, `/health` and the four API paths to the backend.
- **backend**: `node:24-alpine`, user `node`, no published port.
- Run **exactly one** backend. Dispatch, socket rooms and simulated trips live in its memory.
  Stop any local backend that uses the same Supabase project, or offers are sent twice.
- A release restarts the containers, so expect a few seconds of downtime.

## Environment variables

| Name | Where | Secret |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | root `.env`; GitHub variables | No, they are in the JavaScript |
| `PUBLIC_ORIGIN` | root `.env`; GitHub variable; no trailing slash | No |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | `backend/.env`; server `/opt/tiffin/backend.env` | **Yes** |
| `OPENROUTER_API_KEY` (optional), `OPENROUTER_MODEL` | `backend/.env`; server `/opt/tiffin/backend.env` | **Yes** |

The server secrets are never in an image, in git or in GitHub.

To switch on AI on an existing server, add `OPENROUTER_API_KEY=...` with `sudo nano /opt/tiffin/backend.env`, then deploy the current tag again.

## Run locally

Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), copy
`.env.example` to `.env`, fill it in, then from the project folder:

    docker compose build
    docker compose up -d
    docker compose ps          # both should say (healthy)
    docker compose logs -f
    docker compose down

Open http://localhost:8088. Add that address to Supabase (Authentication > URL Configuration).

Check: sign in, refresh on `/orders`, place an order, mark it ready, accept it as a partner,
watch tracking move. To check restarts, `docker compose restart backend` and reload the page.

## Before putting it on the internet

1. **The API has no sign-in checks.** `/orders/:id/ready|pickup|deliver`, `/offers/:id/respond`
   and socket room joins trust whatever the caller sends. Add authentication first.
2. Run the pending SQL migrations (`docs/PROGRESS.md`).
3. The sign-in page shows made-up statistics.

## Cost (Mumbai, estimate, before tax)

| Item | USD a month |
|---|---|
| t3.micro, running all month (about 0.0112/hour) | 8.20 |
| Public IPv4 address (0.005/hour) | 3.65 |
| 16 GB gp3 disk | 1.50 |
| ECR storage, data transfer at low traffic | under 1 |
| **Total** | **about 14** |

Confirm on the [AWS pricing calculator](https://calculator.aws). New accounts may have free credits.
The images are built on GitHub or your PC, so 1 GB of memory (plus swap) is enough to run them.

## First deployment

Run these in Git Bash from the project folder.

1. Install the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).
2. Sign in with `aws configure sso` (preferred) or `aws configure`. Type keys only there.
   Check with `aws sts get-caller-identity`.
3. `bash deploy/provision.sh` — shows the resources and cost, and waits for you to type `yes`.
   Note `InstanceId`, `PublicIp`, `PublicOrigin` and `DeployRoleArn`.
4. Wait about three minutes, then copy the server secrets:
   `bash deploy/push-backend-env.sh ~/.ssh/tiffin.pem <PublicIp>`
5. Build and push (needs Docker): put the real values in `.env`, then `bash deploy/build-push.sh`
6. `INSTANCE_ID=<id> PUBLIC_ORIGIN=<origin> bash deploy/ssm-deploy.sh <tag>`
7. In Supabase set the Site URL and redirect URL to `<origin>`.

Without Docker on your PC, do steps 1 to 4, set up CI/CD below, and let GitHub build.

## HTTPS

Plain HTTP is **for testing only**: browsers block location and notifications on it, and the page
can be tampered with in transit. With a domain:

1. Point an `A` record at `PublicIp`.
2. `scp -i ~/.ssh/tiffin.pem deploy/enable-https.sh ubuntu@<PublicIp>:` then
   `ssh -i ~/.ssh/tiffin.pem ubuntu@<PublicIp> sudo bash enable-https.sh <domain> <your-email>`
3. Change `PUBLIC_ORIGIN` to `https://<domain>` (GitHub variable, Supabase URLs) and deploy again.

Certbot renews automatically and restarts Nginx.

## CI/CD

`.github/workflows/deploy.yml` runs on every push to `main`: tests, image build, a container smoke
test, push to ECR, release, public health check. A failed release goes back to the previous tag.
It signs in to AWS with OIDC, so there are no AWS keys in GitHub.

In GitHub: Settings > Secrets and variables > Actions > **Variables**, add `AWS_ROLE_ARN`,
`INSTANCE_ID`, `PUBLIC_ORIGIN`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
Until `AWS_ROLE_ARN` exists, only the tests run. Anyone who can push to `main` can run commands
on the server, so protect that branch.

## Operating

Update: push to `main`, or repeat steps 5 and 6.

Roll back:

    INSTANCE_ID=<id> PUBLIC_ORIGIN=<origin> bash deploy/ssm-deploy.sh previous

On the server (`ssh -i ~/.ssh/tiffin.pem ubuntu@<PublicIp>`):

    sudo docker ps
    sudo docker logs -f tiffin-backend-1
    sudo docker stats --no-stream
    cat /opt/tiffin/current_tag /opt/tiffin/previous_tag

To change a secret, edit `/opt/tiffin/backend.env` with `sudo nano`, then deploy the current tag.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `CORS blocked origin` in backend logs | `PUBLIC_ORIGIN` differs from the address in the browser |
| 502 from Nginx | Backend not healthy: check its logs |
| Page loads, data does not | Wrong `VITE_SUPABASE_*` values at build time; rebuild |
| Sign-in returns to localhost | Supabase redirect URL not updated |
| SSH times out | Your IP changed; run `provision.sh` again |
| SSM command fails at once | Server still starting; wait and retry |

The health check shows that the server is up, not that Supabase keys are right. Check the logs after
the first release.

## Stop or delete

Pause (disk and IP are still billed, about 5 USD a month):

    aws ec2 stop-instances --region ap-south-1 --instance-ids <id>

Delete everything, including the server's secrets file and the stored images. This cannot be undone:

    aws cloudformation delete-stack --region ap-south-1 --stack-name tiffin
    aws ec2 delete-key-pair --region ap-south-1 --key-name tiffin

Supabase is not affected.
