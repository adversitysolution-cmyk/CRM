#!/bin/sh
# Builds the app inside a container that is held to a fixed amount of memory, so a build can never starve the other
# things running on this server. Safe to run again: dependencies and the Next.js cache are kept, so later builds are quick.
set -eu
ROOT="$HOME/leadhub"
APP="$ROOT/app"
CACHE="$ROOT/cache"
mkdir -p "$CACHE/npm" "$CACHE/home"
APP_URL="$(grep -E '^APP_URL=' "$ROOT/.env" | cut -d= -f2- | tr -d '"')"
[ -n "$APP_URL" ] || { echo "APP_URL is missing from $ROOT/.env"; exit 1; }

docker build -q -t leadhub-builder -f "$APP/deploy/vps/Dockerfile.builder" "$APP/deploy/vps" >/dev/null

docker run --rm --name leadhub-build \
  --user "$(id -u):$(id -g)" \
  --memory=2300m --memory-swap=3300m --cpus=3 \
  -e HOME=/cache/home -e npm_config_cache=/cache/npm \
  -e NODE_OPTIONS=--max-old-space-size=1700 \
  -e NEXT_TELEMETRY_DISABLED=1 -e SKIP_ENV_VALIDATION=1 \
  -e DATABASE_URL=postgresql://dummy:dummy@localhost:5432/dummy \
  -e ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
  -e APP_URL="$APP_URL" \
  -v "$APP:/app" -v "$CACHE:/cache" -w /app leadhub-builder \
  sh -c '
    set -eu
    if [ ! -d node_modules ] || ! cmp -s package-lock.json /cache/package-lock.seen; then
      # npm install, not npm ci: the lock file was made on a Mac and lacks a couple of Linux-only extras that npm install adds.
      npm install --no-audit --no-fund
      cp package-lock.json /cache/package-lock.seen
    fi
    npx prisma generate
    npm run build
  '
