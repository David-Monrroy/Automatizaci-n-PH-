import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";

export function completionToken(requestId: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`complete-update:${requestId}`).digest("hex");
}

export function validCompletionToken(requestId: string, token: string) {
  const expected = Buffer.from(completionToken(requestId), "hex");
  const received = Buffer.from(token, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function employeeCompletionToken(requestId: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`complete-employee:${requestId}`).digest("hex");
}

export function validEmployeeCompletionToken(requestId: string, token: string) {
  const expected = Buffer.from(employeeCompletionToken(requestId), "hex");
  const received = Buffer.from(token, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function operatorCompletionToken(requestId: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`complete-operator:${requestId}`).digest("hex");
}

export function validOperatorCompletionToken(requestId: string, token: string) {
  const expected = Buffer.from(operatorCompletionToken(requestId), "hex");
  const received = Buffer.from(token, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function providerCompletionToken(requestId: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`complete-provider:${requestId}`).digest("hex");
}

export function validProviderCompletionToken(requestId: string, token: string) {
  const expected = Buffer.from(providerCompletionToken(requestId), "hex");
  const received = Buffer.from(token, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function operationalCompletionToken(requestId: string, kind: "MANTENIMIENTO" | "ACTIVIDAD_INFORME") {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`complete-operation:${kind}:${requestId}`).digest("hex");
}

export function validOperationalCompletionToken(requestId: string, kind: "MANTENIMIENTO" | "ACTIVIDAD_INFORME", token: string) {
  const expected = Buffer.from(operationalCompletionToken(requestId, kind), "hex");
  const received = Buffer.from(token, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
