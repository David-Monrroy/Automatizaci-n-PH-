import { env } from "@/lib/env";

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
};

type EmailResult =
  | { mode: "sent"; id: string }
  | { mode: "local-preview"; id: null };

function localPreviewEnabled() {
  const hostname = new URL(env.NEXT_PUBLIC_APP_URL).hostname;
  return !env.RESEND_API_KEY?.trim() && (hostname === "localhost" || hostname === "127.0.0.1");
}

export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();

  if (!apiKey && localPreviewEnabled()) return { mode: "local-preview", id: null };
  if (!apiKey || !from) throw new Error("El servicio de correo no está configurado");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey,
      "User-Agent": "gestion-ph/0.1",
    },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("No fue posible enviar el correo de verificación");

  const body = (await response.json()) as { id?: unknown };
  if (typeof body.id !== "string") throw new Error("El proveedor de correo no confirmó el envío");
  return { mode: "sent", id: body.id };
}

export function verificationEmail(values: {
  to: string;
  code: string;
  tenantName: string;
  requestCode: string;
  requestId: string;
}) {
  const safeTenant = escapeHtml(values.tenantName);
  const safeRequest = escapeHtml(values.requestCode);
  const safeCode = escapeHtml(values.code);
  return sendEmail({
    to: values.to,
    subject: `Código de verificación ${values.requestCode}`,
    idempotencyKey: `verification-${values.requestId}`,
    text: `Tu código de verificación para ${values.tenantName} es ${values.code}. Vence en 10 minutos. Solicitud: ${values.requestCode}.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h1 style="color:#0c6767">Verifica tu solicitud</h1><p>Recibimos una solicitud para <strong>${safeTenant}</strong>.</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${safeCode}</p><p>El código vence en 10 minutos.</p><p style="color:#64777a">Solicitud ${safeRequest}</p></div>`,
  });
}

export async function notifyAdministration(values: {
  to: string;
  tenantName: string;
  requestCode: string;
  requestId: string;
}) {
  const url = `${env.NEXT_PUBLIC_APP_URL}/panel/solicitudes/${values.requestId}`;
  return sendEmail({
    to: values.to,
    subject: `Nueva solicitud ${values.requestCode}`,
    idempotencyKey: `admin-request-${values.requestId}`,
    text: `Hay una nueva solicitud verificada para ${values.tenantName}: ${values.requestCode}. Revísala en ${url}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h1 style="color:#0c6767">Nueva solicitud verificada</h1><p>La solicitud <strong>${escapeHtml(values.requestCode)}</strong> está pendiente de revisión.</p><p><a href="${escapeHtml(url)}">Abrir solicitud</a></p></div>`,
  });
}

export function maintenanceReminderEmail(values: {
  to: string;
  tenantName: string;
  maintenanceCode: string;
  element: string;
  activity: string;
  scheduledDate: string;
  executionId: string;
  evidenceUrl?: string;
  idempotencyKey?: string;
}) {
  const action = values.evidenceUrl ? ` Registra la evidencia en ${values.evidenceUrl}` : "";
  const button = values.evidenceUrl ? `<p style="margin-top:24px"><a href="${escapeHtml(values.evidenceUrl)}" style="background:#0c6767;color:white;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600">Registrar evidencia</a></p>` : "";
  return sendEmail({
    to: values.to,
    subject: `Recordatorio de mantenimiento ${values.maintenanceCode}`,
    idempotencyKey: values.idempotencyKey ?? `maintenance-reminder-${values.executionId}`,
    text: `Recordatorio de ${values.tenantName}. ${values.element}: ${values.activity}. Fecha programada: ${values.scheduledDate}.${action}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h1 style="color:#0c6767">Mantenimiento programado</h1><p>Este es un recordatorio de <strong>${escapeHtml(values.tenantName)}</strong>.</p><p><strong>${escapeHtml(values.element)}</strong></p><p>${escapeHtml(values.activity)}</p><p>Fecha programada: <strong>${escapeHtml(values.scheduledDate)}</strong></p>${button}<p style="color:#64777a">${escapeHtml(values.maintenanceCode)}</p></div>`,
  });
}

export function requestDecisionEmail(values: {
  to: string;
  tenantName: string;
  requestCode: string;
  approved: boolean;
  note?: string | null;
  notificationId: string;
}) {
  const result = values.approved ? "aprobada" : "rechazada";
  const note = values.note?.trim() ? ` Observación de la administración: ${values.note.trim()}` : "";
  const noteHtml = values.note?.trim() ? `<div style="margin-top:20px;padding:14px;border-radius:10px;background:#f1f5f9"><strong>Observación</strong><p>${escapeHtml(values.note.trim())}</p></div>` : "";
  return sendEmail({
    to: values.to,
    subject: `Solicitud ${values.requestCode} ${result}`,
    idempotencyKey: `request-decision-${values.notificationId}`,
    text: `Tu solicitud ${values.requestCode} para ${values.tenantName} fue ${result}.${note}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h1 style="color:#0c6767">Solicitud ${result}</h1><p>La solicitud <strong>${escapeHtml(values.requestCode)}</strong> para <strong>${escapeHtml(values.tenantName)}</strong> fue ${result}.</p>${noteHtml}</div>`,
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  })[character] ?? character);
}
