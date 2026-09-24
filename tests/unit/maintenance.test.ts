import { describe, expect, it } from "vitest";

import { validateEvidenceBytes } from "../../src/lib/evidence-file";
import { reminderDate } from "../../src/lib/maintenance";
import { maintenanceContractStatus, maintenanceScheduleCellValue, recurringMaintenanceDates, type MaintenanceScheduleRow, type ScheduleExecution } from "../../src/lib/maintenance-schedule";
import { maintenancePlanOverview } from "../../src/lib/maintenance-overview";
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

  it("muestra únicamente el día real de las ejecuciones finalizadas en el cronograma", () => {
    const pending: ScheduleExecution = { id: "pending", date: "2026-01-25", executedDate: null, status: "PENDIENTE", validationStatus: "PENDIENTE" };
    const completed: ScheduleExecution = { id: "done", date: "2026-02-25", executedDate: "2026-02-27", status: "FINALIZADA", validationStatus: "APROBADA" };

    expect(maintenanceScheduleCellValue([pending])).toBe("");
    expect(maintenanceScheduleCellValue([completed])).toBe("27");
  });

  it("resume el contrato como activo, inactivo o no requerido", () => {
    const row: MaintenanceScheduleRow = {
      planId: "plan", code: "MANT-1", element: "Ascensor", activity: "Inspección", frequency: "MENSUAL", active: true,
      providerName: "Proveedor", providerActive: true, requiresContract: true, contractStart: "2026-01-01", contractEnd: "2026-12-31", executions: [],
    };

    expect(maintenanceContractStatus(row, "2026-09-24")).toBe("ACTIVO");
    expect(maintenanceContractStatus({ ...row, contractEnd: "2026-08-31" }, "2026-09-24")).toBe("INACTIVO");
    expect(maintenanceContractStatus({ ...row, requiresContract: false }, "2026-09-24")).toBe("NO REQUIERE");
  });

  it("resume varias ejecuciones en un solo estado por plan", () => {
    const overview = maintenancePlanOverview([
      { id: "one", date: "2026-01-15", status: "FINALIZADA", validationStatus: "APROBADA" },
      { id: "two", date: "2026-08-15", status: "PENDIENTE", validationStatus: "PENDIENTE" },
      { id: "three", date: "2026-10-15", status: "PENDIENTE", validationStatus: "PENDIENTE" },
    ], true, 2026, "2026-09-22");

    expect(overview.status).toBe("VENCIDA");
    expect(overview.focus?.id).toBe("two");
    expect(overview.yearCompleted).toBe(1);
    expect(overview.yearTotal).toBe(3);
    expect(overview.yearPending).toBe(2);
    expect(overview.progress).toBe(33);
  });

  it("prioriza la próxima ejecución sin marcar como pendiente la evidencia futura", () => {
    const overview = maintenancePlanOverview([
      { id: "next", date: "2026-10-15", status: "PENDIENTE", validationStatus: "PENDIENTE" },
      { id: "later", date: "2026-11-15", status: "PENDIENTE", validationStatus: "PENDIENTE" },
    ], true, 2026, "2026-09-22");

    expect(overview.status).toBe("PENDIENTE");
    expect(overview.focus?.id).toBe("next");
    expect(overview.evidencePending).toBe(false);
  });
});
