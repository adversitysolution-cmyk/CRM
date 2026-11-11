export type WhatsAppErrorKind = "not_on_whatsapp" | "window_closed" | "rate_limit" | "marketing_cap" | "auth" | "template" | "not_allowed" | "param" | "other"

export type WhatsAppErrorInfo = { kind: WhatsAppErrorKind; message: string; retryable: boolean }

/**
 * Meta reports problems as numeric codes. This turns the ones we meet into a plain sentence and a kind the rest of the
 * app can act on (for example "not_on_whatsapp" marks the contact so nobody keeps trying).
 */
export function describeWhatsAppError(code: number | null | undefined, fallback?: string | null): WhatsAppErrorInfo {
  switch (code) {
    case 131026:
      return { kind: "not_on_whatsapp", message: "This number is not on WhatsApp, or cannot receive the message.", retryable: false }
    case 131047:
      return { kind: "window_closed", message: "More than 24 hours have passed since they last wrote. Send an approved template instead.", retryable: false }
    case 131048:
      return { kind: "rate_limit", message: "Meta limited sending because too many messages were reported as spam. Wait before sending more.", retryable: true }
    case 131049:
      return { kind: "marketing_cap", message: "Meta did not deliver this marketing message to protect the person from too many marketing messages.", retryable: false }
    case 131056:
    case 130429:
      return { kind: "rate_limit", message: "Too many messages too fast. Slow down and try again shortly.", retryable: true }
    case 131030:
      return { kind: "not_allowed", message: "This number is not on the allowed list. The test number can only message people added as testers in Meta.", retryable: false }
    case 190:
    case 102:
      return { kind: "auth", message: "The WhatsApp connection has expired or been revoked. Reconnect it.", retryable: false }
    case 132000:
    case 132005:
    case 132007:
    case 132012:
      return { kind: "param", message: "The template was filled in wrongly (a variable is missing or too long).", retryable: false }
    case 132001:
      return { kind: "template", message: "That template does not exist or is not approved in this language.", retryable: false }
    case 132015:
    case 132016:
      return { kind: "template", message: "That template is paused or disabled by Meta because of low quality.", retryable: false }
    case 100:
      return { kind: "param", message: fallback || "Meta rejected the request. Check the number and the message.", retryable: false }
    default:
      return { kind: "other", message: fallback || "WhatsApp could not send this message.", retryable: false }
  }
}
