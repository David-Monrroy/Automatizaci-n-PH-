import { access, cp } from "node:fs/promises";
import path from "node:path";

const projectRoot = process.cwd();
const standaloneRoot = path.join(projectRoot, ".next", "standalone");

await cp(
  path.join(projectRoot, ".next", "static"),
  path.join(standaloneRoot, ".next", "static"),
  { recursive: true },
);

const publicDirectory = path.join(projectRoot, "public");

try {
  await access(publicDirectory);
  await cp(publicDirectory, path.join(standaloneRoot, "public"), { recursive: true });
} catch {
  // El directorio public es opcional.
}

console.log("Artefacto standalone preparado.");
