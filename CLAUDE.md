# Plata — notas para Claude Code

App de finanzas personales (un solo usuario: Santiago, veterinario independiente en Mendoza). PWA offline-first, uso desde el celular. **Prioridad #1: cargar un gasto en < 5 segundos.**

Plan completo aprobado: ver fases abajo. Trabajar fase por fase; al cerrar cada una: tests verdes → commit → decirle qué probar en el celu.

## Stack (no cambiar sin consultar)
Vite + React + TS estricto · Tailwind v4 (`@tailwindcss/vite`, tema en `src/index.css`) · vite-plugin-pwa · Dexie (IndexedDB) · Supabase (Postgres + Auth + RLS) · Recharts · date-fns (`es`) · Vitest · Vercel.

## Arquitectura
- `src/domain/` — lógica PURA (sin React, sin Dexie). Todo cálculo de dinero vive acá y tiene tests (`*.test.ts`).
- `src/data/` — Dexie (`db.ts`), escritura (`write.ts`), seeds (`seed.ts`), hooks de lectura (`hooks.ts`, `useLiveQuery`).
- `src/sync/` — Supabase: outbox push + pull (fase 7).
- `src/fx/` — dolarapi + caché (fase 3).
- `src/ui/` — componentes base. `src/features/<pantalla>/` — pantallas. `src/app/` — router, layout, estado global.
- **Offline-first**: la UI lee y escribe SIEMPRE en Dexie. Nunca esperar a la red para mostrar algo. Sin spinners al navegar.
- **Toda escritura a tablas sincronizadas pasa por `putRows`/`putRow`/`softDelete`** (`src/data/write.ts`): setea `updated_at` y encola en `outbox` en la misma transacción.
- Borrado lógico (`deleted_at`) siempre. Filtrar `deleted_at` en las lecturas.
- IDs: UUID v4 en cliente; UUID v5 (`seedId`) para seeds y ocurrencias de recurrentes → dos dispositivos generan el mismo id y no se duplican.
- PIN: solo local (no se sincroniza). Settings: fila única con id `SETTINGS_ID`.

## Reglas de dinero (críticas)
1. Montos = enteros en **centavos** (`Cents`). Postgres `bigint`. Nunca float. Usar helpers de `src/domain/money.ts` (`add`, `sum`, `mulDiv`, `splitEven`, `parseAmount`, `formatMoney`).
2. `fx_rate` = entero en **centavos de ARS por 1 USD** (1.234,50 → `123450`). Conversiones con BigInt y redondeo half-away-from-zero.
3. Cada movimiento guarda `currency`, `fx_rate`, `fx_type` (valor **venta** de dolarapi; `manual` si se cargó a mano). Cotización por defecto: MEP.
4. **Flujos** (ingresos/gastos/reportes en USD) se convierten con el `fx_rate` histórico de cada movimiento. **Stocks** (saldo total en USD, fondo de emergencia) con la cotización actual.
5. `transfer` (incluye pago de tarjeta y compra/venta USD) y `adjustment` **nunca** cuentan en resultados ni presupuestos.
6. Transferencias: `amount/currency` origen + `dest_amount/dest_currency` destino (permite ARS↔USD).
7. `adjustment`: `amount` con signo. Los demás tipos: `amount` positivo.
8. Tarjeta de crédito = **una cuenta con saldo dual** ARS + USD (`initial_balance_usd`). Resúmenes en `card_statements` (el cierre se puede sobreescribir por mes). Un consumo cae en el primer resumen con `close_date >= fecha`; la cuota k, k−1 resúmenes después. `statement_id` se persiste.
9. Cuotas: `splitEven` → el resto de centavos va a la **cuota 1**. Se generan N movimientos con la fecha de compra.
10. Balance "por fecha de compra" = por `date`. "Por mes de pago" = **todo** consumo con tarjeta cuenta en el mes de `due_date` de su resumen.
11. Presupuestos en ARS; gastos USD convertidos con su `fx_rate`.
12. Cuentas: moneda fija, salvo tarjetas y cuentas con `dual_currency` (ej. "Efectivo" con pesos y dólares). Usar `isDual`/`currenciesOf`/`accepts` de `src/domain/accounts.ts`, nunca `type === "credit_card"` para decidir monedas. Una cuenta dual puede transferirse a sí misma entre monedas (compra/venta de dólares).
13. Recurrente mensual día 31 en mes corto → último día del mes. Semana empieza lunes.
14. Formato: `$ 1.234.567,89` / `US$ 1.234,56` (`formatMoney`).

## Fases
1. ✅ Base: scaffold, Tailwind, PWA, Dexie con modelo completo, layout + tab bar, seeds.
2. ✅ Núcleo: carga rápida, movimientos, cuentas/saldos/transferencias, ajuste, ámbitos. (Cotización dolarapi ya se guarda en cada movimiento; fx_rate=0 = desconocida.)
3. ✅ Moneda: dolarapi + caché + manual (Configuración y por movimiento), USD, toggle ARS/USD. Movimientos con fx_rate=0 se completan con la primera cotización disponible (`backfillMissingRates`).
4. ✅ Plantillas y recurrentes (`src/domain/recurring.ts`, motor en `src/data/templates.ts`: ids v5 por regla+fecha, `runRecurring` al abrir y al volver a primer plano; modo confirmar pide monto si la plantilla no tiene). Shortcuts del manifest.
5. ✅ Tarjeta y cuotas (`src/domain/statements.ts`, `src/data/cards.ts`): filas de `card_statements` con id v5 (tarjeta+período) = fechas reales editables; consumos en 1 pago reciben `statement_id` en forma diferida (`assignPendingCharges`); editar fecha/cuenta lo resetea. Pagar resumen = transferencias + `paid_at`.
6. ✅ Reportes y presupuestos (`src/domain/reports.ts`, `src/domain/budgets.ts`, `src/data/reports.ts` con `buildPayDate` para "mes de pago"). Reportes se cargan aparte (lazy) por Recharts. Colores de gráficos en `--chart-*` (index.css), validados para daltonismo en ambos modos. ABM de categorías (`src/data/categories.ts`: fusionar mueve movimientos, plantillas, cuotas y presupuestos; cambiar de ámbito mueve sus movimientos).
7. ⏸️ Sync Supabase (migraciones + RLS + LWW + outbox/pull): **pospuesto por decisión de Santiago (2026-12-02)**, usa la app solo en el celular. El outbox se sigue llenando para poder agregarla después sin migrar nada.
8. ✅ Objetivos (`src/domain/goals.ts`; fondo de emergencia = 6 × gasto promedio Personal de 6 meses, saldos de cuentas vinculadas a cotización actual), backup JSON/restaurar con deshacer/CSV (`src/domain/backup.ts`), importar CSV con mapeo (`src/domain/csvImport.ts`; cotización histórica por fecha de argentinadatos.com vía `src/fx/historical.ts`; detecta duplicados), PIN local hasheado (`src/data/pin.ts`, `src/app/PinLock.tsx`, se vuelve a pedir tras 60 s en segundo plano), animaciones con `prefers-reduced-motion`, foco visible, Escape cierra la carga.

## Comandos
- `npm run dev` — desarrollo (`--host` para probar desde el celu en la misma red; la PWA/SW solo se activa en build).
- `npm run build && npm run preview` — probar PWA/offline.
- `npm test` — Vitest.
- `npx pwa-assets-generator` — regenerar íconos desde `public/logo.svg`.

## Notas de entorno
- Windows; no hay Python. Node 24, TypeScript 7.
- `npm audit` reporta vulnerabilidades moderadas en `glob/minimatch` vía `workbox-build` (solo build-time). No usar `audit fix --force` (baja vite-plugin-pwa de versión).

## Íconos
- Íconos de línea con color (lucide) — **nada de emojis en la UI**. Registro en `src/ui/glyphs.tsx` (`GLYPHS`): en la base se guarda la clave (`'shopping-cart'`), con color sugerido. Componentes: `Glyph` (cuadrado con fondo tenue), `GlyphInline`, `GlyphField` (selector ícono + color).
- Emojis viejos se traducen con `glyphKey()` y se migraron una vez (`migrateEmojisToGlyphs` en `seed.ts`).
