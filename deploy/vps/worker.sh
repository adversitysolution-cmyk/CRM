#!/bin/sh
# Calls the app's scheduled jobs. One small container does the work of several, to save memory on a shared server.
# The jobs that should run at a set time (daily at 09:00 India time, weekly on Monday) run once at that minute.
BASE="http://app:3000/api/cron"
[ -n "$CRON_SECRET" ] || { echo "CRON_SECRET is not set"; exit 1; }
call() { curl -fsS -m 120 -X POST "$BASE/$1" -H "Authorization: Bearer $CRON_SECRET" >/dev/null 2>&1 || echo "$(date -u +%FT%TZ) $1 failed"; }
once() { # once <key> <job>: run the job unless it already ran for this key
  [ -f "/tmp/ran-$1" ] || { touch "/tmp/ran-$1"; call "$2"; }
}
tick=0
while :; do
  call campaign-send
  call journeys
  if [ $((tick % 2)) -eq 0 ]; then call meeting-reminders; call ownership; fi
  if [ $((tick % 120)) -eq 0 ]; then call sla-escalation; call waiting-leads-digest; fi
  now=$(date -u +%H%M)
  day=$(date -u +%F)
  if [ "$now" = "0330" ]; then   # 09:00 in India
    once "daily-$day-fu" follow-up-reminders
    once "daily-$day-rc" reconnect-leads
    once "daily-$day-rz" recycle-leads
    once "daily-$day-sr" subscription-reminders
    if [ "$(date -u +%u)" = "1" ]; then once "weekly-$day" performance-summary; fi
    find /tmp -name 'ran-*' -mtime +2 -delete 2>/dev/null
  fi
  tick=$((tick + 1))
  sleep 30
done
