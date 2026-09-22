import "server-only"

export type SendWhatsAppResult =
  | { ok: true; providerMessageId: string }
  | { ok: false; message: string }

/**
 * Stub for a WhatsApp Business API provider (Meta direct, Gupshup, Interakt,
 * Twilio, etc.). Until one is connected, messages are still recorded (as
 * LeadMessage rows with status "QUEUED") so the telecaller's activity
 * timeline is honest about what was drafted, even though nothing actually
 * sent yet.
 *
 * TO WIRE A REAL PROVIDER: set WHATSAPP_PROVIDER (+ that provider's API key
 * / phone number id env vars below) and replace the body of this function
 * with a call to their send-message API.
 */
export async function sendWhatsAppMessage(params: {
  toPhone: string
  body: string
  leadId: string
}): Promise<SendWhatsAppResult> {
  const provider = process.env.WHATSAPP_PROVIDER

  if (!provider) {
    console.log(JSON.stringify({ event: "whatsapp_not_configured", leadId: params.leadId }))
    return {
      ok: false,
      message:
        "No WhatsApp provider connected yet. Add WHATSAPP_PROVIDER and its API credentials in .env to send for real.",
    }
  }

  // Example shape once a provider is wired (Meta Cloud API):
  // const res = await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
  //   method: "POST",
  //   headers: { Authorization: `Bearer ${process.env.WHATSAPP_API_KEY}`, "Content-Type": "application/json" },
  //   body: JSON.stringify({ messaging_product: "whatsapp", to: params.toPhone, text: { body: params.body } }),
  // })
  // const data = await res.json()
  // if (!res.ok) return { ok: false, message: data.error?.message ?? "WhatsApp send failed" }
  // return { ok: true, providerMessageId: data.messages[0].id }

  return { ok: false, message: `WhatsApp provider "${provider}" is set but not yet implemented.` }
}
