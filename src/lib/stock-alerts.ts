import "server-only"
import { prisma } from "@/lib/db"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { sendMail } from "@/lib/mailer"
import { notify } from "@/lib/notifications"
import { formatINR } from "@/lib/currency"
import { formatDayShort } from "@/lib/timezone"
import { displayCustomValue } from "@/lib/custom-fields"
import { MAX_SEND_PER_ACTION, checkSelection, repeatCutoff, type WaitingPerson } from "@/lib/stock-alert"
import { buildStockAlertEmail } from "@/lib/stock-alert-email"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { alertWhatsAppReady, type AlertKindKey } from "@/lib/stock-alert-whatsapp-service"
import { chooseChannel, isWorthTellingAbout, resolveAlertValues, whatsappReach, type AlertContext } from "@/lib/stock-alert-whatsapp"
import { sendWhatsAppTemplate } from "@/lib/whatsapp/service"
import { buildSendComponents, renderBody } from "@/lib/whatsapp/templates"
import { ensureLink, linkUrl } from "@/lib/tracked-links"

export type WaitingContext = {
  product: { id: string; name: string; productUrl: string | null; paused: boolean }
  variant: { id: string; label: string; stock: number; price: number | null }
  people: WaitingPerson[]
}

/**
 * Everyone who asked about a product and would take this version, in the order they asked, with whether they can be emailed.
 * Always worked out fresh, so the screen and the send step can never disagree.
 */
export async function loadWaiting(organizationId: string, variantId: string, timeZone: string, kind: AlertKindKey = "restock"): Promise<WaitingContext | null> {
  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, archivedAt: null, product: { organizationId, deletedAt: null } },
    select: {
      id: true, label: true, stockOnHand: true, price: true,
      product: { select: { id: true, name: true, productUrl: true, status: true, variants: { where: { archivedAt: null }, select: { id: true, label: true, stockOnHand: true } } } },
    },
  })
  if (!variant) return null
  const siblings = variant.product.variants
  const interests = await prisma.leadInterest.findMany({
    where: { organizationId, productId: variant.product.id, OR: [{ variantIds: { isEmpty: true } }, { variantIds: { has: variant.id } }] },
    orderBy: { createdAt: "asc" },
    take: 500,
    include: { lead: { select: { id: true, name: true, email: true, phone: true } } },
  })
  // People who asked through a QR code or an import and are waiting for this version. They are not leads, but they are told the same way.
  const enquiries = await prisma.productEnquiry.findMany({
    where: { organizationId, status: "OPEN", outcome: "OUT_OF_STOCK", productId: variant.product.id, variantIds: { has: variant.id } },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: { id: true, name: true, email: true, emailNormalized: true, phone: true, createdAt: true, consentEmail: true, variantIds: true },
  })
  const emails = [...new Set([...interests.flatMap((item) => (item.lead.email ? [item.lead.email.trim().toLowerCase()] : [])), ...enquiries.flatMap((item) => (item.emailNormalized ? [item.emailNormalized] : []))])]
  const [suppressed, unsubscribed, recent] = await Promise.all([
    emails.length ? prisma.campaignSuppression.findMany({ where: { organizationId, emailNormalized: { in: emails } }, select: { emailNormalized: true } }) : [],
    emails.length ? prisma.emailConsent.findMany({ where: { organizationId, status: "UNSUBSCRIBED", emailNormalized: { in: emails } }, select: { emailNormalized: true } }) : [],
    prisma.stockAlertRecipient.findMany({
      where: { organizationId, productId: variant.product.id, status: "SENT", sentAt: { gte: repeatCutoff(new Date()) }, OR: [{ leadId: { in: interests.map((item) => item.leadId) } }, { enquiryId: { in: enquiries.map((item) => item.id) } }] },
      select: { leadId: true, enquiryId: true, sentAt: true },
      orderBy: { sentAt: "desc" },
    }),
  ])
  const blocked = new Set([...suppressed, ...unsubscribed].map((row) => row.emailNormalized))
  // WhatsApp is only used when it is set up for this kind of alert. Who may be messaged is checked per person.
  const whatsappSetup = await alertWhatsAppReady(organizationId, kind)
  const country = countryForTimeZone(timeZone)
  const toE164 = (raw: string | null | undefined) => {
    if (!raw) return null
    const checked = checkPhone(raw, country)
    return checked.ok ? checked.e164 : null
  }
  const phones = [...new Set([...interests.map((item) => toE164(item.lead.phone)), ...enquiries.map((item) => toE164(item.phone))].filter((phone): phone is string => !!phone))]
  const contacts = whatsappSetup && phones.length ? await prisma.whatsAppContact.findMany({ where: { organizationId, phone: { in: phones } }, select: { phone: true, blockedAt: true, optOutAt: true, notOnWhatsAppAt: true, optInAt: true, lastInboundAt: true } }) : []
  const contactByPhone = new Map(contacts.map((contact) => [contact.phone, contact]))
  const reachOf = (phone: string | null) => (!whatsappSetup ? { ok: false as const, reason: "" } : !phone ? { ok: false as const, reason: "No usable phone number" } : whatsappReach(contactByPhone.get(phone) ?? null))
  const toldOn = new Map<string, Date>()
  for (const row of recent) {
    const key = row.leadId ?? (row.enquiryId ? `enq:${row.enquiryId}` : null)
    if (key && row.sentAt && !toldOn.has(key)) toldOn.set(key, row.sentAt)
  }
  const labelOf = new Map(siblings.map((item) => [item.id, item.label || "Standard"]))

  const people: WaitingPerson[] = interests.map((item) => {
    const email = item.lead.email?.trim() || null
    const wantsIds = item.variantIds.filter((id) => labelOf.has(id))
    const pool = wantsIds.length ? siblings.filter((sibling) => wantsIds.includes(sibling.id)) : siblings
    const couldBuyElsewhere = pool.some((sibling) => sibling.id !== variant.id && sibling.stockOnHand > 0)
    const phone = toE164(item.lead.phone)
    const wa = reachOf(phone)
    const emailProblem = !email ? "No email address" : blocked.has(email.toLowerCase()) ? "Unsubscribed or blocked address" : null
    let state: WaitingPerson["state"] = "ready"
    let reason: string | null = null
    if (emailProblem && !wa.ok) { state = "blocked"; reason = whatsappSetup && wa.reason ? `${emailProblem}. ${wa.reason}` : emailProblem }
    else if (toldOn.has(item.leadId)) { state = "notified"; reason = `Already told on ${formatDayShort(toldOn.get(item.leadId)!, timeZone)}` }
    return {
      interestId: item.id,
      leadId: item.leadId,
      name: item.lead.name ?? email ?? item.lead.phone ?? "Customer",
      email: emailProblem ? null : email,
      phone,
      whatsapp: wa.ok,
      wants: wantsIds.length ? wantsIds.map((id) => labelOf.get(id)).join(", ") : "Any version",
      askedAt: item.createdAt,
      state,
      reason,
      couldBuyElsewhere: kind === "priceDrop" ? false : couldBuyElsewhere,
    }
  })
  for (const enquiry of enquiries) {
    const key = `enq:${enquiry.id}`
    const email = enquiry.email?.trim() || null
    const pool = enquiry.variantIds.filter((id) => labelOf.has(id))
    const couldBuyElsewhere = siblings.some((sibling) => sibling.id !== variant.id && pool.includes(sibling.id) && sibling.stockOnHand > 0)
    const phone = toE164(enquiry.phone)
    const wa = reachOf(phone)
    const emailProblem = !email ? "No email address" : !enquiry.consentEmail ? "Has not agreed to emails" : blocked.has(email.toLowerCase()) ? "Unsubscribed or blocked address" : null
    let state: WaitingPerson["state"] = "ready"
    let reason: string | null = null
    if (emailProblem && !wa.ok) { state = "blocked"; reason = whatsappSetup && wa.reason ? `${emailProblem}. ${wa.reason}` : emailProblem }
    else if (toldOn.has(key)) { state = "notified"; reason = `Already told on ${formatDayShort(toldOn.get(key)!, timeZone)}` }
    people.push({ interestId: enquiry.id, leadId: key, name: enquiry.name ?? email ?? "Someone", email: emailProblem ? null : email, phone, whatsapp: wa.ok, wants: "Asked through a QR code or import", askedAt: enquiry.createdAt, state, reason, couldBuyElsewhere: kind === "priceDrop" ? false : couldBuyElsewhere })
  }
  people.sort((a, b) => a.askedAt.getTime() - b.askedAt.getTime())
  return {
    product: { id: variant.product.id, name: variant.product.name, productUrl: variant.product.productUrl, paused: variant.product.status === "PAUSED" },
    variant: { id: variant.id, label: variant.label, stock: variant.stockOnHand, price: variant.price === null ? null : Number(variant.price) },
    people,
  }
}

/**
 * Called when stock arrives for a version that people are waiting for. A draft alert is opened and owners and admins are told.
 * When the stock was received (not just corrected), everyone who can be emailed and would take this exact version is emailed
 * right away, up to one batch; anyone left over stays on the alert for an owner or admin to send. The repeat rule, unsubscribes
 * and paused products are all respected, because the same live checks as a manual send run here.
 */
export async function maybeCreateRestockAlert({ organizationId, variantId, userId, timeZone, automatic = false }: { organizationId: string; variantId: string; userId: string | null; timeZone: string; automatic?: boolean }) {
  const waiting = await loadWaiting(organizationId, variantId, timeZone)
  if (!waiting) return null
  // A paused product never opens alerts: pausing means "do not tell anyone about this right now".
  if (waiting.product.paused) return null
  const ready = waiting.people.filter((person) => person.state === "ready" && !person.couldBuyElsewhere)
  if (ready.length === 0) return null

  const open = await prisma.stockAlert.findFirst({ where: { organizationId, variantId, status: "OPEN" }, select: { id: true } })
  const alert = open
    ? await prisma.stockAlert.update({ where: { id: open.id }, data: { stockWhenCreated: waiting.variant.stock } })
    : await prisma.stockAlert.create({ data: { organizationId, productId: waiting.product.id, variantId, stockWhenCreated: waiting.variant.stock, createdById: userId } })

  let sentNow = 0
  let failedNow = 0
  if (automatic) {
    const [organization, sender] = await Promise.all([
      prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, timezone: true } }),
      userId
        ? prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } })
        : prisma.membership.findFirst({ where: { organizationId, role: "OWNER", user: { active: true } }, select: { user: { select: { id: true, email: true } } } }).then((row) => row?.user ?? null),
    ])
    if (organization && sender) {
      const result = await sendStockAlert({ organization, user: sender, alertId: alert.id, leadIds: ready.slice(0, MAX_SEND_PER_ACTION).map((person) => person.leadId), note: null })
      if (result.ok) { sentNow = result.sent; failedNow = result.failed }
    }
  }
  const left = ready.length - sentNow

  const admins = await prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
  const title = `${waiting.product.name}${waiting.variant.label ? ` (${waiting.variant.label})` : ""} is back in stock`
  const plural = (n: number) => `${n} ${n === 1 ? "person" : "people"}`
  const body = sentNow > 0
    ? `${waiting.variant.stock} in stock. We told ${plural(sentNow)} who were waiting.${left > 0 ? ` ${plural(left)} still ${left === 1 ? "waits" : "wait"}: open this to send.` : ""}${failedNow > 0 ? ` ${failedNow} message${failedNow === 1 ? "" : "s"} could not be sent.` : ""}`
    : `${waiting.variant.stock} in stock and ${plural(ready.length)} ${ready.length === 1 ? "is" : "are"} waiting. Choose who to tell.${automatic ? " The automatic message could not be sent, so nothing went out yet." : " Nothing is sent until you approve it."}`
  await Promise.all(
    admins.map(({ userId: recipientId }) =>
      notify({
        recipientId,
        organizationId,
        type: "stock_alert",
        priority: "IMPORTANT",
        title,
        body,
        href: `/dashboard/products/alerts/${alert.id}`,
        dedupeKey: `stock-alert:${alert.id}:${recipientId}:${sentNow}`,
      }),
    ),
  )
  return alert
}

const linkUrlOf = (link: { token: string }) => linkUrl("PRODUCT", link.token)

export const alertKindKey = (kind: "RESTOCK" | "PRICE_DROP"): AlertKindKey => (kind === "PRICE_DROP" ? "priceDrop" : "restock")

export function senderAddress() {
  const raw = process.env.SMTP_FROM || ""
  const match = raw.match(/<([^>]+)>/)
  return (match ? match[1] : raw).trim()
}

export type SendAlertResult = { ok: true; sent: number; failed: number; rejected: { leadId: string; reason: string }[] } | { ok: false; message: string }

/**
 * Sends the alert to the people an owner or admin picked, and only them. The picks are checked again here against the live waiting list,
 * the live stock, unsubscribes and the repeat rule, so a stale screen cannot send to someone who should not get it.
 */
export async function sendStockAlert({
  organization,
  user,
  alertId,
  leadIds,
  note,
}: {
  organization: { id: string; name: string; timezone: string }
  user: { id: string; email: string }
  alertId: string
  leadIds: string[]
  note: string | null
}): Promise<SendAlertResult> {
  if (leadIds.length === 0) return { ok: false, message: "Choose at least one person" }
  if (leadIds.length > MAX_SEND_PER_ACTION) return { ok: false, message: `You can send to up to ${MAX_SEND_PER_ACTION} people at a time` }
  const alert = await prisma.stockAlert.findFirst({ where: { id: alertId, organizationId: organization.id, status: "OPEN" }, select: { id: true, variantId: true, kind: true, oldPrice: true, newPrice: true } })
  if (!alert) return { ok: false, message: "This alert is closed" }
  const kindKey = alertKindKey(alert.kind)
  const waiting = await loadWaiting(organization.id, alert.variantId, organization.timezone, kindKey)
  if (!waiting) return { ok: false, message: "This product is no longer available" }
  if (waiting.product.paused) return { ok: false, message: "This product is paused, so no alerts can be sent. Make it active again to send them" }
  if (waiting.variant.stock <= 0) return { ok: false, message: "It is out of stock again, so there is nothing to tell people about" }

  const { sendable, rejected } = checkSelection(leadIds, waiting.people)
  if (sendable.length === 0) return { ok: false, message: rejected[0]?.reason ?? "Nobody you chose can be reached" }

  const product = await prisma.product.findUnique({
    where: { id: waiting.product.id },
    select: { specValues: true, type: { select: { id: true } }, images: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } } },
  })
  const fields = product?.type
    ? await prisma.customField.findMany({ where: { organizationId: organization.id, entity: "PRODUCT", productTypeId: product.type.id, archivedAt: null, variantOption: false }, orderBy: { position: "asc" } })
    : []
  const specs = (product?.specValues ?? {}) as Record<string, unknown>
  const details = fields.flatMap((field) => {
    const value = displayCustomValue({ type: field.type }, specs[field.key])
    return value ? [{ label: field.label, value }] : []
  })
  const base = campaignPublicBase()
  const imageUrl = product?.images[0] ? `${base}/api/product-images/${product.images[0].fileId}` : null
  const price = waiting.variant.price === null ? null : formatINR(waiting.variant.price, { maximumFractionDigits: 0 })
  const fromAddress = senderAddress()

  const whatsapp = await alertWhatsAppReady(organization.id, kindKey)
  const oldPriceText = alert.oldPrice === null ? null : formatINR(Number(alert.oldPrice), { maximumFractionDigits: 0 })
  // The price quoted is always the live one, even if the alert was opened when it was different.
  const priceText = price

  let sent = 0
  let failed = 0
  for (const person of sendable) {
    const isEnquiry = person.leadId.startsWith("enq:")
    const leadId = isEnquiry ? null : person.leadId
    const baseRecipient = { alertId: alert.id, organizationId: organization.id, productId: waiting.product.id, variantId: alert.variantId, leadId, enquiryId: isEnquiry ? person.leadId.slice(4) : null, name: person.name, sentById: user.id }
    let told = false

    // WhatsApp first: it gets read. If it cannot be sent for any reason, the same person is emailed instead, when they have an email.
    if (whatsapp && person.whatsapp && person.phone) {
      const link = leadId ? linkUrlOf(await ensureLink({ organizationId: organization.id, leadId, createdById: user.id, kind: "PRODUCT", productId: waiting.product.id })) : waiting.product.productUrl
      const context: AlertContext = { name: person.name === person.email ? null : person.name, company: organization.name, product: waiting.product.name, version: waiting.variant.label, price: priceText, oldPrice: oldPriceText, link }
      const values = resolveAlertValues(whatsapp.content.variables ?? [], whatsapp.setup, context)
      const built = buildSendComponents(whatsapp.content, values)
      const recipient = await prisma.stockAlertRecipient.create({ data: { ...baseRecipient, channel: "WHATSAPP", phone: person.phone, email: person.email ?? "", emailNormalized: person.email?.toLowerCase() ?? "" }, select: { id: true } })
      if (!built.ok) {
        await prisma.stockAlertRecipient.update({ where: { id: recipient.id }, data: { status: "FAILED", error: built.message.slice(0, 500) } })
      } else {
        const result = await sendWhatsAppTemplate({ organizationId: organization.id, accountId: whatsapp.account.id, to: person.phone, leadId, sentById: user.id, name: whatsapp.template.name, language: whatsapp.template.language, components: built.components, preview: renderBody(whatsapp.content, values) })
        await prisma.stockAlertRecipient.update({ where: { id: recipient.id }, data: result.ok ? { status: "SENT", sentAt: new Date(), providerId: result.message.waMessageId } : { status: "FAILED", error: result.message.slice(0, 500) } })
        told = result.ok
      }
    }

    if (!told && person.email && chooseChannel({ whatsapp: false, email: true }) === "EMAIL") {
      const email = person.email.trim()
      const recipient = await prisma.stockAlertRecipient.create({ data: { ...baseRecipient, channel: "EMAIL", email, emailNormalized: email.toLowerCase() }, select: { id: true } })
      const unsubscribeUrl = `${base}/api/stock-alerts/unsubscribe/${recipient.id}?token=${campaignToken("stock-unsub", recipient.id)}`
      const mail = buildStockAlertEmail({
        organizationName: organization.name,
        recipientName: person.name === email ? null : person.name,
        productName: waiting.product.name,
        versionLabel: waiting.variant.label,
        price: priceText,
        details,
        imageUrl,
        available: waiting.variant.stock,
        note,
        detailsUrl: `${base}/s/${recipient.id}?token=${campaignToken("stock-view", recipient.id)}`,
        unsubscribeUrl,
        kind: alert.kind,
        oldPrice: oldPriceText,
      })
      const result = await sendMail({
        to: person.name === email ? email : { name: person.name.replace(/[\r\n"]/g, " "), address: email },
        from: fromAddress ? { name: organization.name.replace(/[\r\n"]/g, " "), address: fromAddress } : undefined,
        replyTo: user.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      })
      await prisma.stockAlertRecipient.update({
        where: { id: recipient.id },
        data: result.ok ? { status: "SENT", sentAt: new Date(), providerId: result.messageId ?? null } : { status: "FAILED", error: result.message.slice(0, 500) },
      })
      told = result.ok
    }

    if (told) {
      sent++
      if (isEnquiry) await prisma.productEnquiry.updateMany({ where: { id: person.leadId.slice(4), organizationId: organization.id }, data: { emailedAt: new Date() } })
    } else failed++
  }

  // When everyone who can be told has been, the alert closes by itself.
  const after = await loadWaiting(organization.id, alert.variantId, organization.timezone, kindKey)
  if (after && !after.people.some((person) => person.state === "ready")) {
    await prisma.stockAlert.updateMany({ where: { id: alert.id, status: "OPEN" }, data: { status: "DISMISSED", resolvedAt: new Date(), resolvedById: user.id } })
  }
  return { ok: true, sent, failed, rejected }
}


/**
 * A version's price went down. If people asked about it and it is in stock, a draft alert is opened for an owner or admin to approve,
 * and they are told. Nothing is sent by itself: a price message is an offer, so a person decides. Small drops (under 3%) are ignored.
 */
export async function maybeCreatePriceDropAlert({ organizationId, variantId, oldPrice, newPrice, userId, timeZone }: { organizationId: string; variantId: string; oldPrice: number | null; newPrice: number | null; userId: string | null; timeZone: string }) {
  if (!isWorthTellingAbout(oldPrice, newPrice)) return null
  const waiting = await loadWaiting(organizationId, variantId, timeZone, "priceDrop")
  if (!waiting || waiting.product.paused || waiting.variant.stock <= 0) return null
  const ready = waiting.people.filter((person) => person.state === "ready")
  if (ready.length === 0) return null

  const open = await prisma.stockAlert.findFirst({ where: { organizationId, variantId, kind: "PRICE_DROP", status: "OPEN" }, select: { id: true, oldPrice: true } })
  // A second drop before anyone acted keeps the first "before" price, so the message shows the full drop.
  const alert = open
    ? await prisma.stockAlert.update({ where: { id: open.id }, data: { newPrice, stockWhenCreated: waiting.variant.stock } })
    : await prisma.stockAlert.create({ data: { organizationId, productId: waiting.product.id, variantId, kind: "PRICE_DROP", oldPrice, newPrice, stockWhenCreated: waiting.variant.stock, createdById: userId } })

  const admins = await prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true } })
  const shown = `${waiting.product.name}${waiting.variant.label ? ` (${waiting.variant.label})` : ""}`
  const before = formatINR(Number(open?.oldPrice ?? oldPrice), { maximumFractionDigits: 0 })
  const after = formatINR(newPrice!, { maximumFractionDigits: 0 })
  await Promise.all(admins.map(({ userId: recipientId }) => notify({
    recipientId,
    organizationId,
    type: "stock_alert",
    priority: "IMPORTANT",
    title: `${shown} is now cheaper`,
    body: `The price went from ${before} to ${after}. ${ready.length} ${ready.length === 1 ? "person asked" : "people asked"} about it. Review and tell them. Nothing is sent until you approve it.`,
    href: `/dashboard/products/alerts/${alert.id}`,
    dedupeKey: `price-drop:${alert.id}:${recipientId}:${after}`,
  })))
  return alert
}
