import "server-only"
import nodemailer from "nodemailer"

let transporter: ReturnType<typeof nodemailer.createTransport> | null | undefined

/**
 * Lazily builds the SMTP transporter from env vars. Returns null when SMTP
 * isn't configured (local dev) so callers can fall back to a console log
 * instead of throwing.
 */
function getTransporter() {
  if (transporter !== undefined) return transporter

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    transporter = null
    return transporter
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  })
  return transporter
}

export async function sendMail(opts: { to: string; subject: string; html: string; text: string }) {
  const client = getTransporter()
  const from = process.env.SMTP_FROM || "LeadHub <no-reply@leadhub.local>"

  if (!client) {
    console.log(
      JSON.stringify({
        event: "email_not_sent_smtp_unconfigured",
        to: opts.to,
        subject: opts.subject,
      })
    )
    return
  }

  await client.sendMail({ from, to: opts.to, subject: opts.subject, html: opts.html, text: opts.text })
}

export async function sendAccountDeletedEmail(to: string, orgName: string) {
  const supportEmail = process.env.ADMIN_SUPPORT_EMAIL || "support@leadhub.local"
  const subject = `Your LeadHub account has been deleted`
  const text = `Hi,\n\nYour LeadHub workspace "${orgName}" and all of its data have been deleted by a platform administrator.\n\nIf you believe this was a mistake or have questions, please contact us at ${supportEmail}.\n\n— LeadHub`
  const html = `
    <div style="font-family: -apple-system, Segoe UI, sans-serif; color: #1a1a1a; max-width: 480px;">
      <p>Hi,</p>
      <p>Your LeadHub workspace <strong>${escapeHtml(orgName)}</strong> and all of its data have been deleted by a platform administrator.</p>
      <p>If you believe this was a mistake or have questions, please contact us at
        <a href="mailto:${supportEmail}">${supportEmail}</a>.
      </p>
      <p>— LeadHub</p>
    </div>
  `
  await sendMail({ to, subject, html, text })
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}
