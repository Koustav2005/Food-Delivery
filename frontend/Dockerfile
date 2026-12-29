FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite writes these into the JavaScript at build time, so anyone can read them.
# Only the project URL and the publishable (anon) key belong here.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
# Empty means "same address as the page"; Nginx forwards API calls to the backend.
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_BACKEND_URL=""
RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" \
    || { echo "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY"; exit 1; }
RUN case "$VITE_SUPABASE_PUBLISHABLE_KEY" in sb_secret_*) echo "That is a secret key. Use the publishable key."; exit 1;; esac
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx.app.conf /etc/nginx/snippets/app.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080 8443
HEALTHCHECK --interval=15s --timeout=5s --retries=3 CMD wget -qO /dev/null http://127.0.0.1:8080/nginx-health
