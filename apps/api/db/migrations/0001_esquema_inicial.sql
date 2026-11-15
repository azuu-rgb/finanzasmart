-- =====================================================================
-- FinanzasSmart · Esquema relacional definitivo (PostgreSQL 16)
-- Generado desde la fuente única del diseño. Compatible con migraciones
-- expand/contract (se usan CHECK en lugar de tipos ENUM).
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE moneda (
  codigo char(3) PRIMARY KEY CHECK (codigo ~ '^[A-Z]{3}$'),
  nombre varchar(60) NOT NULL,
  simbolo varchar(5),
  decimales smallint NOT NULL DEFAULT 2 CHECK (decimales BETWEEN 0 AND 4),
  activa boolean NOT NULL DEFAULT true
);

CREATE TABLE rol (
  codigo varchar(20) PRIMARY KEY,
  nombre varchar(60) NOT NULL,
  descripcion varchar(200)
);

CREATE TABLE permiso (
  codigo varchar(40) PRIMARY KEY,
  descripcion varchar(200) NOT NULL
);

CREATE TABLE rol_permiso (
  rol_codigo varchar(20) NOT NULL REFERENCES rol(codigo) ON DELETE CASCADE,
  permiso_codigo varchar(40) NOT NULL REFERENCES permiso(codigo) ON DELETE CASCADE,
  PRIMARY KEY (rol_codigo, permiso_codigo)
);

CREATE TABLE usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correo varchar(254) NOT NULL,
  password_hash varchar(255) NOT NULL,
  estado varchar(12) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ACTIVO','BLOQUEADO','ELIMINADO')),
  correo_verificado_en timestamptz,
  intentos_fallidos smallint NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta timestamptz,
  ultimo_acceso_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz
);

CREATE TABLE perfil_usuario (
  usuario_id uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  nombres varchar(80) NOT NULL,
  apellidos varchar(80) NOT NULL,
  telefono varchar(20),
  fecha_nacimiento date,
  avatar_url varchar(300),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE preferencia_usuario (
  usuario_id uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  moneda_codigo char(3) NOT NULL DEFAULT 'MXN' REFERENCES moneda(codigo) ON DELETE RESTRICT,
  idioma varchar(5) NOT NULL DEFAULT 'es-MX',
  zona_horaria varchar(40) NOT NULL DEFAULT 'America/Mexico_City',
  formato_fecha varchar(12) NOT NULL DEFAULT 'DD/MM/YYYY',
  tema varchar(10) NOT NULL DEFAULT 'SISTEMA' CHECK (tema IN ('CLARO','OSCURO','SISTEMA')),
  dia_inicio_mes smallint NOT NULL DEFAULT 1 CHECK (dia_inicio_mes BETWEEN 1 AND 28),
  notif_alerta_presupuesto boolean NOT NULL DEFAULT true,
  notif_meta boolean NOT NULL DEFAULT true,
  notif_correo boolean NOT NULL DEFAULT true,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sesion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  dispositivo varchar(120),
  ip inet,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  revocada_en timestamptz,
  CONSTRAINT ck_sesion_vigencia CHECK (expira_en > creada_en)
);

CREATE TABLE token_seguridad (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  proposito varchar(20) NOT NULL CHECK (proposito IN ('VERIFICAR_CORREO','RECUPERAR_PASSWORD')),
  token_hash varchar(64) NOT NULL UNIQUE,
  creado_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  usado_en timestamptz,
  CONSTRAINT ck_token_vigencia CHECK (expira_en > creado_en)
);

CREATE TABLE familia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre varchar(80) NOT NULL,
  creada_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creada_en timestamptz NOT NULL DEFAULT now(),
  eliminada_en timestamptz
);

CREATE TABLE miembro_familia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  familia_id uuid NOT NULL REFERENCES familia(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  rol_codigo varchar(20) NOT NULL REFERENCES rol(codigo) ON DELETE RESTRICT,
  estado varchar(10) NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO','REMOVIDO')),
  unido_en timestamptz NOT NULL DEFAULT now(),
  removido_en timestamptz,
  CONSTRAINT uq_miembro UNIQUE (familia_id, usuario_id),
  CONSTRAINT ck_miembro_estado CHECK ((estado = 'REMOVIDO') = (removido_en IS NOT NULL))
);

CREATE TABLE invitacion_familia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  familia_id uuid NOT NULL REFERENCES familia(id) ON DELETE CASCADE,
  correo_invitado varchar(254) NOT NULL,
  rol_codigo varchar(20) NOT NULL REFERENCES rol(codigo) ON DELETE RESTRICT,
  token_hash varchar(64) NOT NULL UNIQUE,
  estado varchar(10) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ACEPTADA','RECHAZADA','EXPIRADA','CANCELADA')),
  invitada_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  respondida_en timestamptz,
  CONSTRAINT ck_invitacion_vigencia CHECK (expira_en > creada_en)
);

CREATE TABLE espacio_financiero (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo varchar(10) NOT NULL CHECK (tipo IN ('PERSONAL','FAMILIAR')),
  usuario_id uuid REFERENCES usuario(id) ON DELETE RESTRICT,
  familia_id uuid REFERENCES familia(id) ON DELETE RESTRICT,
  moneda_codigo char(3) NOT NULL DEFAULT 'MXN' REFERENCES moneda(codigo) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_espacio_dueno CHECK ((tipo = 'PERSONAL' AND usuario_id IS NOT NULL AND familia_id IS NULL) OR (tipo = 'FAMILIAR' AND familia_id IS NOT NULL AND usuario_id IS NULL))
);

CREATE TABLE cuenta_financiera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  nombre varchar(80) NOT NULL,
  tipo varchar(20) NOT NULL CHECK (tipo IN ('EFECTIVO','BANCARIA','TARJETA_CREDITO','AHORRO','BILLETERA_DIGITAL')),
  moneda_codigo char(3) NOT NULL REFERENCES moneda(codigo) ON DELETE RESTRICT,
  saldo_inicial numeric(14,2) NOT NULL DEFAULT 0,
  activa boolean NOT NULL DEFAULT true,
  creada_en timestamptz NOT NULL DEFAULT now(),
  archivada_en timestamptz,
  CONSTRAINT uq_cuenta_espacio UNIQUE (id, espacio_id),
  CONSTRAINT uq_cuenta_moneda UNIQUE (id, moneda_codigo)
);

CREATE TABLE categoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  nombre varchar(60) NOT NULL,
  tipo varchar(7) NOT NULL CHECK (tipo IN ('INGRESO','GASTO')),
  categoria_padre_id uuid,
  icono varchar(40),
  color char(7) CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  es_predeterminada boolean NOT NULL DEFAULT false,
  activa boolean NOT NULL DEFAULT true,
  creada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_categoria_espacio UNIQUE (id, espacio_id),
  CONSTRAINT uq_categoria_tipo UNIQUE (id, tipo),
  CONSTRAINT ck_categoria_no_propia CHECK (categoria_padre_id IS DISTINCT FROM id)
);

CREATE TABLE movimiento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  tipo varchar(13) NOT NULL CHECK (tipo IN ('INGRESO','GASTO','TRANSFERENCIA')),
  monto numeric(14,2) NOT NULL CHECK (monto > 0),
  moneda_codigo char(3) NOT NULL REFERENCES moneda(codigo) ON DELETE RESTRICT,
  fecha_operacion date NOT NULL,
  descripcion varchar(200),
  notas text,
  categoria_id uuid,
  cuenta_origen_id uuid,
  cuenta_destino_id uuid,
  registrado_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  version integer NOT NULL DEFAULT 1,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid REFERENCES usuario(id) ON DELETE RESTRICT,
  CONSTRAINT ck_mov_estructura CHECK ((tipo = 'INGRESO' AND cuenta_destino_id IS NOT NULL AND cuenta_origen_id IS NULL AND categoria_id IS NOT NULL) OR (tipo = 'GASTO' AND cuenta_origen_id IS NOT NULL AND cuenta_destino_id IS NULL AND categoria_id IS NOT NULL) OR (tipo = 'TRANSFERENCIA' AND cuenta_origen_id IS NOT NULL AND cuenta_destino_id IS NOT NULL AND cuenta_origen_id <> cuenta_destino_id AND categoria_id IS NULL)),
  CONSTRAINT ck_mov_baja CHECK ((eliminado_en IS NULL) = (eliminado_por IS NULL))
);

CREATE TABLE presupuesto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  categoria_id uuid,
  periodo_inicio date NOT NULL CHECK (EXTRACT(DAY FROM periodo_inicio) = 1),
  limite numeric(14,2) NOT NULL CHECK (limite > 0),
  moneda_codigo char(3) NOT NULL REFERENCES moneda(codigo) ON DELETE RESTRICT,
  umbral_alerta_pct smallint NOT NULL DEFAULT 90 CHECK (umbral_alerta_pct BETWEEN 1 AND 100),
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE alerta_presupuesto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  presupuesto_id uuid NOT NULL REFERENCES presupuesto(id) ON DELETE CASCADE,
  nivel varchar(8) NOT NULL CHECK (nivel IN ('UMBRAL','EXCEDIDO')),
  porcentaje_consumo numeric(6,2) NOT NULL,
  gasto_acumulado numeric(14,2) NOT NULL,
  disparada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_alerta_nivel UNIQUE (presupuesto_id, nivel)
);

CREATE TABLE meta_ahorro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  nombre varchar(80) NOT NULL,
  descripcion varchar(200),
  monto_objetivo numeric(14,2) NOT NULL CHECK (monto_objetivo > 0),
  moneda_codigo char(3) NOT NULL REFERENCES moneda(codigo) ON DELETE RESTRICT,
  fecha_limite date,
  estado varchar(10) NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA','PAUSADA','LOGRADA','CANCELADA')),
  cuenta_destino_id uuid,
  creada_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  creada_en timestamptz NOT NULL DEFAULT now(),
  lograda_en timestamptz,
  eliminada_en timestamptz,
  CONSTRAINT ck_meta_lograda CHECK ((estado = 'LOGRADA') = (lograda_en IS NOT NULL))
);

CREATE TABLE aporte_meta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meta_id uuid NOT NULL REFERENCES meta_ahorro(id) ON DELETE RESTRICT,
  monto numeric(14,2) NOT NULL CHECK (monto > 0),
  fecha_aporte date NOT NULL,
  movimiento_id uuid UNIQUE REFERENCES movimiento(id) ON DELETE RESTRICT,
  registrado_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  nota varchar(200),
  creado_en timestamptz NOT NULL DEFAULT now(),
  anulado_en timestamptz
);

CREATE TABLE reporte_generado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  solicitado_por uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT,
  tipo varchar(30) NOT NULL CHECK (tipo IN ('GASTOS_POR_CATEGORIA','INGRESOS_VS_GASTOS','FLUJO_MENSUAL','CUMPLIMIENTO_PRESUPUESTO','PROGRESO_METAS')),
  periodo_inicio date NOT NULL,
  periodo_fin date NOT NULL,
  parametros jsonb NOT NULL DEFAULT '{}'::jsonb,
  formato varchar(8) NOT NULL DEFAULT 'PANTALLA' CHECK (formato IN ('PANTALLA','PDF','CSV')),
  archivo_ruta varchar(300),
  generado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_reporte_periodo CHECK (periodo_fin >= periodo_inicio)
);

CREATE TABLE recomendacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE RESTRICT,
  tipo varchar(20) NOT NULL CHECK (tipo IN ('AHORRO','REDUCCION_GASTO','ALERTA_HABITO','PROYECCION','META')),
  severidad varchar(7) NOT NULL DEFAULT 'INFO' CHECK (severidad IN ('INFO','AVISO','CRITICA')),
  titulo varchar(120) NOT NULL,
  mensaje varchar(500) NOT NULL,
  evidencia jsonb,
  modelo_version varchar(30),
  generada_en timestamptz NOT NULL DEFAULT now(),
  vista_en timestamptz,
  descartada_en timestamptz
);

CREATE TABLE notificacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  tipo varchar(20) NOT NULL CHECK (tipo IN ('ALERTA_PRESUPUESTO','META_LOGRADA','INVITACION_FAMILIA','RECOMENDACION','SEGURIDAD','SISTEMA')),
  titulo varchar(120) NOT NULL,
  mensaje varchar(500) NOT NULL,
  entidad_tipo varchar(30),
  entidad_id uuid,
  creada_en timestamptz NOT NULL DEFAULT now(),
  leida_en timestamptz
);

CREATE TABLE auditoria (
  id bigint GENERATED ALWAYS AS IDENTITY,
  ocurrido_en timestamptz NOT NULL DEFAULT now(),
  usuario_id uuid,
  espacio_id uuid,
  entidad varchar(40) NOT NULL,
  entidad_id uuid,
  accion varchar(15) NOT NULL CHECK (accion IN ('CREAR','ACTUALIZAR','ELIMINAR','LOGIN','LOGIN_FALLIDO','LOGOUT','CAMBIO_PASSWORD')),
  datos_antes jsonb,
  datos_despues jsonb,
  ip inet,
  PRIMARY KEY (id, ocurrido_en)
) PARTITION BY RANGE (ocurrido_en);

-- Llaves foráneas compuestas (aislamiento por espacio, tipo y moneda)

ALTER TABLE categoria ADD CONSTRAINT fk_categoria_padre FOREIGN KEY (categoria_padre_id, espacio_id) REFERENCES categoria (id, espacio_id);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_categoria_espacio FOREIGN KEY (categoria_id, espacio_id) REFERENCES categoria (id, espacio_id);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_categoria_tipo FOREIGN KEY (categoria_id, tipo) REFERENCES categoria (id, tipo);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_origen_espacio FOREIGN KEY (cuenta_origen_id, espacio_id) REFERENCES cuenta_financiera (id, espacio_id);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_origen_moneda FOREIGN KEY (cuenta_origen_id, moneda_codigo) REFERENCES cuenta_financiera (id, moneda_codigo);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_destino_espacio FOREIGN KEY (cuenta_destino_id, espacio_id) REFERENCES cuenta_financiera (id, espacio_id);
ALTER TABLE movimiento ADD CONSTRAINT fk_mov_destino_moneda FOREIGN KEY (cuenta_destino_id, moneda_codigo) REFERENCES cuenta_financiera (id, moneda_codigo);
ALTER TABLE presupuesto ADD CONSTRAINT fk_presupuesto_categoria FOREIGN KEY (categoria_id, espacio_id) REFERENCES categoria (id, espacio_id);
ALTER TABLE meta_ahorro ADD CONSTRAINT fk_meta_cuenta FOREIGN KEY (cuenta_destino_id, espacio_id) REFERENCES cuenta_financiera (id, espacio_id);

-- Particiones mensuales de la bitácora (se crean por job o pg_partman)
CREATE TABLE auditoria_2026_11 PARTITION OF auditoria FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE auditoria_2026_12 PARTITION OF auditoria FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
CREATE TABLE auditoria_default PARTITION OF auditoria DEFAULT;

-- Índices recomendados
CREATE UNIQUE INDEX ux_usuario_correo ON usuario (lower(correo)) WHERE eliminado_en IS NULL;
CREATE INDEX ix_sesion_activa ON sesion (usuario_id) WHERE revocada_en IS NULL;
CREATE INDEX ix_token_pendiente ON token_seguridad (usuario_id, proposito) WHERE usado_en IS NULL;
CREATE INDEX ix_miembro_usuario ON miembro_familia (usuario_id) WHERE estado = 'ACTIVO';
CREATE UNIQUE INDEX ux_invitacion_pendiente ON invitacion_familia (familia_id, lower(correo_invitado)) WHERE estado = 'PENDIENTE';
CREATE INDEX ix_invitacion_correo ON invitacion_familia (lower(correo_invitado)) WHERE estado = 'PENDIENTE';
CREATE UNIQUE INDEX ux_espacio_usuario ON espacio_financiero (usuario_id) WHERE tipo = 'PERSONAL';
CREATE UNIQUE INDEX ux_espacio_familia ON espacio_financiero (familia_id) WHERE tipo = 'FAMILIAR';
CREATE UNIQUE INDEX ux_cuenta_nombre ON cuenta_financiera (espacio_id, lower(nombre));
CREATE INDEX ix_cuenta_espacio ON cuenta_financiera (espacio_id) WHERE archivada_en IS NULL;
CREATE UNIQUE INDEX ux_categoria_nombre ON categoria (espacio_id, tipo, lower(nombre));
CREATE INDEX ix_categoria_padre ON categoria (categoria_padre_id) WHERE categoria_padre_id IS NOT NULL;
CREATE INDEX ix_mov_espacio_fecha ON movimiento (espacio_id, fecha_operacion DESC, id DESC) WHERE eliminado_en IS NULL;
CREATE INDEX ix_mov_categoria_fecha ON movimiento (espacio_id, categoria_id, fecha_operacion) WHERE eliminado_en IS NULL AND tipo = 'GASTO';
CREATE INDEX ix_mov_origen ON movimiento (cuenta_origen_id) WHERE eliminado_en IS NULL;
CREATE INDEX ix_mov_destino ON movimiento (cuenta_destino_id) WHERE eliminado_en IS NULL;
CREATE INDEX ix_mov_registrado ON movimiento (registrado_por, fecha_operacion DESC) WHERE eliminado_en IS NULL;
CREATE INDEX ix_mov_descripcion_trgm ON movimiento USING gin (descripcion gin_trgm_ops);
CREATE UNIQUE INDEX ux_presupuesto_periodo ON presupuesto (espacio_id, COALESCE(categoria_id, '00000000-0000-0000-0000-000000000000'::uuid), periodo_inicio) WHERE activo;
CREATE INDEX ix_presupuesto_espacio_periodo ON presupuesto (espacio_id, periodo_inicio);
CREATE INDEX ix_meta_espacio_estado ON meta_ahorro (espacio_id, estado) WHERE eliminada_en IS NULL;
CREATE UNIQUE INDEX ux_meta_nombre ON meta_ahorro (espacio_id, lower(nombre)) WHERE eliminada_en IS NULL;
CREATE INDEX ix_aporte_meta_fecha ON aporte_meta (meta_id, fecha_aporte) WHERE anulado_en IS NULL;
CREATE INDEX ix_reporte_espacio ON reporte_generado (espacio_id, generado_en DESC);
CREATE INDEX ix_reco_activas ON recomendacion (espacio_id, generada_en DESC) WHERE descartada_en IS NULL;
CREATE INDEX ix_notif_no_leidas ON notificacion (usuario_id, creada_en DESC) WHERE leida_en IS NULL;
CREATE INDEX ix_aud_entidad ON auditoria (entidad, entidad_id, ocurrido_en DESC);
CREATE INDEX ix_aud_usuario ON auditoria (usuario_id, ocurrido_en DESC);


-- =====================================================================
-- Funciones y disparadores (reglas que deben cumplirse en la base de datos)
-- =====================================================================
CREATE FUNCTION fn_movimiento_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.espacio_id <> OLD.espacio_id OR NEW.tipo <> OLD.tipo THEN
    RAISE EXCEPTION 'El espacio y el tipo de un movimiento son inmutables';
  END IF;
  NEW.version := OLD.version + 1;
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;
CREATE TRIGGER tg_movimiento_version BEFORE UPDATE ON movimiento FOR EACH ROW EXECUTE FUNCTION fn_movimiento_version();

CREATE FUNCTION fn_auditar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r jsonb; a jsonb; d jsonb; acc text;
BEGIN
  IF TG_OP = 'DELETE' THEN r := to_jsonb(OLD); a := r; d := NULL; acc := 'ELIMINAR';
  ELSIF TG_OP = 'INSERT' THEN r := to_jsonb(NEW); a := NULL; d := r; acc := 'CREAR';
  ELSE r := to_jsonb(NEW); a := to_jsonb(OLD); d := r; acc := 'ACTUALIZAR'; END IF;
  INSERT INTO auditoria (usuario_id, espacio_id, entidad, entidad_id, accion, datos_antes, datos_despues)
  VALUES (NULLIF(current_setting('app.usuario_id', true), '')::uuid,
          NULLIF(r ->> 'espacio_id', '')::uuid, TG_ARGV[0], (r ->> 'id')::uuid, acc, a, d);
  RETURN NULL;
END $$;
CREATE TRIGGER tg_aud_movimiento AFTER INSERT OR UPDATE OR DELETE ON movimiento FOR EACH ROW EXECUTE FUNCTION fn_auditar('movimiento');
CREATE TRIGGER tg_aud_presupuesto AFTER INSERT OR UPDATE OR DELETE ON presupuesto FOR EACH ROW EXECUTE FUNCTION fn_auditar('presupuesto');
CREATE TRIGGER tg_aud_meta AFTER INSERT OR UPDATE OR DELETE ON meta_ahorro FOR EACH ROW EXECUTE FUNCTION fn_auditar('meta_ahorro');
CREATE TRIGGER tg_aud_categoria AFTER INSERT OR UPDATE OR DELETE ON categoria FOR EACH ROW EXECUTE FUNCTION fn_auditar('categoria');
CREATE TRIGGER tg_aud_miembro AFTER INSERT OR UPDATE OR DELETE ON miembro_familia FOR EACH ROW EXECUTE FUNCTION fn_auditar('miembro_familia');

CREATE FUNCTION fn_auditoria_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'La bitácora de auditoría es de solo inserción'; END $$;
CREATE TRIGGER tg_auditoria_inmutable BEFORE UPDATE OR DELETE ON auditoria FOR EACH ROW EXECUTE FUNCTION fn_auditoria_inmutable();

CREATE FUNCTION fn_presupuesto_categoria_gasto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.categoria_id IS NOT NULL AND (SELECT tipo FROM categoria WHERE id = NEW.categoria_id) <> 'GASTO' THEN
    RAISE EXCEPTION 'Un presupuesto solo puede asociarse a una categoría de GASTO';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_presupuesto_categoria BEFORE INSERT OR UPDATE ON presupuesto FOR EACH ROW EXECUTE FUNCTION fn_presupuesto_categoria_gasto();

CREATE FUNCTION fn_garantizar_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.rol_codigo = 'ADMIN' AND OLD.estado = 'ACTIVO'
     AND (TG_OP = 'DELETE' OR NEW.rol_codigo <> 'ADMIN' OR NEW.estado <> 'ACTIVO')
     AND NOT EXISTS (SELECT 1 FROM miembro_familia WHERE familia_id = OLD.familia_id AND id <> OLD.id AND rol_codigo = 'ADMIN' AND estado = 'ACTIVO')
     AND EXISTS (SELECT 1 FROM familia WHERE id = OLD.familia_id AND eliminada_en IS NULL) THEN
    RAISE EXCEPTION 'La familia debe conservar al menos un administrador activo';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER tg_garantizar_admin AFTER UPDATE OR DELETE ON miembro_familia FOR EACH ROW EXECUTE FUNCTION fn_garantizar_admin();

CREATE FUNCTION fn_categorias_predeterminadas() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO categoria (espacio_id, nombre, tipo, es_predeterminada)
  SELECT NEW.id, n, 'GASTO', true FROM unnest(ARRAY['Alimentación','Transporte','Vivienda','Servicios','Salud','Educación','Entretenimiento','Ropa','Otros gastos']) n;
  INSERT INTO categoria (espacio_id, nombre, tipo, es_predeterminada)
  SELECT NEW.id, n, 'INGRESO', true FROM unnest(ARRAY['Salario','Trabajo independiente','Inversiones','Regalos','Otros ingresos']) n;
  RETURN NULL;
END $$;
CREATE TRIGGER tg_espacio_categorias AFTER INSERT ON espacio_financiero FOR EACH ROW EXECUTE FUNCTION fn_categorias_predeterminadas();

-- =====================================================================
-- Vistas (los datos derivados NO se almacenan: se calculan)
-- =====================================================================
CREATE VIEW v_saldo_cuenta AS
SELECT c.id AS cuenta_id, c.espacio_id, c.nombre, c.moneda_codigo,
       c.saldo_inicial + COALESCE(SUM(CASE WHEN m.cuenta_destino_id = c.id THEN m.monto ELSE -m.monto END), 0) AS saldo_actual
FROM cuenta_financiera c
LEFT JOIN movimiento m ON m.eliminado_en IS NULL AND (m.cuenta_destino_id = c.id OR m.cuenta_origen_id = c.id)
GROUP BY c.id;

CREATE VIEW v_consumo_presupuesto AS
SELECT p.id AS presupuesto_id, p.espacio_id, p.categoria_id, p.periodo_inicio, p.limite, p.umbral_alerta_pct,
       COALESCE(SUM(m.monto), 0) AS gastado,
       ROUND(COALESCE(SUM(m.monto), 0) * 100 / p.limite, 2) AS porcentaje_consumo
FROM presupuesto p
LEFT JOIN movimiento m ON m.espacio_id = p.espacio_id AND m.tipo = 'GASTO' AND m.eliminado_en IS NULL
  AND m.fecha_operacion >= p.periodo_inicio AND m.fecha_operacion < (p.periodo_inicio + INTERVAL '1 month')
  AND (p.categoria_id IS NULL OR m.categoria_id = p.categoria_id
       OR m.categoria_id IN (SELECT h.id FROM categoria h WHERE h.categoria_padre_id = p.categoria_id))
WHERE p.activo
GROUP BY p.id;

CREATE VIEW v_progreso_meta AS
SELECT g.id AS meta_id, g.espacio_id, g.nombre, g.monto_objetivo, a.aportado,
       LEAST(100, ROUND(a.aportado * 100 / g.monto_objetivo, 2)) AS porcentaje,
       GREATEST(g.monto_objetivo - a.aportado, 0) AS restante
FROM meta_ahorro g
CROSS JOIN LATERAL (SELECT COALESCE(SUM(x.monto), 0) AS aportado FROM aporte_meta x WHERE x.meta_id = g.id AND x.anulado_en IS NULL) a
WHERE g.eliminada_en IS NULL;

CREATE MATERIALIZED VIEW mv_resumen_mensual AS
SELECT espacio_id, date_trunc('month', fecha_operacion)::date AS mes, tipo, categoria_id,
       SUM(monto) AS total, COUNT(*) AS num_movimientos
FROM movimiento
WHERE eliminado_en IS NULL AND tipo IN ('INGRESO','GASTO')
GROUP BY 1,2,3,4;
CREATE UNIQUE INDEX ux_mv_resumen ON mv_resumen_mensual (espacio_id, mes, tipo, categoria_id);

-- =====================================================================
-- Datos semilla de catálogos
-- =====================================================================
INSERT INTO moneda (codigo, nombre, simbolo) VALUES ('MXN','Peso mexicano','$'),('USD','Dólar estadounidense','US$'),('EUR','Euro','€');
INSERT INTO rol (codigo, nombre, descripcion) VALUES
 ('ADMIN','Administrador','Gestiona la familia, los roles, las invitaciones y todos los datos'),
 ('EDITOR','Integrante','Registra y edita sus movimientos y consulta el resumen'),
 ('LECTOR','Solo lectura','Consulta información sin modificarla');
INSERT INTO permiso (codigo, descripcion) VALUES
 ('MOVIMIENTO_CREAR','Registrar ingresos, gastos y transferencias'),
 ('MOVIMIENTO_EDITAR_PROPIO','Editar o eliminar movimientos propios'),
 ('MOVIMIENTO_EDITAR_TODOS','Editar o eliminar movimientos de otros integrantes'),
 ('MOVIMIENTO_VER_TODOS','Ver los movimientos de todos los integrantes'),
 ('PRESUPUESTO_GESTIONAR','Crear y modificar presupuestos'),
 ('META_GESTIONAR','Crear metas y registrar aportes'),
 ('CATEGORIA_GESTIONAR','Crear y modificar categorías'),
 ('REPORTE_VER','Generar y consultar reportes'),
 ('FAMILIA_INVITAR','Invitar y remover integrantes'),
 ('FAMILIA_GESTIONAR_ROLES','Cambiar el rol de los integrantes');
INSERT INTO rol_permiso SELECT 'ADMIN', codigo FROM permiso;
INSERT INTO rol_permiso VALUES ('EDITOR','MOVIMIENTO_CREAR'),('EDITOR','MOVIMIENTO_EDITAR_PROPIO'),('EDITOR','META_GESTIONAR'),('EDITOR','REPORTE_VER');
INSERT INTO rol_permiso VALUES ('LECTOR','MOVIMIENTO_VER_TODOS'),('LECTOR','REPORTE_VER');
