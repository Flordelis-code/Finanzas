# Plata 💸

Finanzas personales en ARS y USD. PWA instalable, funciona 100 % sin conexión y sincroniza con Supabase en segundo plano.

> Estado: **fase 4 de 8** (plantillas y recurrentes). Ver `CLAUDE.md` para arquitectura y reglas de dinero.

## Desarrollo local

```bash
npm install
npm run dev        # http://localhost:5173 (y en la red local con --host)
npm test           # tests de la lógica de dinero
npm run build && npm run preview   # probar la PWA y el modo offline
```

## Deploy en Vercel (necesario para instalar en el celular: la PWA requiere HTTPS)

1. Crear un repo en GitHub y subir el proyecto:
   ```bash
   git remote add origin https://github.com/<tu-usuario>/plata.git
   git push -u origin main
   ```
2. En vercel.com → **Add New → Project** → importar el repo. Framework: **Vite** (se detecta solo). Build: `npm run build`, output: `dist`.
3. Variables de entorno (recién hacen falta en la fase 7): `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Cada push a `main` despliega solo.

## Instalar la PWA en Android

1. Abrí la URL de Vercel en **Chrome**.
2. Menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").
3. Abrila una vez con conexión para que guarde todo. Después funciona en modo avión.
4. Mantené presionado el ícono para ver los accesos directos: *Nuevo gasto*, *Nuevo ingreso*, *Plantillas*.

## Supabase (fase 7)

Los pasos detallados (crear proyecto, correr migraciones de `supabase/migrations/`, configurar Auth con magic link y Google) se completan en la fase 7.

## Ideas para después (no implementadas)

- Cargar gastos por voz o con foto del ticket (OCR/IA).
- Importar el resumen de la tarjeta en PDF.
- Ajuste por inflación (IPC) como alternativa a la vista en USD.
- Seguimiento de inversiones con valuación (FCI, CEDEARs).
- Facturación y cobros pendientes de clientes del ámbito Trabajo.
