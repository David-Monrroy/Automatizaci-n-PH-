import { notFound } from "next/navigation";
import { OperationalComplete } from "@/components/public/operational-request-pages";
import { getPublicOperationalCompletionData } from "@/lib/public-operational-request-data";
import { completeOperationalRequestAction } from "../../operational-request-actions";
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{id?:string;token?:string;type?:string;message?:string}>}) { const {slug}=await params; const query=await searchParams; if(!query.id||!query.token)notFound(); const data=await getPublicOperationalCompletionData(slug,query.id,query.token,"MANTENIMIENTO"); if(!data)notFound(); return <OperationalComplete action={completeOperationalRequestAction.bind(null,"MANTENIMIENTO",slug)} data={data} kind="MANTENIMIENTO" notice={query} tenantName={data.tenant.nombre} token={query.token}/>; }
