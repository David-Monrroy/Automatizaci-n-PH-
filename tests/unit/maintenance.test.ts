import { describe, expect, it } from "vitest";

import { validateEvidenceBytes } from "../../src/lib/evidence-file";
import { reminderDate } from "../../src/lib/maintenance";
import { recurringMaintenanceDates } from "../../src/lib/maintenance-schedule";
import { evidenceTokenHash } from "../../src/lib/evidence-token";

describe("mantenimientos", () => {
  it("calcula el recordatorio sin depender de la zona horaria del servidor", () => {
    expect(reminderDate("2026-03-02", 3)).toBe("2026-02-27");
  });

  it("acepta firmas reales de PDF y PNG", () => {
    expect(() => validateEvidenceBytes(new TextEncoder().encode("%PDF-1.7"), "application/pdf")).not.toThrow();
    expect(() => validateEvidenceBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).not.toThrow();
  });

  it("rechaza archivos cuyo contenido no coincide con el MIME declarado", () => {
    expect(() => validateEvidenceBytes(new TextEncoder().encode("contenido falso"), "application/pdf")).toThrow("no coincide");
  });

  it("genera hashes irreversibles y estables para tokens", () => {
    const token = "token-seguro-de-prueba";
    expect(evidenceTokenHash(token)).toHaveLength(64);
    expect(evidenceTokenHash(token)).toBe(evidenceTokenHash(token));
    expect(evidenceTokenHash(token)).not.toContain(token);
  });

  it("genera automáticamente todas las fechas mensuales del periodo", () => {
    expect(recurringMaintenanceDates("2026-10-15", "MENSUAL", 2026)).toEqual(["2026-10-15", "2026-11-15", "2026-12-15"]);
  });

  it("respeta el último día del mes al generar recurrencias", () => {
    expect(recurringMaintenanceDates("2026-01-31", "MENSUAL", 2026).slice(0, 3)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });

  it("no inventa recurrencias para mantenimientos según necesidad", () => {
    expect(recurringMaintenanceDates("2026-05-10", "SEGUN_NECESIDAD", 2027)).toEqual(["2026-05-10"]);
  });
});
