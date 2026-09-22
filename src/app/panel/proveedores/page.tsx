import { and, asc, count, eq, ilike, or, sql } from "drizzle-orm";
import {
  BriefcaseBusiness,
  CalendarClock,
  ExternalLink,
  FileCheck2,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { ProviderForm } from "@/components/providers/provider-form";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { proveedores } from "@/db/schema";
import { providerFrequencyLabel } from "@/lib/providers";
import { requireTenantAdmin } from "@/lib/tenant";
import { createProveedorAction } from "./actions";

type PageProps = {
  searchParams: Promise<{
    type?: string;
    message?: string;
    buscar?: string;
    estado?: string;
  }>;
};

export default async function ProveedoresPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const buscar = params.buscar?.trim() ?? "";
  const estado = params.estado === "ACTIVO" || params.estado === "INACTIVO" ? params.estado : "TODOS";

  const data = await withActorContext(actor, async (transaction) => {
    const tenantCondition = eq(proveedores.conjuntoId, actor.conjuntoId!);
    const searchCondition = buscar
      ? or(
          ilike(proveedores.numeroDocumento, `%${buscar}%`),
          ilike(proveedores.nombre, `%${buscar}%`),
          ilike(proveedores.servicio, `%${buscar}%`),
          ilike(proveedores.nombreContacto, `%${buscar}%`),
          ilike(proveedores.correo, `%${buscar}%`),
        )
      : undefined;
    const statusCondition =
      estado === "ACTIVO"
        ? eq(proveedores.activo, true)
        : estado === "INACTIVO"
          ? eq(proveedores.activo, false)
          : undefined;

    const [summary] = await transaction
      .select({
        total: count(),
        active: sql<number>`count(*) filter (where ${proveedores.activo} = true)`,
        withContract: sql<number>`count(*) filter (where ${proveedores.requiereContrato} = true and ${proveedores.activo} = true)`,
      })
      .from(proveedores)
      .where(tenantCondition);

    const list = await transaction
      .select()
      .from(proveedores)
      .where(and(tenantCondition, searchCondition, statusCondition))
      .orderBy(asc(proveedores.nombre));

    return {
      list,
      summary: {
        total: Number(summary?.total ?? 0),
        active: Number(summary?.active ?? 0),
        withContract: Number(summary?.withContract ?? 0),
      },
    };
  });

  return (
    <AppShell active="Proveedores" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={params.message} type={params.type} />

        <div>
          <p className="text-sm font-medium text-[var(--primary)]">Operación complementaria</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Proveedores</h1>
          <p className="mt-2 text-[var(--muted)]">
            Directorio de empresas y personas que prestan servicios a {actor.conjuntoNombre}.
          </p>
        </div>

        <section className="mt-7 grid gap-4 sm:grid-cols-3">
          <SummaryCard icon={BriefcaseBusiness} label="Proveedores registrados" value={data.summary.total} />
          <SummaryCard icon={FileCheck2} label="Proveedores activos" value={data.summary.active} />
          <SummaryCard icon={CalendarClock} label="Contratos activos" value={data.summary.withContract} />
        </section>

        <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]" method="get">
          <label className="flex min-w-0 items-center gap-3 px-2">
            <Search className="size-4 shrink-0 text-[var(--muted)]" />
            <span className="sr-only">Buscar proveedor</span>
            <input
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
              defaultValue={buscar}
              name="buscar"
              placeholder="Documento, empresa, servicio, contacto o correo"
            />
          </label>
          <select
            className="h-10 rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none focus:border-[var(--primary)]"
            defaultValue={estado}
            name="estado"
          >
            <option value="TODOS">Todos los estados</option>
            <option value="ACTIVO">Activos</option>
            <option value="INACTIVO">Inactivos</option>
          </select>
          <button className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700" type="submit">
            Buscar
          </button>
        </form>

        <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-[var(--primary)]">
              <Plus className="size-4" />
            </span>
            Nuevo proveedor
          </summary>
          <div className="mt-5 border-t border-[var(--line)] pt-5">
            <ProviderForm action={createProveedorAction} submitLabel="Crear proveedor" />
          </div>
        </details>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-semibold">Directorio de proveedores</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {data.list.length} {data.list.length === 1 ? "resultado" : "resultados"}
            </p>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[940px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <Th>Empresa o proveedor</Th>
                  <Th>Documento</Th>
                  <Th>Servicio</Th>
                  <Th>Contacto</Th>
                  <Th>Frecuencia</Th>
                  <Th>Contrato</Th>
                  <Th>Estado</Th>
                  <Th><span className="sr-only">Acciones</span></Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.list.map((provider) => (
                  <tr className="hover:bg-slate-50/70" key={provider.id}>
                    <Td>
                      <p className="font-semibold text-slate-900">{provider.nombre}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">{provider.correo || provider.telefono || "Sin datos de contacto"}</p>
                    </Td>
                    <Td>{provider.tipoDocumento && provider.numeroDocumento ? `${provider.tipoDocumento} ${provider.numeroDocumento}` : "Sin registrar"}</Td>
                    <Td>{provider.servicio}</Td>
                    <Td>{provider.nombreContacto || "Sin definir"}</Td>
                    <Td>{providerFrequencyLabel(provider.frecuencia)}</Td>
                    <Td>
                      {provider.requiereContrato ? (
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Requerido</span>
                      ) : (
                        <span className="text-[var(--muted)]">No requiere</span>
                      )}
                    </Td>
                    <Td><StatusBadge active={provider.activo} /></Td>
                    <Td>
                      <Link
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50"
                        href={`/panel/proveedores/${provider.id}`}
                      >
                        Ver y editar <ExternalLink className="size-3.5" />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.list.length ? (
            <div className="px-5 py-14 text-center">
              <BriefcaseBusiness className="mx-auto size-9 text-slate-300" />
              <p className="mt-3 font-semibold">No se encontraron proveedores</p>
              <p className="mt-1 text-sm text-[var(--muted)]">Ajusta los filtros o registra el primer proveedor.</p>
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}

function SummaryCard({ icon: Icon, label, value }: { icon: typeof BriefcaseBusiness; label: string; value: number }) {
  return (
    <article className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Icon className="size-5" /></span>
      <div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{label}</p></div>
    </article>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{active ? "Activo" : "Inactivo"}</span>;
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>;
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-4 align-top">{children}</td>;
}
