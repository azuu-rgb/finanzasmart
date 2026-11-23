-- Consejos de ahorro generados con IA (Gemini): se guarda una respuesta por espacio y por día
-- para no llamar al modelo en cada visita. usuario_id solo se llena cuando la persona ve únicamente
-- sus propios movimientos (EDITOR en un espacio familiar); NULL significa "todo el espacio".
CREATE TABLE consejo_ia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id uuid NOT NULL REFERENCES espacio_financiero(id) ON DELETE CASCADE,
  usuario_id uuid REFERENCES usuario(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  modelo varchar(60) NOT NULL,
  consejos jsonb NOT NULL,
  generado_en timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX ux_consejo_ia_dia
  ON consejo_ia (espacio_id, COALESCE(usuario_id, '00000000-0000-0000-0000-000000000000'::uuid), fecha);
