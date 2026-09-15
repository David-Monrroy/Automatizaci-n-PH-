import "dotenv/config";

import { eq } from "drizzle-orm";

if (process.env.NODE_ENV === "production") {
  throw new Error("La semilla de demostración no puede ejecutarse en producción");
}

process.env.ALLOW_DEV_SIGNUP = "true";

const [{ auth }, { authDb, authPool }, schema] = await Promise.all([
  import("@/lib/auth"),
  import("@/db"),
  import("@/db/schema"),
]);

const CONJUNTO_A = "10000000-0000-4000-8000-000000000001";
const CONJUNTO_B = "20000000-0000-4000-8000-000000000002";
const DEMO_PASSWORD = "Demo-Segura-2026!";

const demoUsers = [
  { email: "superadmin@gestionph.test", name: "Superadministrador", role: "SUPERADMIN" as const },
  {
    email: "admin@trescarabelas.test",
    name: "Administrador Carabelas",
    role: "ADMIN_CONJUNTO" as const,
    conjuntoId: CONJUNTO_A,
  },
  {
    email: "admin@conjuntob.test",
    name: "Administrador Conjunto B",
    role: "ADMIN_CONJUNTO" as const,
    conjuntoId: CONJUNTO_B,
  },
];

try {
  await authDb
    .insert(schema.conjuntos)
    .values([
      {
        id: CONJUNTO_A,
        nombre: "Edificio Las Tres Carabelas",
        slug: "las-tres-carabelas",
        direccion: "Cartagena, Colombia",
        correoAdministracion: "admin@trescarabelas.test",
      },
      {
        id: CONJUNTO_B,
        nombre: "Conjunto B",
        slug: "conjunto-b",
        correoAdministracion: "admin@conjuntob.test",
      },
    ])
    .onConflictDoNothing();

  for (const demoUser of demoUsers) {
    let [existingUser] = await authDb
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, demoUser.email))
      .limit(1);

    if (!existingUser) {
      const created = await auth.api.signUpEmail({
        body: {
          email: demoUser.email,
          name: demoUser.name,
          password: DEMO_PASSWORD,
        },
      });
      existingUser = { id: created.user.id };
    }

    await authDb
      .insert(schema.perfiles)
      .values({ userId: existingUser.id, role: demoUser.role })
      .onConflictDoUpdate({
        target: schema.perfiles.userId,
        set: { role: demoUser.role, activo: true, updatedAt: new Date() },
      });

    if (demoUser.conjuntoId) {
      await authDb
        .insert(schema.usuarioConjuntos)
        .values({ userId: existingUser.id, conjuntoId: demoUser.conjuntoId })
        .onConflictDoUpdate({
          target: schema.usuarioConjuntos.userId,
          set: { conjuntoId: demoUser.conjuntoId, activo: true, updatedAt: new Date() },
        });
    }
  }

  await authDb
    .insert(schema.unidades)
    .values([
      { conjuntoId: CONJUNTO_A, torre: "Torre 1", codigo: "101" },
      { conjuntoId: CONJUNTO_A, torre: "Torre 1", codigo: "102" },
      { conjuntoId: CONJUNTO_B, torre: "Torre A", codigo: "201" },
    ])
    .onConflictDoNothing();

  console.log("Datos de demostración listos.");
  console.log("Usuarios: superadmin@gestionph.test, admin@trescarabelas.test, admin@conjuntob.test");
  console.log(`Contraseña local compartida: ${DEMO_PASSWORD}`);
} finally {
  await authPool.end();
}
