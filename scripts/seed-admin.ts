/**
 * Creates (or promotes) a LeadHub platform administrator.
 *
 * Usage:
 *   npx tsx scripts/seed-admin.ts <email> [name]
 *
 * If the email already belongs to a user, that user is promoted to
 * isSuperAdmin and their password is left untouched. Otherwise a new user
 * is created with a freshly generated password, printed once to stdout.
 */
import { randomBytes } from "node:crypto"
import { PrismaClient } from "@prisma/client"
import { hashPassword } from "../src/lib/password"

function generatePassword(): string {
  return randomBytes(18).toString("base64url")
}

async function main() {
  const [email, name] = process.argv.slice(2)
  if (!email) {
    console.error("Usage: npx tsx scripts/seed-admin.ts <email> [name]")
    process.exit(1)
  }

  const normalizedEmail = email.trim().toLowerCase()
  const prisma = new PrismaClient()

  try {
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } })

    if (existing) {
      if (existing.isSuperAdmin) {
        console.log(`${normalizedEmail} is already a super admin. No changes made.`)
        return
      }
      await prisma.user.update({ where: { id: existing.id }, data: { isSuperAdmin: true } })
      console.log(`Promoted existing user ${normalizedEmail} to super admin.`)
      console.log("Their existing password was left unchanged.")
      return
    }

    const password = generatePassword()
    const passwordHash = await hashPassword(password)
    await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name?.trim() || "Platform Admin",
        passwordHash,
        isSuperAdmin: true,
      },
    })

    console.log("Super admin account created:")
    console.log(`  URL:      /admin/login`)
    console.log(`  Email:    ${normalizedEmail}`)
    console.log(`  Password: ${password}`)
    console.log("\nThis password is shown once. Store it in a password manager now.")
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
