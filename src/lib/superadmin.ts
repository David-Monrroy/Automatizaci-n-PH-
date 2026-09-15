import { redirect } from "next/navigation";

import { requireActor } from "@/lib/current-actor";

export async function requireSuperadmin() {
  const actor = await requireActor();

  if (actor.role !== "SUPERADMIN") {
    redirect("/panel");
  }

  return actor;
}
