import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { authDb } from "@/db";
import { conjuntos, perfiles, usuarioConjuntos, users } from "@/db/schema";
import { auth } from "@/lib/auth";
import type { Actor } from "@/lib/authorization";

export async function getCurrentActor(): Promise<Actor | null> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  const [record] = await authDb
    .select({
      userId: users.id,
      nombre: users.name,
      correo: users.email,
      role: perfiles.role,
      perfilActivo: perfiles.activo,
      conjuntoId: usuarioConjuntos.conjuntoId,
      asignacionActiva: usuarioConjuntos.activo,
      conjuntoNombre: conjuntos.nombre,
      conjuntoActivo: conjuntos.activo,
    })
    .from(users)
    .innerJoin(perfiles, eq(perfiles.userId, users.id))
    .leftJoin(
      usuarioConjuntos,
      and(eq(usuarioConjuntos.userId, users.id), eq(usuarioConjuntos.activo, true)),
    )
    .leftJoin(conjuntos, eq(conjuntos.id, usuarioConjuntos.conjuntoId))
    .where(eq(users.id, session.user.id))
    .limit(1);

  if (!record?.perfilActivo) {
    return null;
  }

  if (record.role === "ADMIN_CONJUNTO") {
    if (!record.conjuntoId || !record.asignacionActiva || !record.conjuntoActivo) {
      return null;
    }
  }

  return {
    userId: record.userId,
    nombre: record.nombre,
    correo: record.correo,
    role: record.role,
    conjuntoId: record.conjuntoId,
    conjuntoNombre: record.conjuntoNombre,
  };
}

export async function requireActor(): Promise<Actor> {
  const actor = await getCurrentActor();

  if (!actor) {
    redirect("/acceso");
  }

  return actor;
}
