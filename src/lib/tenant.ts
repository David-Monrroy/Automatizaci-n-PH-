import { redirect } from "next/navigation";

import { requireActor } from "@/lib/current-actor";

export async function requireTenantAdmin() {
  const actor = await requireActor();

  if (actor.role === "SUPERADMIN") redirect("/superadmin");
  if (!actor.conjuntoId) redirect("/acceso");

  return actor;
}
