-- P1-02 · Por qué se revocó una sesión.
-- Solo reutilizar un token ya ROTADO indica posible robo (se cierran todas las sesiones).
-- Una sesión cerrada por logout o por cambio de contraseña, al reintentar, solo se rechaza.
-- Cambio aditivo (expand): las filas existentes quedan en NULL y se tratan como ROTADA (comportamiento anterior).
ALTER TABLE sesion ADD COLUMN motivo_revocacion varchar(20)
  CHECK (motivo_revocacion IS NULL OR motivo_revocacion IN ('ROTADA','LOGOUT','CAMBIO_PASSWORD'));
