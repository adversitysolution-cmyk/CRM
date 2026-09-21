/**
 * Resets a user's password from the VPS, for when password reset by email
 * isn't available yet (Section 5). Also deletes their other sessions.
 *
 * Usage: npx tsx scripts/reset-password.ts <email> <newPassword>
 */
import { PrismaClient } from "@prisma/client"
import { hashPassword } from "../src/lib/password"

async function main() {
  const [email, newPassword] = process.argv.slice(2)
  if (!email || !newPassword) {
    console.error("Usage: npx tsx scripts/reset-password.ts <email> <newPassword>")
    process.exit(1)
  }
  if (newPassword.length < 10) {
    console.error("Password must be at least 10 characters")
    process.exit(1)
  }

  const prisma = new PrismaClient()
  try {
    const normalizedEmail = email.trim().toLowerCase()
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } })
    if (!user) {
      console.error(`No user found with email ${normalizedEmail}`)
      process.exit(1)
    }

    const passwordHash = await hashPassword(newPassword)
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
    ])

    console.log(`Password reset for ${normalizedEmail}. All existing sessions were logged out.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
