INSERT INTO categoria (espacio_id, nombre, tipo, es_predeterminada)
SELECT e.id, c.nombre, c.tipo, true
  FROM espacio_financiero e
 CROSS JOIN (VALUES
   ('GASTO', 'Alimentación'),
   ('GASTO', 'Transporte'),
   ('GASTO', 'Vivienda'),
   ('GASTO', 'Servicios'),
   ('GASTO', 'Salud'),
   ('GASTO', 'Educación'),
   ('GASTO', 'Entretenimiento'),
   ('GASTO', 'Ropa'),
   ('GASTO', 'Otros gastos'),
   ('INGRESO', 'Salario'),
   ('INGRESO', 'Otros ingresos')
 ) AS c(tipo, nombre)
ON CONFLICT DO NOTHING;
