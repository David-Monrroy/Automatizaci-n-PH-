import { redirect } from "next/navigation";

import { getCurrentActor } from "@/lib/current-actor";

export default async function Home() {
  const actor = await getCurrentActor();

  if (!actor) {
    redirect("/acceso");
  }

  redirect(actor.role === "SUPERADMIN" ? "/superadmin" : "/panel");
}
