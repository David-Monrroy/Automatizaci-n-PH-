import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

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

export const documentTypeEnum = pgEnum("document_type", ["CC", "CE", "PASAPORTE", "NIT", "OTRO"]);

export const vehicleTypeEnum = pgEnum("vehicle_type", ["AUTOMOVIL", "MOTO", "BICICLETA", "OTRO"]);

export const personTypeEnum = pgEnum("person_type", ["NATURAL", "JURIDICA"]);

export const requestOperationEnum = pgEnum("request_operation", ["NUEVA", "ACTUALIZACION", "ELIMINACION"]);

export const requestInformationTypeEnum = pgEnum("request_information_type", [
  "PROPIETARIO",
  "EMPLEADO_AUTORIZADO",
  "OPERADOR_TURISTICO",
  "PROVEEDOR",
  "MANTENIMIENTO",
  "ACTIVIDAD_INFORME",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "PENDIENTE_VERIFICACION",
  "PENDIENTE",
  "APROBADA",
  "RECHAZADA",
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
    uniqueIndex("unidades_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("unidades_conjunto_idx").on(table.conjuntoId),
  ],
);

export const propietarios = pgTable(
  "propietarios",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull().references(() => conjuntos.id, { onDelete: "restrict" }),
    tipoDocumento: documentTypeEnum("tipo_documento").notNull(),
    numeroDocumento: varchar("numero_documento", { length: 40 }).notNull(),
    nombre: varchar("nombre", { length: 180 }).notNull(),
    correo: varchar("correo", { length: 320 }),
    telefono: varchar("telefono", { length: 40 }),
    observaciones: text("observaciones"),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("propietarios_documento_unique").on(table.conjuntoId, table.tipoDocumento, table.numeroDocumento),
    uniqueIndex("propietarios_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("propietarios_conjunto_nombre_idx").on(table.conjuntoId, table.nombre),
  ],
);

export const propietarioUnidades = pgTable(
  "propietario_unidades",
  {
    propietarioId: uuid("propietario_id").notNull(),
    unidadId: uuid("unidad_id").notNull(),
    conjuntoId: uuid("conjunto_id").notNull(),
    principal: boolean("principal").default(false).notNull(),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.propietarioId, table.unidadId] }),
    foreignKey({
      columns: [table.conjuntoId, table.propietarioId],
      foreignColumns: [propietarios.conjuntoId, propietarios.id],
      name: "propietario_unidades_propietario_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.conjuntoId, table.unidadId],
      foreignColumns: [unidades.conjuntoId, unidades.id],
      name: "propietario_unidades_unidad_fk",
    }).onDelete("restrict"),
    index("propietario_unidades_conjunto_idx").on(table.conjuntoId),
    index("propietario_unidades_unidad_idx").on(table.unidadId),
  ],
);

export const vehiculos = pgTable(
  "vehiculos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull(),
    propietarioId: uuid("propietario_id").notNull(),
    tipo: vehicleTypeEnum("tipo").notNull(),
    placa: varchar("placa", { length: 20 }).notNull(),
    marca: varchar("marca", { length: 80 }),
    modelo: varchar("modelo", { length: 80 }),
    color: varchar("color", { length: 60 }),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      columns: [table.conjuntoId, table.propietarioId],
      foreignColumns: [propietarios.conjuntoId, propietarios.id],
      name: "vehiculos_propietario_fk",
    }).onDelete("restrict"),
    uniqueIndex("vehiculos_placa_unique").on(table.conjuntoId, table.placa),
    index("vehiculos_propietario_idx").on(table.propietarioId),
    index("vehiculos_conjunto_idx").on(table.conjuntoId),
  ],
);

export const mascotas = pgTable(
  "mascotas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull(),
    propietarioId: uuid("propietario_id").notNull(),
    nombre: varchar("nombre", { length: 120 }).notNull(),
    especie: varchar("especie", { length: 80 }).notNull(),
    raza: varchar("raza", { length: 120 }),
    color: varchar("color", { length: 80 }),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      columns: [table.conjuntoId, table.propietarioId],
      foreignColumns: [propietarios.conjuntoId, propietarios.id],
      name: "mascotas_propietario_fk",
    }).onDelete("restrict"),
    index("mascotas_propietario_idx").on(table.propietarioId),
    index("mascotas_conjunto_idx").on(table.conjuntoId),
  ],
);

export const empleadosAutorizados = pgTable(
  "empleados_autorizados",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id")
      .notNull()
      .references(() => conjuntos.id, { onDelete: "restrict" }),
    codigo: varchar("codigo", { length: 24 }).notNull(),
    tipoDocumento: documentTypeEnum("tipo_documento").notNull(),
    numeroDocumento: varchar("numero_documento", { length: 40 }).notNull(),
    nombre: varchar("nombre", { length: 180 }).notNull(),
    telefono: varchar("telefono", { length: 40 }),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("empleados_autorizados_documento_unique").on(
      table.conjuntoId,
      table.tipoDocumento,
      table.numeroDocumento,
    ),
    uniqueIndex("empleados_autorizados_codigo_unique").on(table.conjuntoId, table.codigo),
    uniqueIndex("empleados_autorizados_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("empleados_autorizados_conjunto_nombre_idx").on(table.conjuntoId, table.nombre),
  ],
);

export const empleadoAutorizaciones = pgTable(
  "empleado_autorizaciones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull(),
    empleadoId: uuid("empleado_id").notNull(),
    propietarioId: uuid("propietario_id").notNull(),
    unidadId: uuid("unidad_id").notNull(),
    labor: varchar("labor", { length: 160 }).notNull(),
    diasAutorizados: jsonb("dias_autorizados").$type<string[]>().default([]).notNull(),
    horaInicio: time("hora_inicio", { precision: 0 }).notNull(),
    horaFin: time("hora_fin", { precision: 0 }).notNull(),
    fechaInicio: date("fecha_inicio").notNull(),
    fechaFin: date("fecha_fin").notNull(),
    autorizaIngreso: boolean("autoriza_ingreso").default(true).notNull(),
    observaciones: text("observaciones"),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("empleado_autorizaciones_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    foreignKey({
      columns: [table.conjuntoId, table.empleadoId],
      foreignColumns: [empleadosAutorizados.conjuntoId, empleadosAutorizados.id],
      name: "empleado_autorizaciones_empleado_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.conjuntoId, table.propietarioId],
      foreignColumns: [propietarios.conjuntoId, propietarios.id],
      name: "empleado_autorizaciones_propietario_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.conjuntoId, table.unidadId],
      foreignColumns: [unidades.conjuntoId, unidades.id],
      name: "empleado_autorizaciones_unidad_fk",
    }).onDelete("restrict"),
    index("empleado_autorizaciones_conjunto_estado_idx").on(table.conjuntoId, table.activo, table.fechaFin),
    index("empleado_autorizaciones_propietario_idx").on(table.propietarioId),
    index("empleado_autorizaciones_empleado_idx").on(table.empleadoId),
    index("empleado_autorizaciones_unidad_idx").on(table.unidadId),
    check("empleado_autorizaciones_fechas_check", sql`${table.fechaFin} >= ${table.fechaInicio}`),
    check("empleado_autorizaciones_horas_check", sql`${table.horaFin} > ${table.horaInicio}`),
    check("empleado_autorizaciones_dias_check", sql`jsonb_array_length(${table.diasAutorizados}) > 0`),
  ],
);

export const empleadoContadores = pgTable("empleado_contadores", {
  conjuntoId: uuid("conjunto_id")
    .primaryKey()
    .references(() => conjuntos.id, { onDelete: "restrict" }),
  ultimoValor: bigint("ultimo_valor", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const operadoresTuristicos = pgTable(
  "operadores_turisticos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id")
      .notNull()
      .references(() => conjuntos.id, { onDelete: "restrict" }),
    codigo: varchar("codigo", { length: 24 }).notNull(),
    tipoPersona: personTypeEnum("tipo_persona").notNull(),
    tipoDocumento: documentTypeEnum("tipo_documento").notNull(),
    numeroDocumento: varchar("numero_documento", { length: 40 }).notNull(),
    nombre: varchar("nombre", { length: 180 }).notNull(),
    correo: varchar("correo", { length: 320 }),
    telefono: varchar("telefono", { length: 40 }),
    empresaAgencia: varchar("empresa_agencia", { length: 180 }),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("operadores_turisticos_documento_unique").on(
      table.conjuntoId,
      table.tipoDocumento,
      table.numeroDocumento,
    ),
    uniqueIndex("operadores_turisticos_codigo_unique").on(table.conjuntoId, table.codigo),
    uniqueIndex("operadores_turisticos_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("operadores_turisticos_conjunto_nombre_idx").on(table.conjuntoId, table.nombre),
  ],
);

export const operadorGestiones = pgTable(
  "operador_gestiones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull(),
    operadorId: uuid("operador_id").notNull(),
    propietarioId: uuid("propietario_id").notNull(),
    unidadId: uuid("unidad_id").notNull(),
    autorizaGestion: boolean("autoriza_gestion").default(true).notNull(),
    observaciones: text("observaciones"),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("operador_gestiones_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    uniqueIndex("operador_gestiones_relacion_unique").on(
      table.conjuntoId,
      table.operadorId,
      table.propietarioId,
      table.unidadId,
    ),
    foreignKey({
      columns: [table.conjuntoId, table.operadorId],
      foreignColumns: [operadoresTuristicos.conjuntoId, operadoresTuristicos.id],
      name: "operador_gestiones_operador_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.conjuntoId, table.propietarioId],
      foreignColumns: [propietarios.conjuntoId, propietarios.id],
      name: "operador_gestiones_propietario_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.conjuntoId, table.unidadId],
      foreignColumns: [unidades.conjuntoId, unidades.id],
      name: "operador_gestiones_unidad_fk",
    }).onDelete("restrict"),
    index("operador_gestiones_conjunto_estado_idx").on(table.conjuntoId, table.activo),
    index("operador_gestiones_propietario_idx").on(table.propietarioId),
    index("operador_gestiones_operador_idx").on(table.operadorId),
    index("operador_gestiones_unidad_idx").on(table.unidadId),
  ],
);

export const operadorContadores = pgTable("operador_contadores", {
  conjuntoId: uuid("conjunto_id")
    .primaryKey()
    .references(() => conjuntos.id, { onDelete: "restrict" }),
  ultimoValor: bigint("ultimo_valor", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const proveedores = pgTable(
  "proveedores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id")
      .notNull()
      .references(() => conjuntos.id, { onDelete: "restrict" }),
    codigo: varchar("codigo", { length: 24 }).notNull(),
    tipoDocumento: documentTypeEnum("tipo_documento"),
    numeroDocumento: varchar("numero_documento", { length: 40 }),
    nombre: varchar("nombre", { length: 180 }).notNull(),
    servicio: varchar("servicio", { length: 180 }).notNull(),
    nombreContacto: varchar("nombre_contacto", { length: 180 }),
    cargoContacto: varchar("cargo_contacto", { length: 120 }),
    correo: varchar("correo", { length: 320 }),
    telefono: varchar("telefono", { length: 40 }),
    frecuencia: varchar("frecuencia", { length: 80 }),
    requiereContrato: boolean("requiere_contrato").default(false).notNull(),
    fechaInicioContrato: date("fecha_inicio_contrato"),
    fechaFinContrato: date("fecha_fin_contrato"),
    observaciones: text("observaciones"),
    activo: boolean("activo").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("proveedores_conjunto_codigo_unique").on(table.conjuntoId, table.codigo),
    uniqueIndex("proveedores_documento_unique")
      .on(table.conjuntoId, table.tipoDocumento, table.numeroDocumento)
      .where(sql`${table.tipoDocumento} is not null and ${table.numeroDocumento} is not null`),
    uniqueIndex("proveedores_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("proveedores_conjunto_nombre_idx").on(table.conjuntoId, table.nombre),
    index("proveedores_conjunto_servicio_idx").on(table.conjuntoId, table.servicio),
    check(
      "proveedores_fechas_contrato_check",
      sql`${table.fechaFinContrato} is null or ${table.fechaInicioContrato} is null or ${table.fechaFinContrato} >= ${table.fechaInicioContrato}`,
    ),
  ],
);

export const proveedorContadores = pgTable("proveedor_contadores", {
  conjuntoId: uuid("conjunto_id")
    .primaryKey()
    .references(() => conjuntos.id, { onDelete: "restrict" }),
  ultimoValor: bigint("ultimo_valor", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const solicitudes = pgTable(
  "solicitudes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull().references(() => conjuntos.id, { onDelete: "restrict" }),
    codigo: varchar("codigo", { length: 24 }).notNull(),
    operacion: requestOperationEnum("operacion").notNull(),
    tipoInformacion: requestInformationTypeEnum("tipo_informacion").notNull(),
    estado: requestStatusEnum("estado").default("PENDIENTE_VERIFICACION").notNull(),
    solicitanteNombre: varchar("solicitante_nombre", { length: 180 }).notNull(),
    solicitanteCorreo: varchar("solicitante_correo", { length: 320 }).notNull(),
    solicitanteTelefono: varchar("solicitante_telefono", { length: 40 }),
    referencia: varchar("referencia", { length: 160 }),
    detalle: text("detalle"),
    registroObjetivoId: uuid("registro_objetivo_id"),
    datosPropuestos: jsonb("datos_propuestos").$type<Record<string, unknown>>().default({}).notNull(),
    correoVerificadoAt: timestamp("correo_verificado_at", { withTimezone: true }),
    enviadaAt: timestamp("enviada_at", { withTimezone: true }),
    revisadoPor: uuid("revisado_por").references(() => users.id, { onDelete: "restrict" }),
    revisadoAt: timestamp("revisado_at", { withTimezone: true }),
    observacionesAdministrador: text("observaciones_administrador"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("solicitudes_conjunto_codigo_unique").on(table.conjuntoId, table.codigo),
    uniqueIndex("solicitudes_conjunto_id_id_unique").on(table.conjuntoId, table.id),
    index("solicitudes_conjunto_estado_fecha_idx").on(table.conjuntoId, table.estado, table.createdAt),
    index("solicitudes_conjunto_tipo_idx").on(table.conjuntoId, table.tipoInformacion),
    index("solicitudes_registro_objetivo_idx").on(table.conjuntoId, table.registroObjetivoId),
    check(
      "solicitudes_revision_completa_check",
      sql`${table.estado} not in ('APROBADA', 'RECHAZADA') or (${table.revisadoPor} is not null and ${table.revisadoAt} is not null)`,
    ),
  ],
);

export const solicitudContadores = pgTable("solicitud_contadores", {
  conjuntoId: uuid("conjunto_id").primaryKey().references(() => conjuntos.id, { onDelete: "restrict" }),
  ultimoValor: bigint("ultimo_valor", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const solicitudVerificaciones = pgTable(
  "solicitud_verificaciones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conjuntoId: uuid("conjunto_id").notNull(),
    solicitudId: uuid("solicitud_id").notNull(),
    codigoHash: varchar("codigo_hash", { length: 64 }).notNull(),
    expiraAt: timestamp("expira_at", { withTimezone: true }).notNull(),
    intentos: integer("intentos").default(0).notNull(),
    verificadoAt: timestamp("verificado_at", { withTimezone: true }),
    direccionIp: varchar("direccion_ip", { length: 64 }),
    userAgent: text("user_agent"),
    proveedorMensajeId: varchar("proveedor_mensaje_id", { length: 160 }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("solicitud_verificaciones_solicitud_unique").on(table.solicitudId),
    foreignKey({
      columns: [table.conjuntoId, table.solicitudId],
      foreignColumns: [solicitudes.conjuntoId, solicitudes.id],
      name: "solicitud_verificaciones_solicitud_fk",
    }).onDelete("restrict"),
    index("solicitud_verificaciones_ip_fecha_idx").on(table.conjuntoId, table.direccionIp, table.createdAt),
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
    solicitudId: uuid("solicitud_id").references(() => solicitudes.id, { onDelete: "restrict" }),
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
