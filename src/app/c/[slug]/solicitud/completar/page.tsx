import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { CheckCircle2 } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";

import { OwnerUpdateFields } from "@/components/public/owner-update-fields";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { withPublicContext, PublicTenantNotFoundError } from "@/db/public-context";
import { mascotas, solicitudes, vehiculos } from "@/db/schema";
import { validCompletionToken } from "@/lib/public-request-security";
import { completePublicUpdateAction } from "../actions";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    id?: string;
    token?: string;
    solicitud?: string;
    type?: string;
    message?: string;
  }>;
};

export default async function CompleteUpdatePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  if (!query.id || !query.token || !query.solicitud || !z.uuid().safeParse(query.id).success || !validCompletionToken(query.id, query.token)) {
    notFound();
  }

  let data;
  try {
    data = await withPublicContext(slug, async (transaction, tenant) => {
      await transaction.execute(sql`select set_config('app.current_request_id', ${query.id!}, true)`);
      const [request] = await transaction
        .select({ ownerId: solicitudes.registroObjetivoId })
        .from(solicitudes)
        .where(and(
          eq(solicitudes.id, query.id!),
          eq(solicitudes.operacion, "ACTUALIZACION"),
          inArray(solicitudes.estado, ["PENDIENTE_VERIFICACION", "PENDIENTE"]),
          isNull(solicitudes.enviadaAt),
        ))
        .limit(1);
      if (!request?.ownerId) return null;

      const currentVehicles = await transaction
        .select({
          placa: vehiculos.placa,
          tipo: vehiculos.tipo,
          marca: vehiculos.marca,
          modelo: vehiculos.modelo,
          color: vehiculos.color,
        })
        .from(vehiculos)
        .where(and(eq(vehiculos.propietarioId, request.ownerId), eq(vehiculos.activo, true)));
      const currentPets = await transaction
        .select({
          nombre: mascotas.nombre,
          especie: mascotas.especie,
          raza: mascotas.raza,
          color: mascotas.color,
        })
        .from(mascotas)
        .where(and(eq(mascotas.propietarioId, request.ownerId), eq(mascotas.activo, true)));

      return {
        tenant,
        vehicles: currentVehicles.map((vehicle) => ({
          ...vehicle,
          marca: vehicle.marca ?? "",
          modelo: vehicle.modelo ?? "",
          color: vehicle.color ?? "",
        })),
        pets: currentPets.map((pet) => ({
          ...pet,
          raza: pet.raza ?? "",
          color: pet.color ?? "",
        })),
      };
    });
  } catch (error) {
    if (error instanceof PublicTenantNotFoundError) notFound();
    throw error;
  }
  if (!data) notFound();
  const action = completePublicUpdateAction.bind(null, slug, query.id, query.token);

  return (
    <PublicShell tenantName={data.tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
        <CheckCircle2 className="size-8 text-emerald-700" />
        <p className="mt-4 text-sm font-semibold text-emerald-800">{query.solicitud} · Correo verificado</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Completa la actualización</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-900">Ahora puedes registrar la información nueva que revisará la administración.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <PublicRequestForm action={action}>
        <input name="solicitud" type="hidden" value={query.solicitud} />
        <OwnerUpdateFields initialPets={data.pets} initialVehicles={data.vehicles} />
      </PublicRequestForm>
    </PublicShell>
  );
}
