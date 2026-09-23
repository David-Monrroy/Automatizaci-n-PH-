import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";

type EvidenceAccessPayload = { providerId: string; slug: string; expiresAt: number };

export function createEvidenceAccess(providerId: string, slug: string) {
  const payload: EvidenceAccessPayload = { providerId, slug, expiresAt: Date.now() + 30 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function readEvidenceAccess(token: string, slug: string): EvidenceAccessPayload | null {
  const [encoded, receivedSignature, extra] = token.split(".");
  if (!encoded || !receivedSignature || extra) return null;
  const expected = Buffer.from(signature(encoded), "base64url");
  const received = Buffer.from(receivedSignature, "base64url");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<EvidenceAccessPayload>;
    if (payload.slug !== slug || typeof payload.providerId !== "string" || typeof payload.expiresAt !== "number" || payload.expiresAt <= Date.now()) return null;
    return payload as EvidenceAccessPayload;
  } catch {
    return null;
  }
}

function signature(value: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`evidence-access:${value}`).digest("base64url");
}
