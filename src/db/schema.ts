import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const systemRoleEnum = pgEnum("system_role", [
  "SUPERADMIN",
  "ADMIN_CONJUNTO",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    ...timestamps,
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("sessions_token_unique").on(table.token),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("accounts_provider_account_unique").on(
      table.providerId,
      table.accountId,
    ),
    index("accounts_user_id_idx").on(table.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

export const perfiles = pgTable("perfiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  role: systemRoleEnum("role").notNull(),
  activo: boolean("activo").default(true).notNull(),
  ...timestamps,
});

export const conjuntos = pgTable(
  "conjuntos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    nombre: varchar("nombre", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    nit: varchar("nit", { length: 40 }),
    direccion: text("direccion"),
    correoAdministracion: varchar("correo_administracion", { length: 320 }),
    zonaHoraria: varchar("zona_horaria", { length: 64 })
      .default("America/Bogota")
      .notNull(),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("conjuntos_slug_unique").on(table.slug)],
);

export const usuarioConjuntos = pgTable(
  "usuario_conjuntos",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conjuntoId: uuid("conjunto_id")
      .notNull()
      .references(() => conjuntos.id, { onDelete: "restrict" }),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.conjuntoId] }),
    uniqueIndex("usuario_conjuntos_un_conjunto_por_usuario").on(table.userId),
    index("usuario_conjuntos_conjunto_idx").on(table.conjuntoId),
  ],
);

export const unidades = pgTable(
  "unidades",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id")
      .notNull()
      .references(() => conjuntos.id, { onDelete: "restrict" }),
    codigo: varchar("codigo", { length: 40 }).notNull(),
    torre: varchar("torre", { length: 80 }).default("").notNull(),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("unidades_conjunto_torre_codigo_unique").on(
      table.conjuntoId,
      table.torre,
      table.codigo,
    ),
    index("unidades_conjunto_idx").on(table.conjuntoId),
  ],
);

export const auditoria = pgTable(
  "auditoria",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").references(() => conjuntos.id, {
      onDelete: "restrict",
    }),
    usuarioId: uuid("usuario_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    accion: varchar("accion", { length: 100 }).notNull(),
    tipoRegistro: varchar("tipo_registro", { length: 80 }).notNull(),
    registroId: uuid("registro_id"),
    solicitudId: uuid("solicitud_id"),
    datosAnteriores: jsonb("datos_anteriores"),
    datosNuevos: jsonb("datos_nuevos"),
    direccionIp: varchar("direccion_ip", { length: 64 }),
    userAgent: text("user_agent"),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("auditoria_conjunto_fecha_idx").on(table.conjuntoId, table.creadoEn),
    index("auditoria_registro_idx").on(table.tipoRegistro, table.registroId),
  ],
);

export const authSchema = {
  user: users,
  session: sessions,
  account: accounts,
  verification: verifications,
};
