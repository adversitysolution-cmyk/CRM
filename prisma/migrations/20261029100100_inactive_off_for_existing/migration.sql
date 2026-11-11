-- Workspaces that already exist keep working exactly as they do today: automatic "inactive" starts switched off for them
-- (an owner turns it on in Settings). New workspaces start with it on, at 90 days.
UPDATE "Organization" SET "dormantAfterDays" = 0;
