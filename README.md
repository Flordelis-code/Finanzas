# Plata 💸

Finanzas personales en ARS y USD para usar desde el celular. PWA instalable que funciona 100 % sin conexión: todos los datos viven en el dispositivo (IndexedDB) y se protegen con backups.

> Estado: **fases 1–6 y 8 completas.** La fase 7 (sincronización con Supabase) quedó **pospuesta**: la app se usa en un solo celular. Ver `CLAUDE.md` para arquitectura y reglas de dinero.

Producción: https://finanzasveterinarias.vercel.app

## Qué hace

- **Carga rápida** (< 5 s): teclado propio, categorías por frecuencia, cuenta recordada, cuotas con tarjeta, nota con sugerencia de categoría y #tags, deshacer.
- **Cuentas** en pesos y dólares, transferencias con conversión, ajuste de saldo, tarjeta de crédito con saldo dual, resúmenes, cuotas y "Pagar resumen".
- **Cotizaciones** de dolarapi.com (venta), con caché sin conexión y carga manual. Cada movimiento guarda su cotización.
- **Plantillas y recurrentes** (automáticas o a confirmar), chips en Inicio y accesos directos del ícono.
- **Reportes**: balance por fecha de compra o por mes de pago, categorías con drill-down, evolución de 12 meses en ARS o USD, flujo proyectado, promedios.
- **Presupuestos** con proyección y alertas; **objetivos** y fondo de emergencia (6 × gasto mensual personal).
- **Backup** JSON (compartir a Drive/WhatsApp), restaurar con deshacer, exportar CSV, **importar históricos** desde CSV con cotización histórica de cada fecha, **PIN** opcional.

## Cuidar los datos (importante)

Los datos están solo en el celular. Si se pierde el celu, se borra la app o se borran los datos del navegador, se pierden.
- Hacé un backup seguido: **Más → Backup, exportar e importar → Hacer backup y compartir**.
  - **iPhone:** elegí **"Guardar en Archivos" → iCloud Drive** (carpeta "Plata"). Queda en la nube solo.
  - **Android:** elegí **Drive**.
  - La app te recuerda en Inicio si pasó más de una semana sin backup.
- **iPhone:** si borrás el ícono de la pantalla de inicio, se borran también sus datos. Hacé backup antes.
- Para pasar a un celular nuevo: instalar la app y **Restaurar** el último backup (desde Archivos / Drive).
- El PIN no se puede recuperar: si lo olvidás, borrar la app (o los datos del sitio) y restaurar el backup.

## Desarrollo local

```bash
npm install
npm run dev        # http://localhost:5173 (y en la red local con --host)
npm test           # tests de la lógica de dinero (Vitest)
npm run build && npm run preview   # probar la PWA y el modo offline
```

## Deploy en Vercel

El repo está conectado a Vercel: **cada push a `main` se publica solo** (Framework Vite, build `npm run build`, salida `dist`, configurado en `vercel.json`).

Para un proyecto nuevo: subir el repo a GitHub → vercel.com → **Add New → Project** → importar el repo → Deploy. La PWA necesita HTTPS, por eso se instala desde la URL de Vercel.

## Instalar en iPhone

1. Abrí la URL de Vercel en **Safari** (en iPhone tiene que ser Safari).
2. Tocá el botón **Compartir** (el cuadrado con la flecha) → **Agregar a inicio** → **Agregar**.
3. Abrila desde el ícono una vez con conexión para que guarde todo. Después funciona en modo avión.
4. Las actualizaciones llegan solas al abrirla con señal; si no cambia, cerrala del todo (deslizar hacia arriba) y volvé a abrirla.

**Limitaciones de Apple para apps web** (no son errores de la app):
- No hay accesos directos al mantener apretado el ícono: usá los chips de plantillas en Inicio.
- No vibra al guardar (el aviso con "Deshacer" sí aparece).
- Las recurrentes se generan/avisan al abrir la app (no hay notificaciones push sin un servidor).
- Para exportar PDF/Excel: tocá **PDF** o **Excel** y después **Enviar / guardar** (abre el menú de compartir del iPhone).

## Instalar en Android

1. Abrí la URL de Vercel en **Chrome**.
2. Menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").
3. Abrila una vez con conexión para que guarde todo. Después funciona en modo avión.
4. Mantené presionado el ícono para ver los accesos directos: *Nuevo gasto*, *Nuevo ingreso*, *Plantillas*.
5. Las actualizaciones llegan solas la próxima vez que abrís la app con señal (si no, cerrala del todo y volvé a abrirla).

## Supabase (pospuesto)

Solo hace falta para usar la app en más de un dispositivo o tener copia automática en la nube. La app ya encola cada cambio (`outbox`) para poder agregar la sincronización después sin migrar datos. Cuando se retome: crear el proyecto en supabase.com, correr las migraciones de `supabase/migrations/` (tablas con `bigint` en centavos, RLS `user_id = auth.uid()`, triggers de last-write-wins), configurar Auth (magic link / Google) y cargar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en Vercel (ver `.env.example`).

## Ideas para después (no implementadas)

- Cargar gastos por voz o con foto del ticket (OCR/IA).
- Importar el resumen de la tarjeta en PDF.
- Ajuste por inflación (IPC) como alternativa a la vista en USD.
- Seguimiento de inversiones con valuación (FCI, CEDEARs).
- Facturación y cobros pendientes de clientes del ámbito Veterinaria.
