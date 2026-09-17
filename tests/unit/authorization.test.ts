import { describe, expect, it } from "vitest";

import { authorizationStatus } from "@/lib/employees";

import {
  assertRole,
  assertTenantAccess,
  AuthorizationError,
  type Actor,
} from "@/lib/authorization";

const adminA: Actor = {
  userId: "00000000-0000-0000-0000-000000000001",
  nombre: "Admin A",
  correo: "a@example.com",
  role: "ADMIN_CONJUNTO",
  conjuntoId: "10000000-0000-0000-0000-000000000001",
  conjuntoNombre: "Conjunto A",
};

describe("autorización por conjunto", () => {
  it("permite al administrador acceder a su conjunto", () => {
    expect(() => assertTenantAccess(adminA, adminA.conjuntoId!)).not.toThrow();
  });

  it("rechaza el acceso a un conjunto diferente", () => {
    expect(() =>
      assertTenantAccess(adminA, "20000000-0000-0000-0000-000000000002"),
    ).toThrow(AuthorizationError);
  });

  it("impide usar funciones de superadministrador con otro rol", () => {
    expect(() => assertRole(adminA, "SUPERADMIN")).toThrow(AuthorizationError);
  });
});

describe("estado de autorizaciones de empleados", () => {
  const base = { employeeActive: true, authorizationActive: true, autorizaIngreso: true };

  it("inactiva automáticamente una autorización vencida", () => {
    expect(authorizationStatus({ ...base, fechaInicio: "2026-01-01", fechaFin: "2026-09-16" }, "2026-09-17")).toBe("VENCIDA");
  });

  it("distingue autorizaciones vigentes y programadas", () => {
    expect(authorizationStatus({ ...base, fechaInicio: "2026-09-17", fechaFin: "2026-09-30" }, "2026-09-17")).toBe("ACTIVA");
    expect(authorizationStatus({ ...base, fechaInicio: "2026-09-18", fechaFin: "2026-09-30" }, "2026-09-17")).toBe("PROGRAMADA");
  });
});
