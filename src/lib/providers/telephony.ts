import "server-only"

export type PlaceCallResult =
  | { ok: true; providerCallId: string }
  | { ok: false; message: string }

/**
 * Stub for cloud/masked telephony (Exotel, Knowlarity, Ozonetel, Twilio, etc.).
 * The point of a real provider here is that the telecaller's browser never
 * sees the lead's raw phone number — the provider bridges telecaller <-> lead
 * using a virtual/proxy number, and the UI just gets back a call id to track.
 *
 * TO WIRE A REAL PROVIDER: set TELEPHONY_PROVIDER (+ that provider's API key
 * env vars below) and replace the body of this function with a call to their
 * click-to-call API. Nothing else in the app needs to change — every caller
 * of this function already only handles { ok, message } / { ok, providerCallId }.
 */
export async function placeCall(params: {
  telecallerUserId: string
  leadId: string
  leadPhone: string
}): Promise<PlaceCallResult> {
  const provider = process.env.TELEPHONY_PROVIDER

  if (!provider) {
    console.log(
      JSON.stringify({
        event: "telephony_not_configured",
        leadId: params.leadId,
        telecallerUserId: params.telecallerUserId,
      })
    )
    return {
      ok: false,
      message:
        "No telephony provider connected yet. Add TELEPHONY_PROVIDER and its API credentials in .env to enable real calling.",
    }
  }

  // Example shape once a provider is wired:
  // const client = getExotelClient()
  // const call = await client.calls.create({ from: TELECALLER_VIRTUAL_NUMBER, to: params.leadPhone, ... })
  // return { ok: true, providerCallId: call.sid }

  return { ok: false, message: `Telephony provider "${provider}" is set but not yet implemented.` }
}
