import { execSync } from "node:child_process"

export default async function globalSetup() {
  const url = process.env.DATABASE_URL_TEST
  if (!url) {
    throw new Error("DATABASE_URL_TEST must be set to run integration tests")
  }
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  })
}
