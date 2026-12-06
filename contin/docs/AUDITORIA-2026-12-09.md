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

> Nota de alcance: la lista oficial de los 10 puntos del cliente fue incorporada en la Sección 1 a partir de la información proporcionada por el cliente.

---

## Sección 1 — Los 10 puntos del cliente

Lista oficial proporcionada por el cliente. Estado al 2026-12-09:

| # | Punto | Estado | Evidencia (commit) | Deuda/Nota |
|---|---|---|---|---|
| 1 | Validación de campos (bien escritos + datos necesarios) | **PARCIAL** | H3, 7.1-bis, 1.1, validaciones DTE + Login (ver historial git) | Terceros ✅ (nombre, NIT, email, teléfono, razón social), DTE ✅ (receptor, fecha, monto), Login ✅ (email, password). **Pendiente:** NRC (formato `######-#`), esperando confirmación de Ariel. |
| 2 | Quitar botón arriba-derecha + notificaciones | **✅ CERRADO** | H1 (ver historial git) | No existía markup; solo se eliminó CSS huérfano. |
| 3 | Configuración + cambio de contraseña (+ correo) | **✅ CERRADO** | `cf546fa`, `697cd03`, `64cf731` | `PATCH /api/auth/password` y `PATCH /api/auth/email`, `SettingsModule` con 2 secciones, JWT se mantiene activo y el correo persiste tras F5. "Ajuste" pendiente de definición funcional (documentado como deuda). |
| 4 | Hamburguesa mobile | **✅ CERRADO** | ver historial git | Ya funcionaba; la auditoría confirmó que el toggle es correcto. |
| 5 | Formato de fecha en Libro Mayor | **✅ CERRADO** | H2-bis, 5.1 (ver historial git) | `formatShortDate` unificado a `dd/MM/yyyy` en Mayor, Cierre, Journal y Periods. |
| 6 | Partidas de cierre | **✅ CERRADO** | 6.1 (ver historial git) | Bug del rango de fechas corregido: el POST envía `fechaInicio`/`fechaFin` y el backend filtra con `BETWEEN`. |
| 7 | Terceros único (nombre+NIT) | **✅ CERRADO** | 7.1-bis, 7.2-ter, 8.1 (ver historial git) | Backend valida y la DB tiene unique constraints (columna computada + índice filtrado). Duplicados id 1/2 fusionados con backup. |
| 8 | DTE validación de campos | **✅ CERRADO (ya funcionaba, alcance parcial)** | ver historial git | Valida número de control, código de generación, sello, fecha, monto y receptor. |
| 9 | Catálogo de cuentas (no deja agregar) | **✅ CERRADO** | 9.2 (ver historial git) | No era RBAC, era UX confusa. Se agregó helper text, mensajes claros y el selector solo muestra agrupadoras activas. |
| 10 | Razón social sin números | **✅ CERRADO** | H3 (ver historial git) | Regex aplicada en frontend y backend; NIT/email no afectados. |

**Resultado:** 9 de 10 puntos cerrados; 1 parcial (punto 1, NRC pendiente de confirmación de Ariel).

> Nota: las referencias `H1`, `H2-bis`, `H3`, `1.1`, `5.1`, `6.1`, `7.1-bis`, `7.2-ter`, `8.1` y `9.2` son etiquetas internas de los commits del cliente; los hashes exactos están en el historial de git.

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
