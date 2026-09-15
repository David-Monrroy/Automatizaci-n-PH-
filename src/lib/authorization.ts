export type SystemRole = "SUPERADMIN" | "ADMIN_CONJUNTO";

export type Actor = {
  userId: string;
  nombre: string;
  correo: string;
  role: SystemRole;
  conjuntoId: string | null;
  conjuntoNombre: string | null;
};

export class AuthorizationError extends Error {
  constructor(message = "No tienes permiso para realizar esta acción") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function assertRole(actor: Actor, role: SystemRole): void {
  if (actor.role !== role) {
    throw new AuthorizationError();
  }
}

export function assertTenantAccess(actor: Actor, conjuntoId: string): void {
  if (actor.role !== "ADMIN_CONJUNTO" || actor.conjuntoId !== conjuntoId) {
    throw new AuthorizationError("No puedes acceder a información de otro conjunto");
  }
}
