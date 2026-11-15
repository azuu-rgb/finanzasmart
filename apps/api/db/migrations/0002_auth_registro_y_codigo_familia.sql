-- P1-01 · Registro con código por correo y código de unión a familia.
-- Cambios solo aditivos (expand), compatibles con la versión anterior.

-- Intentos del código y datos del registro (plan elegido, familia a la que se une).
ALTER TABLE token_seguridad ADD COLUMN intentos smallint NOT NULL DEFAULT 0 CHECK (intentos >= 0);
ALTER TABLE token_seguridad ADD COLUMN datos jsonb;

-- Código compartible de la familia (un administrador lo comparte con los demás integrantes).
ALTER TABLE familia ADD COLUMN codigo_union varchar(16) UNIQUE;
ALTER TABLE familia ADD COLUMN codigo_union_expira_en timestamptz;
ALTER TABLE familia ADD COLUMN codigo_union_usos smallint NOT NULL DEFAULT 0 CHECK (codigo_union_usos >= 0);
ALTER TABLE familia ADD COLUMN codigo_union_max_usos smallint NOT NULL DEFAULT 10 CHECK (codigo_union_max_usos > 0);
ALTER TABLE familia ADD CONSTRAINT ck_familia_codigo CHECK (codigo_union IS NULL OR codigo_union ~ '^FAM-[A-Z0-9]{4}-[A-Z0-9]{4}$');

-- Teléfono en formato internacional (E.164) cuando se captura.
ALTER TABLE perfil_usuario ADD CONSTRAINT ck_perfil_telefono CHECK (telefono IS NULL OR telefono ~ '^\+[1-9][0-9]{7,14}$');

-- Un solo código de verificación vigente por usuario y propósito.
CREATE UNIQUE INDEX ux_token_vigente ON token_seguridad (usuario_id, proposito) WHERE usado_en IS NULL;
