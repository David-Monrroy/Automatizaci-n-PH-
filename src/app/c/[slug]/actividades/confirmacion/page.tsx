import { notFound } from "next/navigation";
import { OperationalConfirmation } from "@/components/public/operational-request-pages";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{codigo?:string}>}) { const {slug}=await params; const {codigo}=await searchParams;if(!codigo)notFound();let tenant;try{tenant=await getPublicTenant(slug);}catch(error){if(error instanceof PublicTenantNotFoundError)notFound();throw error;}return <OperationalConfirmation code={codigo} kind="ACTIVIDAD_INFORME" slug={slug} tenantName={tenant.nombre}/>; }
