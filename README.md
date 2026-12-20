# Oportunimed

La temporada de convocatorias en un solo lugar: becas, rotaciones clínicas, investigación, intercambios y congresos para estudiantes de salud de México, con cuenta regresiva, fechas revisadas y un match personal.

**Stack:** Next.js 16 (App Router) · Tailwind CSS v4 · TypeScript · Supabase (solo alertas por correo) · Resend · Upstash (límite de peticiones) · Vercel. Todo en planes gratuitos.

## Cómo está organizado

| Ruta | Qué es |
| --- | --- |
| `/` | Portada tipo cartel de festival, con el siguiente cierre en cuenta regresiva |
| `/oportunidades` | Explorador con filtros (región, tipo, área, nivel, financiamiento, estado) guardados en la URL |
| `/oportunidades/[slug]` | Ficha de cada oportunidad: cuenta regresiva, checklist, calendario, compartir |
| `/calendario` | Agenda mes por mes; `/calendario.ics` es un calendario suscribible |
| `/mapa` | Mapa del mundo con el número de oportunidades por país |
| `/para-ti` | Perfil y match personal (se guarda solo en el navegador) |
| `/guardados`, `/comparar` | Mi agenda y comparador (hasta 3), también locales |
| `/alertas` | Recordatorios por calendario y resumen semanal por correo |
| `/historias`, `/como-postular`, `/verificacion`, `/privacidad` | Contenido |

```
src/data/opportunities.json   ← el catálogo (fuente de verdad)
src/data/stories.json         ← historias reales enviadas por estudiantes
src/lib/catalog/              ← tipos, estado en vivo, filtros, match, calendario
src/lib/alerts/               ← alertas por correo (lógica pura + servidor)
src/lib/store.ts              ← guardados/perfil/checklist en localStorage
src/components/event/         ← boleto, cuenta regresiva, explorador, mapa...
supabase/migrations/          ← esquema (019 seguridad, 020 alertas)
```

### ¿Por qué el catálogo vive en el repositorio y no en Supabase?

El plan gratis de Supabase pausa el proyecto tras una semana sin actividad; cuando pasó, la página quedó en 0 convocatorias. Con el catálogo en `opportunities.json`, el sitio se genera estático, nunca queda vacío, carga rápido y cada cambio queda revisable en un PR.

## Agregar o corregir una oportunidad

1. Edita `src/data/opportunities.json` (el formato está en `src/lib/catalog/types.ts`).
2. `npm test` valida que todos los campos sean correctos.
3. Abre un PR. Vercel crea una vista previa para revisarla.

Revisar todos los enlaces: `npm run verify:links` (agrega `-- --write` para guardar el resultado).

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas unitarias (catálogo, alertas, seguridad)
npm run test:rls   # pruebas de seguridad de la base en un PostgreSQL local
npm run lint
npm run build
```

## Variables de entorno (Vercel → Settings → Environment Variables)

Sin ninguna variable el sitio funciona completo, salvo las alertas por correo.

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | URL pública (p. ej. `https://oportunimed.vercel.app`) |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Alertas por correo (tabla `alert_subscriptions`) |
| `RESEND_API_KEY`, `ALERTS_FROM_EMAIL` | Envío de correos (requiere dominio verificado en Resend para mandar a cualquiera) |
| `CRON_SECRET` | Protege `/api/cron/alertas` (mínimo 16 caracteres) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Límite de peticiones global (si faltan, se usa uno en memoria) |

La seguridad está documentada en [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md).
