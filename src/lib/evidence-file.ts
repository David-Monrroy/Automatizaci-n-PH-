export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EVIDENCE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export function validateEvidenceFile(file: File) {
  if (!file.size) throw new Error("Selecciona un archivo");
  if (file.size > MAX_EVIDENCE_BYTES) throw new Error("El archivo no puede superar 10 MB");
  if (!ALLOWED_EVIDENCE_TYPES.has(file.type)) throw new Error("El archivo debe ser PDF, JPG, PNG o WebP");
}

export function validateEvidenceBytes(bytes: Uint8Array, mimeType: string) {
  const valid = mimeType === "application/pdf"
    ? bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"
    : mimeType === "image/jpeg"
      ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : mimeType === "image/png"
        ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)
        : mimeType === "image/webp"
          ? new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
          : false;
  if (!valid) throw new Error("El contenido del archivo no coincide con su formato");
}
