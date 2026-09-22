import { createHash } from "node:crypto";

export function evidenceTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
