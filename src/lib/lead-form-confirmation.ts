import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { LeadFormKind } from "@/lib/lead-form-definition";
import { env } from "@/lib/env";

export const FORM_CONFIRMATION_TTL_MS = 48 * 60 * 60 * 1000;

export function formConfirmationToken(
  submissionId: string,
  kind: LeadFormKind,
  emailNormalized: string,
  submittedAt: Date,
) {
  return createHmac("sha256", env.ENCRYPTION_KEY)
    .update(
      `lead-form:${submissionId}:${kind}:${emailNormalized}:${submittedAt.toISOString()}`,
    )
    .digest("hex");
}

export function validFormConfirmationToken(
  submissionId: string,
  kind: LeadFormKind,
  emailNormalized: string,
  submittedAt: Date,
  token: string,
) {
  if (!/^[0-9a-f]{64}$/i.test(token)) return false;
  return timingSafeEqual(
    Buffer.from(
      formConfirmationToken(submissionId, kind, emailNormalized, submittedAt),
      "hex",
    ),
    Buffer.from(token, "hex"),
  );
}

export function formConfirmationUrl(
  submissionId: string,
  kind: LeadFormKind,
  emailNormalized: string,
  submittedAt: Date,
) {
  const base = (process.env.CAMPAIGN_PUBLIC_URL || env.APP_URL).replace(
    /\/$/,
    "",
  );
  return `${base}/api/forms/confirm/${submissionId}?token=${formConfirmationToken(submissionId, kind, emailNormalized, submittedAt)}`;
}
