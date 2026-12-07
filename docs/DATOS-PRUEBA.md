# Datos de prueba — inventario para limpieza futura

> **Generado:** 2026-12-06 (barrido de solo lectura, `SELECT`)
> **Base de datos:** `SistemaContableDB` (SQL Server, instancia `localhost,55683`)
> **Propósito:** dejar constancia de los datos creados durante las pruebas para poder limpiarlos **cuando el responsable lo decida**.
>
> ⚠️ **NO se borró ningún dato.** Este documento es solo un inventario + receta de limpieza. El humano desea conservar estos datos para seguir probando.

---

## 1. Resumen de conteos (al momento del barrido)

| Tabla | Filas |
|---|---:|
| USUARIO | 1 |
| EMPRESA | 1 |
| LIBRO | 1 |
| CUENTA_PREDETERMINADA | 335 |
| CUENTA_PERSONALIZADA | 0 |
| TERCERO | 2 |
| DTE | 1 |
| CORRELATIVO_DTE | 0 |
| PARTIDA | 3 |
| MOVIMIENTO | 7 |
| RETENCION_IVA | 0 |
| DECLARACION_IVA | 1 |
| AUDITORIA | 0 |

---

## 2. Inventario detallado

### 2.1 Registros base / de operación (NO borrar salvo "reset" total)

Estos registros son la base para poder iniciar sesión y operar. **No forman parte de la limpieza de datos de prueba**; borrarlos rompe el login y/o la operación. El usuario (USUARIO) y la empresa (EMPRESA) fueron modificados durante pruebas (el correo del admin cambió de `admin@sistemacontable.com` a `123@gmail.com`).

| Tabla | id | Nombre / campo | Fecha creación | Nota |
|---|---|---|---|---|
| USUARIO | 1 | Administrador / `123@gmail.com` | 2026-11-27 09:25:00 | Cuenta admin base. **NO borrar** (login). Correo modificado en pruebas. |
| EMPRESA | 1 | `Abyss` (NIT/NRC NULL) | 2026-11-27 09:28:50 | Empresa base de pruebas. Requerida por LIBRO/TERCERO/etc. Conservar mientras se pruebe. |
| LIBRO | 1 | `2026` (DIARIO, 2026-01-01 → 2026-12-31, ABIERTO) | 2026-11-27 09:30:09 | Periodo contable base en uso. Conservar. |
| CUENTA_PREDETERMINADA | 1..335 | Catálogo contable (seed `squema.sql`) | — | Catálogo del sistema, **NO es dato de prueba**. Nunca borrar. |

### 2.2 Datos de prueba — transaccionales (candidatos a limpieza)

| Tabla | id | Nombre / campo | Fecha creación | Nota |
|---|---|---|---|---|
| TERCERO | 1 | `Estrella S.a de C.V` (PROVEEDOR, NIT `1234-123456-123-1`, NRC `123456-1`) | 2026-11-27 10:46:59 | Proveedor de prueba. Referenciado por DTE 1. |
| TERCERO | 5 | `Sol S.a de C.V` (CLIENTE, NIT `1234-123421-123-1`, NRC `123456-5`) | 2026-12-06 18:50:10 | Cliente de prueba creado en las últimas 48h. (id 2–4 no existen: hueco por inserts fallidos/borrados previos.) |
| DTE | 1 | FACTURA, control `ddddd77777777dddggggg`, gen `6666666668888jjjjj`, total `339.00`, TRANSMITIDO, tercero 1, `id_partida = NULL` | 2026-11-27 10:54:26 | DTE de prueba. Depende de TERCERO 1. Borrar antes que el tercero. |
| PARTIDA | 1 | Nº 1, 2026-04-21, concepto `saldo`, CONTABILIZADA | 2026-11-27 10:07:59 | Partida de prueba (2 movimientos). |
| PARTIDA | 2 | Nº 2, 2026-04-22, concepto `Saldo`, CONTABILIZADA | 2026-11-27 10:16:23 | Partida de prueba (2 movimientos). |
| PARTIDA | 3 | Nº 3, 2026-05-01, concepto `6666666666666666`, CONTABILIZADA, VENTA, `id_dte = NULL` | 2026-11-27 10:44:59 | Partida de prueba (3 movimientos). |
| MOVIMIENTO | 1,2 | (PARTIDA 1) cuentas 189 / 327, debe-haber 20.00 | — | Movimientos de PARTIDA 1. |
| MOVIMIENTO | 3,4 | (PARTIDA 2) cuentas 189 / 327, debe-haber 40.00 | — | Movimientos de PARTIDA 2. |
| MOVIMIENTO | 5,6,7 | (PARTIDA 3) cuentas 328 / 329 / 289 | — | Movimientos de PARTIDA 3 (venta con IVA). |
| DECLARACION_IVA | 1 | periodo `2026-01`, estado PRESENTADA | 2026-11-27 11:02:54 | Declaración de prueba. |

### 2.3 Tablas sin datos de prueba

`CUENTA_PERSONALIZADA` (0), `CORRELATIVO_DTE` (0), `RETENCION_IVA` (0), `AUDITORIA` (0): no contienen registros.

---

## 3. Cómo limpiar cuando se decida

> **Advertencias obligatorias**
> - **No ejecutar sin backup previo de la base de datos** (`BACKUP DATABASE SistemaContableDB TO DISK = ...`).
> - Ejecutar en una **ventana controlada** y revisar el resultado antes de hacer `COMMIT`.
> - Los `id` son **IDENTITY**: borrar filas **no reinicia el contador**. Tras la limpieza, el próximo `TERCERO` será `6`, la próxima `PARTIDA` será `4`, etc. Reiniciar con `DBCC CHECKIDENT` **no** se recomienda (puede chocar con FKs históricas).
> - **No borrar** `USUARIO 1`, `EMPRESA 1`, `LIBRO 1` ni el catálogo `CUENTA_PREDETERMINADA`, salvo que se haga un "reset" total deliberado de la aplicación.
> - Estas IDs corresponden al estado del **2026-12-06**. Si se siguen creando datos de prueba, **verificar primero** que los IDs sigan siendo los mismos con los `SELECT` de comprobación incluidos.

```sql
USE [SistemaContableDB];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    /* ------------------------------------------------------------------
       0) Comprobación previa: confirmar que los IDs a borrar son los
          esperados. Si algún conteo no coincide, ABORTAR (ver THROW).
       ------------------------------------------------------------------ */
    IF (SELECT COUNT(*) FROM TERCERO WHERE id_tercero IN (1,5)) <> 2
        THROW 52001, 'TERCERO esperado (1,5) no coincide. Abortando limpieza.', 1;

    IF (SELECT COUNT(*) FROM PARTIDA WHERE id_partida IN (1,2,3)) <> 3
        THROW 52002, 'PARTIDA esperada (1,2,3) no coincide. Abortando limpieza.', 1;

    IF (SELECT COUNT(*) FROM MOVIMIENTO WHERE id_partida IN (1,2,3)) <> 7
        THROW 52003, 'MOVIMIENTO esperado (7) no coincide. Abortando limpieza.', 1;

    /* ------------------------------------------------------------------
       1) Backup lógico (temp tables: visibles solo en esta sesión).
          Sirven para revertir manualmente dentro de la misma sesión.
          Para recuperación tras el COMMIT usar el backup de la DB.
       ------------------------------------------------------------------ */
    SELECT * INTO #backup_tercero   FROM TERCERO         WHERE id_tercero IN (1,5);
    SELECT * INTO #backup_dte        FROM DTE             WHERE id_dte = 1;
    SELECT * INTO #backup_partida    FROM PARTIDA         WHERE id_partida IN (1,2,3);
    SELECT * INTO #backup_movimiento FROM MOVIMIENTO      WHERE id_partida IN (1,2,3);
    SELECT * INTO #backup_declaracion FROM DECLARACION_IVA WHERE id_declaracion = 1;

    /* ------------------------------------------------------------------
       2) Borrado en orden seguro respecto a FKs.
          MOVIMIENTO -> PARTIDA -> DTE -> DECLARACION_IVA -> TERCERO
          (DTE se borra antes que TERCERO porque DTE.id_tercero referencia
           a TERCERO; PARTIDA.id_dte es NULL en este conjunto, sin bloqueo.)
       ------------------------------------------------------------------ */
    DELETE FROM MOVIMIENTO        WHERE id_partida IN (1,2,3);
    DELETE FROM PARTIDA           WHERE id_partida IN (1,2,3);
    DELETE FROM DTE               WHERE id_dte = 1;
    DELETE FROM DECLARACION_IVA   WHERE id_declaracion = 1;
    DELETE FROM TERCERO           WHERE id_tercero IN (1,5);

    /* ------------------------------------------------------------------
       3) Verificación posterior (debe devolver 0 filas en cada caso).
          Si algo no cuadra, ejecutar:  ROLLBACK TRANSACTION;
          y NO continuar.
       ------------------------------------------------------------------ */
    IF EXISTS (SELECT 1 FROM TERCERO WHERE id_tercero IN (1,5))
        OR EXISTS (SELECT 1 FROM DTE WHERE id_dte = 1)
        OR EXISTS (SELECT 1 FROM PARTIDA WHERE id_partida IN (1,2,3))
        OR EXISTS (SELECT 1 FROM MOVIMIENTO WHERE id_partida IN (1,2,3))
        OR EXISTS (SELECT 1 FROM DECLARACION_IVA WHERE id_declaracion = 1)
    BEGIN
        THROW 52099, 'Verificación posterior falló: quedan filas de prueba. ROLLBACK.', 1;
    END

    -- COMMIT TRANSACTION;   -- Descomentar solo tras revisar que todo cuadra.
    ROLLBACK TRANSACTION;     -- Por seguridad el script termina en ROLLBACK.
                              -- Cambiar a COMMIT para aplicar la limpieza.
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
```

### 3.1 Consultas de comprobación (solo lectura)

```sql
-- Debe devolver 2 terceros de prueba:
SELECT id_tercero, nombre, tipo, fecha_registro
FROM TERCERO ORDER BY id_tercero;

-- Debe devolver 3 partidas de prueba y sus movimientos:
SELECT p.id_partida, p.numero_partida, p.concepto, p.estado, COUNT(m.id_movimiento) AS movs
FROM PARTIDA p LEFT JOIN MOVIMIENTO m ON m.id_partida = p.id_partida
GROUP BY p.id_partida, p.numero_partida, p.concepto, p.estado
ORDER BY p.id_partida;

-- DTE y declaración de prueba:
SELECT id_dte, numero_control, estado_transmision, total FROM DTE;
SELECT id_declaracion, periodo, estado FROM DECLARACION_IVA;
```

---

## 4. Reversión manual (si se hizo COMMIT por error)

Con el backup de la base de datos a mano (recomendado), restaurar. Si se usó el script de arriba, las tablas `#backup_*` solo existen dentro de la sesión que ejecutó la limpieza; **tras cerrar la sesión ya no están disponibles**. Por eso, la única reversión fiable tras `COMMIT` es **restaurar el backup de la DB**.
