import { notFound } from "next/navigation";
import { OperationalStart } from "@/components/public/operational-request-pages";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { startOperationalRequestAction } from "../operational-request-actions";
export default async function Page({ params, searchParams }: { params: Promise<{slug:string}>; searchParams: Promise<{type?:string;message?:string;operacion?:string}> }) { const {slug}=await params; const query=await searchParams; let tenant; try { tenant=await getPublicTenant(slug); } catch(error) { if(error instanceof PublicTenantNotFoundError) notFound(); throw error; } return <OperationalStart action={startOperationalRequestAction.bind(null,"ACTIVIDAD_INFORME",slug)} kind="ACTIVIDAD_INFORME" query={query} tenantName={tenant.nombre}/>; }
