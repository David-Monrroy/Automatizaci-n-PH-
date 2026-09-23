import { CircleCheckBig, TriangleAlert } from "lucide-react";

export function Notice({ type, message }: { type?: string; message?: string }) {
  if (!message) return null;
  const isError = type === "error";

  return (
    <div
      className={`notice-enter mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
        isError
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
      role={isError ? "alert" : "status"}
    >
      {isError ? (
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      ) : (
        <CircleCheckBig className="mt-0.5 size-4 shrink-0" />
      )}
      <p>{message}</p>
    </div>
  );
}
