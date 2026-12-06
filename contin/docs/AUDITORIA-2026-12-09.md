# Auditoría técnica — Contin

- **Proyecto:** Contin — aplicación contable (Vite + React + TypeScript + Express + SQL Server/mssql).
- **Fecha del informe:** 2026-12-09.
- **Autor:** Equipo de desarrollo Contin.
- **Preparado para:** revisión de seguridad y calidad (Dinora).

## Resumen ejecutivo

El proyecto se encuentra en estado estable para la revisión:

- TypeScript compila sin errores en app y servidor (`tsc --noEmit`).
- ESLint termina sin errores ni advertencias.
- Se eliminó código muerto confirmado (`getPartidasCierre`, `formatIsoDate`, `ApiError`).
- Controles de seguridad implementados: JWT de 1 hora, bcrypt (costo 10), rate limiting, CORS restrictivo, Helmet y secretos fuera del control de versiones.
- Se añadieron 5 pruebas automatizadas mínimas con Vitest.
- Se corrigió la persistencia del correo actualizado tras recargar la página (F5).

> Nota de alcance: el repositorio no contiene el documento con la lista oficial de los 10 puntos del cliente, por lo que la Sección 1 se deja preparada para completar, sin inventar estados.

---

## Sección 1 — Los 10 puntos del cliente

**Estado:** pendiente de completar con la lista oficial de los 10 puntos acordados con el cliente. Dicha lista no está versionada en este repositorio (se buscó en `README.md`, `docs/`, `.sql`, `.json`, `.txt` y no se encontró).

Para no inventar estados, abajo se listan las **funcionalidades evidenciadas en el código** que probablemente cubren dichos puntos. El responsable debe mapearlas a los 10 puntos oficiales y confirmar el estado.

| # | Funcionalidad evidenciada | Evidencia (archivo) | Estado según código | Commit de referencia |
|---|---|---|---|---|
| 1 | Autenticación con correo/contraseña (JWT + bcrypt) | `server/index.ts`, `src/components/Login.tsx` | Implementado | `e15f648` |
| 2 | Gestión y selección de empresas | `server/index.ts` (`/api/companies`), `AccountingApp.tsx` | Implementado | `e15f648` |
| 3 | Dashboard con indicadores y actividad reciente | `AccountingApp.tsx`, `server/index.ts` (dashboard) | Implementado | `e4fd69c` |
| 4 | Libro diario (registro/edición/anulación y contabilización) | `src/components/JournalModule.tsx`, `sp_ContabilizarPartida` | Implementado | `e15f648` |
| 5 | Libro mayor | `src/components/MayorModule.tsx` | Implementado | `e15f648` |
| 6 | Balance de comprobación | `src/components/BalanceModule.tsx` | Implementado | `e15f648` |
| 7 | Partidas de cierre | `src/components/CierreModule.tsx` | Implementado | `e15f648` |
| 8 | Libros de IVA y declaración de IVA | `LibroIvaModule.tsx`, `DeclaracionIvaModule.tsx`, `IvaModule.tsx` | Implementado | `e15f648` |
| 9 | Terceros (clientes/proveedores) | `src/components/TercerosModule.tsx` | Implementado | `ed69042` |
| 10 | DTE (validaciones y registro) | `src/components/DteModule.tsx` | Implementado | `e15f648` |
| 11 | Catálogo de cuentas (predeterminado y personalizado) | `AccountCatalogModule.tsx` | Implementado | `206ad29` |
| 12 | Períodos contables | `PeriodsModule.tsx` | Implementado | `ed69042` |
| 13 | Configuración (cambio de contraseña y correo) | `SettingsModule.tsx`, endpoints `/api/auth/password` y `/api/auth/email` | Implementado | `ffdba3e`, `cf546fa` |

**Acción requerida:** completar esta sección con los 10 puntos oficiales del cliente y su estado de aceptación.

---

## Sección 2 — Seguridad implementada

| Control | Implementación | Ubicación |
|---|---|---|
| Autenticación | JWT con expiración de **1 hora** | `server/index.ts` (firma y verificación JWT) |
| Almacenamiento de contraseñas | **bcrypt, costo 10**; migración automática de hashes heredados | `server/index.ts` (`bcrypt.hash` / `verifyPassword`) |
| Rate limiting — login | **10 intentos / 15 min por IP** | `server/index.ts` (`loginRateLimit`) |
| Rate limiting — endpoints sensibles | **5 intentos / 15 min por IP** en `PATCH /api/auth/password` y `PATCH /api/auth/email`, respuesta 429 con mensaje | `server/index.ts` (`sensitiveRateLimit`) |
| CORS | Restrictivo: desarrollo `http://localhost:5173` y `http://localhost:3000`; producción desde `CORS_ORIGIN` (lista separada por coma) | `server/index.ts` |
| Secretos | Solo en `.env` (ignorado por git); `.env.example` con placeholders | `.env.example`, `.gitignore` |
| Cabeceras HTTP | Helmet | `server/index.ts` |
| Validación de entrada | Validación de tipos, longitudes, formato de correo y reglas de contraseña en servidor | `server/index.ts` |
| Persistencia de sesión | Token en `sessionStorage` (pestaña actual); el correo actualizado se persiste y sobrevive F5 | `src/App.tsx` |

Commits de seguridad:

- `f17b00b` — reemplazo de `JWT_SECRET` real por placeholder en `.env.example`.
- `64cf731` — CORS restrictivo configurable por `CORS_ORIGIN`.
- `697cd03` — rate limiting 5/15 min en cambio de contraseña y correo.

**Pendiente de seguridad:** rotar `JWT_SECRET` en los entornos desplegados. El historial de git contiene un valor de ejemplo previo que debe considerarse comprometido; la rotación invalida sesiones activas (comportamiento esperado).

---

## Sección 3 — Calidad de código

- **TypeScript:** `tsc --noEmit -p tsconfig.app.json` y `tsc --noEmit -p tsconfig.server.json` sin errores.
- **ESLint:** `npx eslint . --ext .ts,.tsx` sin errores ni advertencias.
  - Se corrigieron 4 errores y 1 advertencia previos en `CierreModule.tsx` y `JournalModule.tsx` (commit `23df557`), sin cambiar lógica de negocio.
- **Código muerto eliminado** (commit `8e1f11d`), verificado con grep (sin referencias restantes):
  - `getPartidasCierre()` y sus tipos en cascada `CierreParams`, `CierrePartida`, `CierreData` (`src/services/accountingApi.ts`).
  - `formatIsoDate()` (`src/utils/format.ts`).
  - `type ApiError` (`src/types/accounting.ts`).
- **Pruebas automatizadas:** Vitest configurado con 5 pruebas (commit `6e8a606`):
  - `src/utils/format.test.ts` (3): `formatShortDate` para vacío e ISO, `formatMoney` en USD.
  - `src/services/accountingApi.test.ts` (2): header `Authorization` y parseo JSON; `HttpError` con status/mensaje en respuestas no exitosas.
  - Comandos: `npm test` (una vez) y `npm run test:watch`.

Reproducción de verificaciones:

```bash
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.server.json
npx eslint . --ext .ts,.tsx
npm test
```

---

## Sección 4 — Deuda técnica conocida

| Tema | Estado | Detalle |
|---|---|---|
| Cobertura de pruebas | Parcial | Existen 5 pruebas mínimas; falta cobertura de endpoints, componentes y flujos completos. |
| Correo tras F5 | **Resuelto** | El correo actualizado se guarda en la sesión y `sessionStorage` (commit `cf546fa`). |
| "Ajuste" | Pendiente | Requiere definición funcional del cliente. |
| Rotación de `JWT_SECRET` | Pendiente | Rotar en entornos desplegados; el valor de ejemplo previo debe considerarse comprometido. |
| Dependencias (dev) | Pendiente | `npm audit` reporta 10 vulnerabilidades (9 moderadas, 1 crítica) **solo en dev-tooling** (eslint/typescript-eslint). Producción limpia. Candidato a `npm audit fix` con re-verificación. |
| Historial de git | Conocido | No se reescribe el historial antes de la auditoría; mitigación recomendada: rotar el secreto. |

---

## Sección 5 — Próximos pasos (roadmap)

1. **Seguridad:** rotar `JWT_SECRET` en todos los entornos y configurar `CORS_ORIGIN` reales en producción.
2. **Dependencias:** ejecutar `npm audit fix` (sin `--force`) y re-verificar `tsc`, `eslint` y `npm test`.
3. **Pruebas:** ampliar cobertura a endpoints críticos (auth, empresas, partidas), componentes clave y flujos de error.
4. **CI:** pipeline que ejecute `tsc` (app + server), `eslint` y `npm test` en cada push.
5. **Observabilidad:** logging estructurado (reemplazar `console.*`) y manejo centralizado de errores.
6. **Sesión:** evaluar refresh tokens o revalidación del correo con el servidor.
7. **Funcional:** completar la definición del punto "Ajuste" y cerrar los 2 puntos restantes del cliente.
