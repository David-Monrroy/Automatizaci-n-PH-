import { notFound } from "next/navigation";
import { OperationalVerify } from "@/components/public/operational-request-pages";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { verifyOperationalRequestAction } from "../../operational-request-actions";
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{id?:string;correo?:string;solicitud?:string;codigoLocal?:string;type?:string;message?:string}>}) { const {slug}=await params; const query=await searchParams; if(!query.id||!query.solicitud) notFound(); let tenant; try{tenant=await getPublicTenant(slug);}catch(error){if(error instanceof PublicTenantNotFoundError)notFound();throw error;} return <OperationalVerify action={verifyOperationalRequestAction.bind(null,"MANTENIMIENTO",slug)} noun="mantenimiento" query={{...query,id:query.id,solicitud:query.solicitud}} tenantName={tenant.nombre}/>; }
