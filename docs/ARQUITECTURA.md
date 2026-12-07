# Arquitectura — Contin

## 1. Stack
- Frontend: React 19 + TypeScript + Vite
- Backend: Node.js + Express + TypeScript + mssql (SQL Server)
- Auth: JWT con expiración 1h, bcrypt coste 10
- Tests: Vitest (17 tests)
- Seguridad: Helmet, CORS restrictivo, express-rate-limit

## 2. Estructura de carpetas
- `src/components/` — componentes React
- `src/services/` — llamadas a API
- `src/utils/` — helpers puros (format, validators)
- `src/types/` — tipos TypeScript
- `server/` — backend Express
- `migrations/` — scripts SQL versionados
- `docs/` — documentación

## 3. Capas
```
React components (presentación)
  → services/accountingApi (fetch + JWT)
    → server/index.ts (Express handlers + validación)
      → mssql (queries parametrizadas @param)
        → SQL Server (constraints)
```
- Presentación (React components)
- Servicios (`accountingApi`; login con `fetch` en `Login`)
- Backend (Express handlers)
- Datos (mssql queries parametrizadas)
- DB (SQL Server con constraints)

## 4. Flujo de autenticación
- Login → JWT firmado (subject=id_usuario, expiresIn 1h)
- Middleware `authenticate` valida en cada ruta protegida
- Password: bcrypt hash (nunca plain)
- Cambio de password/email: `PATCH /api/auth/password` y `PATCH /api/auth/email`; el JWT se mantiene activo

## 5. Seguridad implementada
- SQL injection: queries con `@param`, nunca concatenación
- `JWT_SECRET` en `.env` (nunca hardcodeado)
- CORS restrictivo (`CORS_ORIGIN` en prod)
- Rate limiting: login 10/15min, password/email 5/15min
- Helmet para headers
- Validación doble capa (frontend + backend)

## 6. Convenciones
- Commits: `feat` / `fix` / `chore` / `docs` / `security` / `test`
- Nombres: camelCase (TS), PascalCase (componentes), snake_case (DB)
- Validación: funciones puras en `src/utils/validators.ts`, espejo en backend
- Tests: Vitest, `*.test.ts` junto al archivo fuente

## 7. Deuda técnica conocida
- Tests de integración E2E (Playwright) pendientes
- "Ajuste" pendiente de definición funcional
- Cobertura de tests: 17 tests, queremos más

## 8. Decisiones técnicas
- ¿Por qué mssql y no PostgreSQL? — Requisito del proyecto (SQL Server existente).
- ¿Por qué JWT y no sesiones? — Stateless, escalable, sin Redis.
- ¿Por qué Vitest y no Jest? — Integración nativa con Vite, más rápido.
