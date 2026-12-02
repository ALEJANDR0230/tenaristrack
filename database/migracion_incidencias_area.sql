-- Migración: agrega el área responsable a las incidencias (regla «solo el área resuelve»).
-- Úsala si ya tienes una base creada con una versión anterior. Ejecutar con la base seleccionada:
--   mysql -u root -p tenaristrack < migracion_incidencias_area.sql
ALTER TABLE incidencias
  ADD COLUMN area ENUM('Demanda','Almacenes','Transporte','Comercio Exterior','Desarrollo')
      NOT NULL DEFAULT 'Desarrollo' AFTER estado,
  ADD INDEX idx_inc_area (area);

-- Asigna el área a las incidencias existentes (ajusta según tu caso):
UPDATE incidencias SET area = 'Transporte'        WHERE titulo LIKE 'Retraso%' OR titulo LIKE '%GPS%';
UPDATE incidencias SET area = 'Almacenes'         WHERE titulo LIKE '%inventario%' OR titulo LIKE 'Congestión%' OR titulo LIKE 'Lectura fuera de umbral%';
UPDATE incidencias SET area = 'Comercio Exterior' WHERE titulo LIKE '%aduana%';
