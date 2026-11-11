#!/bin/sh
# Builds and starts (or updates) LeadHub. Run on the server as the crm user from ~/leadhub:  sh app/deploy/vps/deploy.sh
set -eu
ROOT="$HOME/leadhub"
cd "$ROOT"
cp app/deploy/vps/docker-compose.yml app/deploy/vps/worker.sh .
mkdir -p backups
echo "== building the app (memory-limited)"
sh app/deploy/vps/build.sh
echo "== making the images"
docker compose build app
docker compose --profile tools build migrate
echo "== database"
docker compose up -d db
docker compose --profile tools run --rm migrate
echo "== starting"
docker compose up -d app worker backup
for i in $(seq 1 40); do
  state="$(docker inspect -f '{{.State.Health.Status}}' leadhub-app-1 2>/dev/null || echo starting)"
  [ "$state" = "healthy" ] && { echo "app is healthy"; exit 0; }
  sleep 3
done
echo "app did not become healthy in time"; docker compose logs --tail 40 app; exit 1
