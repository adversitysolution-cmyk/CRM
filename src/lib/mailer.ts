import "server-only"
import nodemailer from "nodemailer"
import { escapeHtml } from "@/lib/html"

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

/** True when the server has an SMTP account to send through. Without one, no email can leave, whatever the workspace sets up. */
export function emailSendingConfigured(): boolean {
  return getTransporter() !== null
}

export type SendMailResult =
  | { ok: true; messageId?: string }
  // permanent: the recipient's server rejected the address for good (e.g. 550 user unknown), so retrying is pointless.
  | { ok: false; reason: "not_configured" | "send_failed"; message: string; permanent?: boolean }

/** True for a hard "this recipient will never work" answer at the RCPT TO step (not a full mailbox or a temporary error). */
export function isPermanentRecipientFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const { command, responseCode } = error as { command?: unknown; responseCode?: unknown }
  return command === "RCPT TO" && typeof responseCode === "number" && responseCode >= 500 && responseCode < 600 && responseCode !== 552
}

export async function sendMail(opts: {
  to: string | { name: string; address: string }
  subject: string
  html: string
  text: string
  from?: string | { name: string; address: string }
  replyTo?: string
  headers?: Record<string, string>
  attachments?: { filename: string; content: Buffer; contentType: string }[]
}): Promise<SendMailResult> {
  const client = getTransporter()
  const from = opts.from || process.env.SMTP_FROM || "LeadHub <no-reply@leadhub.local>"

  if (!client) {
    console.log(
      JSON.stringify({
        event: "email_not_sent_smtp_unconfigured",
        to: opts.to,
        subject: opts.subject,
      })
    )
    return { ok: false, reason: "not_configured", message: "SMTP isn't configured yet." }
  }

  try {
    const info = await client.sendMail({
      from,
      replyTo: opts.replyTo,
      headers: opts.headers,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      attachments: opts.attachments,
    })
    return { ok: true, messageId: info.messageId }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown SMTP error"
    console.error(JSON.stringify({ event: "email_send_failed", to: opts.to, error: message }))
    return { ok: false, reason: "send_failed", message, permanent: isPermanentRecipientFailure(err) }
  }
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

/** Sends a new client's owner their workspace credentials after a platform admin onboards them. */
export async function sendClientWelcomeEmail(opts: {
  to: string
  ownerName: string
  orgName: string
  tempPassword: string
  loginUrl: string
}): Promise<SendMailResult> {
  const subject = `Your LeadHub workspace "${opts.orgName}" is ready`
  const text = `Hi ${opts.ownerName},\n\nYour LeadHub CRM workspace "${opts.orgName}" has been set up.\n\nLog in at: ${opts.loginUrl}\nEmail: ${opts.to}\nTemporary password: ${opts.tempPassword}\n\nYou'll be asked to set a new password the first time you log in.\n\n— LeadHub`
  const html = `
    <div style="font-family: -apple-system, Segoe UI, sans-serif; color: #1a1a1a; max-width: 480px;">
      <p>Hi ${escapeHtml(opts.ownerName)},</p>
      <p>Your LeadHub CRM workspace <strong>${escapeHtml(opts.orgName)}</strong> has been set up.</p>
      <p style="margin: 20px 0; padding: 16px; background: #FAF8F5; border: 1px solid #E2DFD8; border-radius: 12px;">
        <strong>Log in:</strong> <a href="${opts.loginUrl}">${opts.loginUrl}</a><br/>
        <strong>Email:</strong> ${escapeHtml(opts.to)}<br/>
        <strong>Temporary password:</strong> <code>${escapeHtml(opts.tempPassword)}</code>
      </p>
      <p>You'll be asked to set a new password the first time you log in.</p>
      <p>— LeadHub</p>
    </div>
  `
  return sendMail({ to: opts.to, subject, html, text })
}

/** Sends an owner-created workspace administrator their first-login credentials. */
export async function sendWorkspaceAdminWelcomeEmail(opts: {
  to: string
  name: string
  orgName: string
  tempPassword: string
  loginUrl: string
}): Promise<SendMailResult> {
  const subject = `You've been added as an administrator on ${opts.orgName}`
  const text = `Hi ${opts.name},\n\nThe owner of ${opts.orgName} added you as a workspace administrator on LeadHub.\n\nSign in at: ${opts.loginUrl}\nEmail: ${opts.to}\nTemporary password: ${opts.tempPassword}\n\nYou'll be asked to set a new password when you first sign in.`
  const html = `
    <div style="font-family: -apple-system, Segoe UI, sans-serif; color: #1a1a1a; max-width: 480px;">
      <p>Hi ${escapeHtml(opts.name)},</p>
      <p>The owner of <strong>${escapeHtml(opts.orgName)}</strong> added you as a workspace administrator on LeadHub.</p>
      <p style="margin: 20px 0; padding: 16px; background: #FAF8F5; border: 1px solid #E2DFD8; border-radius: 12px;">
        <strong>Log in:</strong> <a href="${escapeHtml(opts.loginUrl)}">${escapeHtml(opts.loginUrl)}</a><br/>
        <strong>Email:</strong> ${escapeHtml(opts.to)}<br/>
        <strong>Temporary password:</strong> <code>${escapeHtml(opts.tempPassword)}</code>
      </p>
      <p>You'll be asked to set a new password when you first sign in.</p>
    </div>
  `
  return sendMail({ to: opts.to, subject, html, text })
}

/** Sends a telecaller-authored (optionally AI-drafted) email to a lead. */
export async function sendLeadEmail(opts: {
  to: string
  subject: string
  body: string
  attachments?: { filename: string; content: Buffer; contentType: string }[]
}): Promise<SendMailResult> {
  const html = `
    <div style="font-family: -apple-system, Segoe UI, sans-serif; color: #1a1a1a; max-width: 560px; white-space: pre-wrap;">
      ${escapeHtml(opts.body)}
    </div>
  `
  return sendMail({
    to: opts.to,
    subject: opts.subject,
    text: opts.body,
    html,
    attachments: opts.attachments,
  })
}
