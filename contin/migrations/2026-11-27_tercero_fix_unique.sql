/*
  Migración: fusión duplicado TERCERO (id 2 -> id 1) + constraints únicos
  Fecha: 2026-11-27
  DB: SQL Server (SistemaContableDB)
  Contexto forense (solo lectura, verificado antes de crear script):
    - TERCERO id_tercero IN (1,2), id_empresa=1, mismo nombre/NIT, ambos ACTIVO.
    - id_tercero=1: 1 DTE; id_tercero=2: 0 refs (DTE/MOVIMIENTO/RETENCION_IVA).
    - FKs a TERCERO: FK_DTE_TERCERO, FK_MOVIMIENTO_TERCERO, FK_RETENCION_TERCERO (NO_ACTION).
    - No hay triggers en TERCERO. id_tercero es IDENTITY.
  NO EJECUTAR sin revisión. Ejecutar en ventana controlada con backup de DB.
*/

USE [SistemaContableDB];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRANSACTION;

  -- 1) Backup lógico (temp table, visible en la sesión; para rollback post-COMMIT usar backup DB)
  SELECT *
  INTO #backup_terceros_1_2
  FROM TERCERO
  WHERE id_tercero IN (1, 2);

  IF (SELECT COUNT(*) FROM #backup_terceros_1_2) <> 2
  BEGIN
    THROW 51001, 'Backup esperado de 2 filas (id_tercero 1 y 2) no coincide. Abortando.', 1;
  END;

  -- 2) Rescatar teléfono bueno (id=2) en registro canónico (id=1)
  UPDATE TERCERO
  SET telefono = '66666666'
  WHERE id_tercero = 1;

  IF @@ROWCOUNT <> 1
  BEGIN
    THROW 51002, 'No se actualizó id_tercero=1. Abortando.', 1;
  END;

  -- 3) Eliminar duplicado sin dependencias (forense: 0 refs en DTE/MOVIMIENTO/RETENCION_IVA)
  IF EXISTS (SELECT 1 FROM DTE WHERE id_tercero = 2)
     OR EXISTS (SELECT 1 FROM MOVIMIENTO WHERE id_tercero = 2)
     OR EXISTS (SELECT 1 FROM RETENCION_IVA WHERE id_tercero = 2)
  BEGIN
    THROW 51003, 'id_tercero=2 tiene referencias FK. No se puede eliminar. Abortando.', 1;
  END;

  DELETE FROM TERCERO
  WHERE id_tercero = 2;

  IF @@ROWCOUNT <> 1
  BEGIN
    THROW 51004, 'No se eliminó id_tercero=2. Abortando.', 1;
  END;

  -- 4) Computed column persistida para unicidad por nombre normalizado
  ALTER TABLE TERCERO
  ADD nombre_normalizado AS LOWER(LTRIM(RTRIM(nombre))) PERSISTED;

  -- 5) Índice único: nombre normalizado por empresa (dinámico: columna agregada en mismo batch)
  DECLARE @sql nvarchar(max);
  SET @sql = N'CREATE UNIQUE INDEX UQ_TERCERO_EMPRESA_NOMBRE
    ON TERCERO (id_empresa, nombre_normalizado)
    WHERE nombre_normalizado IS NOT NULL;';
  EXEC sp_executesql @sql;

  -- 6) Índice único: NIT no nulo por empresa
  SET @sql = N'CREATE UNIQUE INDEX UQ_TERCERO_EMPRESA_NIT
    ON TERCERO (id_empresa, nit)
    WHERE nit IS NOT NULL;';
  EXEC sp_executesql @sql;

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
GO

/*
ROLLBACK MANUAL (si algo falla después del COMMIT o se requiere revertir):
-- Ejecutar con cuidado; requiere restaurar datos/estructura consistente.

-- 1) Quitar constraints nuevos
DROP INDEX IF EXISTS UQ_TERCERO_EMPRESA_NIT ON TERCERO;
DROP INDEX IF EXISTS UQ_TERCERO_EMPRESA_NOMBRE ON TERCERO;
ALTER TABLE TERCERO DROP COLUMN IF EXISTS nombre_normalizado;

-- 2) Restaurar id_tercero=2 desde backup lógico (si #backup_terceros_1_2 ya no existe, usar backup de DB).
--    id_tercero es IDENTITY: se requiere IDENTITY_INSERT.
SET IDENTITY_INSERT TERCERO ON;
INSERT INTO TERCERO (
  id_tercero, id_empresa, tipo, nombre, nit, nrc, tipo_contribuyente,
  direccion, correo, telefono, estado, fecha_registro
)
SELECT
  id_tercero, id_empresa, tipo, nombre, nit, nrc, tipo_contribuyente,
  direccion, correo, telefono, estado, fecha_registro
FROM #backup_terceros_1_2
WHERE id_tercero = 2;
SET IDENTITY_INSERT TERCERO OFF;

-- 3) Restaurar teléfono original de id_tercero=1 si aplica (valor previo: 'hhhh' según forense)
-- UPDATE TERCERO SET telefono = 'hhhh' WHERE id_tercero = 1;

-- 4) Verificación
-- SELECT * FROM TERCERO WHERE id_tercero IN (1,2);
-- SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('TERCERO') AND name LIKE 'UQ_TERCERO_EMPRESA_%';
*/