import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { env } from "@/lib/env";

function s3Config() {
  const values = [env.S3_ENDPOINT, env.S3_REGION, env.S3_BUCKET, env.S3_ACCESS_KEY_ID, env.S3_SECRET_ACCESS_KEY].map((value) => value?.trim() ?? "");
  if (values.every(Boolean)) return { endpoint: values[0]!, region: values[1]!, bucket: values[2]!, accessKeyId: values[3]!, secretAccessKey: values[4]! };
  if (values.some(Boolean)) throw new Error("La configuración S3 está incompleta");
  if (env.NODE_ENV === "production" && env.ALLOW_LOCAL_FILE_STORAGE !== "true") throw new Error("El almacenamiento privado no está configurado");
  return null;
}

function client(config: NonNullable<ReturnType<typeof s3Config>>) {
  return new S3Client({ endpoint: config.endpoint, region: config.region, forcePathStyle: true, credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } });
}

function localPath(key: string) {
  const root = path.resolve(process.cwd(), ".local-storage", "evidencias");
  const target = path.resolve(root, key);
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error("Ruta de evidencia no válida");
  return { root, target };
}

export async function storeEvidence(key: string, bytes: Uint8Array, contentType: string) {
  const config = s3Config();
  if (config) {
    await client(config).send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: bytes, ContentType: contentType }));
    return;
  }
  const location = localPath(key);
  await mkdir(path.dirname(location.target), { recursive: true });
  await writeFile(location.target, bytes);
}

export async function loadEvidence(key: string) {
  const config = s3Config();
  if (config) {
    const result = await client(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    if (!result.Body) throw new Error("El archivo no está disponible");
    return Buffer.from(await result.Body.transformToByteArray());
  }
  return readFile(/* turbopackIgnore: true */ localPath(key).target);
}

export async function deleteEvidence(key: string) {
  const config = s3Config();
  if (config) {
    await client(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    return;
  }
  await unlink(localPath(key).target).catch(() => undefined);
}
