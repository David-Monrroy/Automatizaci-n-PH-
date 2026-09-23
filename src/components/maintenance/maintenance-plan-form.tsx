import { SubmitButton } from "@/components/forms/submit-button";
import { providerFrequencies, providerFrequencyLabels } from "@/lib/providers";

export type MaintenancePlanFormValues = {
  elementoServicio: string;
  ubicacion: string;
  actividad: string;
  proveedorId: string;
  frecuencia: string;
  responsableInterno: string;
  requiereEvidencia: boolean;
  diasAnticipacion: number;
  fechaProgramada?: string;
  observaciones: string;
};

const emptyValues: MaintenancePlanFormValues = { elementoServicio: "", ubicacion: "", actividad: "", proveedorId: "", frecuencia: "", responsableInterno: "", requiereEvidencia: true, diasAnticipacion: 3, fechaProgramada: "", observaciones: "" };

export function MaintenancePlanForm({ action, providers, initialValues = emptyValues, includeFirstDate = true, submitLabel }: {
  action: (formData: FormData) => void | Promise<void>;
  providers: Array<{ id: string; nombre: string; servicio: string }>;
  initialValues?: MaintenancePlanFormValues;
  includeFirstDate?: boolean;
  submitLabel: string;
}) {
  return <form action={action} className="grid gap-4 md:grid-cols-2">
    <Field defaultValue={initialValues.elementoServicio} label="Elemento o servicio" maxLength={180} name="elementoServicio" required />
    <Field defaultValue={initialValues.ubicacion} label="Ubicación (opcional)" maxLength={240} name="ubicacion" />
    <Field defaultValue={initialValues.responsableInterno} label="Responsable interno" maxLength={180} name="responsableInterno" required />
    <label className="space-y-2 text-sm font-medium"><span>Proveedor</span><select className={inputClass} defaultValue={initialValues.proveedorId} name="proveedorId"><option value="">Sin proveedor asignado</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.nombre} · {provider.servicio}</option>)}</select></label>
    <label className="space-y-2 text-sm font-medium"><span>Frecuencia</span><select className={inputClass} defaultValue={initialValues.frecuencia} name="frecuencia"><option value="">Sin recurrencia definida</option>{providerFrequencies.map((frequency) => <option key={frequency} value={frequency}>{providerFrequencyLabels[frequency]}</option>)}</select></label>
    {includeFirstDate ? <Field defaultValue={initialValues.fechaProgramada} label="Primera fecha programada" name="fechaProgramada" required type="date" /> : null}
    <Field defaultValue={initialValues.diasAnticipacion} label="Días de anticipación del recordatorio" max={365} min={0} name="diasAnticipacion" required type="number" />
    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium"><input className="size-4 accent-[var(--primary)]" defaultChecked={initialValues.requiereEvidencia} name="requiereEvidencia" type="checkbox" value="true" />Requiere evidencia para finalizar</label>
    <label className="space-y-2 text-sm font-medium md:col-span-2"><span>Actividad</span><textarea className={textareaClass} defaultValue={initialValues.actividad} maxLength={3000} name="actividad" required /></label>
    <label className="space-y-2 text-sm font-medium md:col-span-2"><span>Observaciones (opcional)</span><textarea className={textareaClass} defaultValue={initialValues.observaciones} maxLength={2000} name="observaciones" /></label>
    <div className="md:col-span-2"><SubmitButton>{submitLabel}</SubmitButton></div>
  </form>;
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
const textareaClass = "min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>; }
