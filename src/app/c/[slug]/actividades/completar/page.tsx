import { notFound } from "next/navigation";
import { OperationalComplete } from "@/components/public/operational-request-pages";
import { getPublicOperationalCompletionData } from "@/lib/public-operational-request-data";
import { completeOperationalRequestAction } from "../../operational-request-actions";
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{id?:string;token?:string;type?:string;message?:string}>}) { const {slug}=await params; const query=await searchParams; if(!query.id||!query.token)notFound(); const data=await getPublicOperationalCompletionData(slug,query.id,query.token,"ACTIVIDAD_INFORME"); if(!data)notFound(); return <OperationalComplete action={completeOperationalRequestAction.bind(null,"ACTIVIDAD_INFORME",slug)} data={data} kind="ACTIVIDAD_INFORME" notice={query} tenantName={data.tenant.nombre} token={query.token}/>; }
