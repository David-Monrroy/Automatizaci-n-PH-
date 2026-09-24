export type MaintenanceOverviewStatus = "PENDIENTE" | "EN_CURSO" | "FINALIZADA" | "CANCELADA" | "VENCIDA" | "INACTIVO";

export type MaintenanceOverviewExecution = {
  id: string;
  date: string;
  status: "PENDIENTE" | "EN_CURSO" | "FINALIZADA" | "CANCELADA" | "VENCIDA";
  validationStatus: "NO_REQUERIDA" | "PENDIENTE" | "APROBADA" | "RECHAZADA";
};

export function maintenancePlanOverview(executions: MaintenanceOverviewExecution[], active: boolean, year: number, today: string) {
  const ordered = [...executions]
    .map((execution) => ({ ...execution, status: effectiveStatus(execution, today) }))
    .sort((left, right) => left.date.localeCompare(right.date));
  const overdue = ordered.filter((execution) => execution.status === "VENCIDA");
  const inProgress = ordered.filter((execution) => execution.status === "EN_CURSO");
  const upcoming = ordered.filter((execution) => execution.status === "PENDIENTE" && execution.date >= today);
  const completed = ordered.filter((execution) => execution.status === "FINALIZADA");
  const available = ordered.filter((execution) => execution.status !== "CANCELADA");
  const focus = overdue[0] ?? inProgress[0] ?? upcoming[0] ?? completed.at(-1) ?? ordered.at(-1) ?? null;
  const status: MaintenanceOverviewStatus = !active
    ? "INACTIVO"
    : overdue.length
      ? "VENCIDA"
      : inProgress.length
        ? "EN_CURSO"
        : upcoming.length
          ? "PENDIENTE"
          : completed.length
            ? "FINALIZADA"
            : "CANCELADA";
  const yearPrefix = `${year}-`;
  const yearExecutions = available.filter((execution) => execution.date.startsWith(yearPrefix));
  const yearCompleted = yearExecutions.filter((execution) => execution.status === "FINALIZADA").length;
  const yearPending = yearExecutions.length - yearCompleted;
  const evidencePending = ordered.some((execution) => execution.validationStatus === "PENDIENTE" && !["FINALIZADA", "CANCELADA"].includes(execution.status) && (execution.status === "EN_CURSO" || execution.date <= today));

  return {
    status,
    focus,
    totalExecutions: ordered.length,
    yearTotal: yearExecutions.length,
    yearCompleted,
    yearPending,
    progress: yearExecutions.length ? Math.round((yearCompleted / yearExecutions.length) * 100) : 0,
    evidencePending,
  };
}

function effectiveStatus(execution: MaintenanceOverviewExecution, today: string): MaintenanceOverviewExecution["status"] {
  return execution.status === "PENDIENTE" && execution.date < today ? "VENCIDA" : execution.status;
}
