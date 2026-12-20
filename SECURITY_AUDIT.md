# Auditoría de seguridad — Oportunimed

**Fecha:** 20 de diciembre de 2026
**Rama:** `claude/oportunimed-redesign-iaty30`
**Alcance:** todo el código de la app (Next.js 16 + Supabase), migraciones SQL, configuración, dependencias e historial de Git.

> Regla seguida: **ninguna vulnerabilidad se marca como "corregida y probada" sin una prueba que lo demuestre**. Donde solo hubo revisión de código, se indica.
> No se cambió el diseño visual ni se eliminaron funcionalidades. No se tocó ningún servicio de producción (Supabase, Vercel, Upstash): todo se probó en local.

---

## 1. Resumen ejecutivo

| Gravedad | Encontradas | Corregidas y probadas | Corregidas (solo revisión de código) | Pendientes |
|---|---|---|---|---|
| Crítica | 4 | 4 | 0 | 0 (pero requieren pasos manuales, ver §6) |
| Alta | 8 | 8 | 0 | 0 |
| Media | 10 | 8 | 2 | 0 |
| Baja | 6 | 3 | 3 | — |
| Riesgos residuales | — | — | — | 11 (documentados en §5) |

**Lo más grave que había:** cualquier persona con la clave pública de Supabase (que va en el JavaScript del sitio) podía **borrar o modificar todas las convocatorias y todo el contenido del sitio**, y cualquier usuario registrado podía **convertirse en administrador** con una sola consulta. Además, la contraseña del panel admin estaba escrita en el código de un repositorio **público**.

**Importante:** las correcciones de base de datos **no tienen efecto hasta que apliques la migración 019** en Supabase (ver §6, paso 1).

---

## 2. Arquitectura analizada

```
Navegador ──► Vercel (Next.js 16, App Router)
               ├─ src/proxy.ts            → refresca la sesión de Supabase en cada petición
               ├─ Server Components        → leen datos públicos (convocatorias, secciones)
               ├─ Server Actions (src/actions/*)  → TODAS las escrituras de usuarios y admin
               ├─ Route Handlers (src/app/api/*)  → OAuth callback, onboarding, checklist, cron
               └─ Panel /admin             → contraseña opcional o usuario con role='admin'
                        │
                        ▼
               Supabase
               ├─ Auth (correo+contraseña, Google OAuth; contraseñas con bcrypt)
               └─ PostgreSQL con RLS (la última línea de defensa)
                        ▲
Vercel Cron ───────────┘ (recordatorios por correo con Resend, usa service_role)
Upstash Redis (opcional) → límites de peticiones
```

Puntos clave del modelo de seguridad:

- **La clave `anon` de Supabase es pública por diseño.** Por eso la seguridad de los datos depende 100 % de las políticas RLS: si una política dice `USING (true)`, cualquiera puede hacer esa operación desde fuera de la app.
- La clave `service_role` salta RLS. Solo se usa en el servidor, y solo después de `requireAdmin()` (panel) o `isAuthorizedCronRequest()` (cron).
- La app **no usa el cliente de Supabase en el navegador**: todo pasa por el servidor.

---

## 3. Vulnerabilidades encontradas

Leyenda de estado: ✅ **corregida y probada** · 🟡 **corregida (revisión de código, sin prueba automatizada)** · ⏳ **pendiente** · ➖ **no aplica**

### 3.1 Críticas

| # | Vulnerabilidad | Ubicación | Estado | Prueba que lo demuestra |
|---|---|---|---|---|
| C1 | Políticas `FOR ALL USING (true) WITH CHECK (true)` en `opportunities`, `site_content` y `page_sections`: cualquiera (incluso sin cuenta) podía insertar, editar y borrar todo el catálogo y el contenido del sitio usando la clave pública. | `supabase/migrations/004_fix_rls_admin_access.sql` | ✅ | `supabase/tests/rls_test.sql` secciones 2 y 3 (14 pruebas). **Sin la 019 fallan 13 de ellas; con la 019 pasan todas.** |
| C2 | Escalada de privilegios: la política "Users can update own profile" no limitaba columnas → `update profiles set role='admin'` sobre tu propio perfil te hacía admin. También se podía crear un perfil con `role='admin'`. | `001_initial_schema.sql` | ✅ | `rls_test.sql` sección 4: "usuario NO puede auto-asignarse role=admin (UPDATE / INSERT)". Fallan sin la 019, pasan con ella. |
| C3 | Contraseña del panel admin **escrita en el código** de un repo público, y además se aceptaba `NEXT_PUBLIC_ADMIN_PASSWORD` (Next.js incrusta las variables `NEXT_PUBLIC_*` en el JavaScript que descarga cualquier visitante). | `src/lib/admin-auth.ts`, historial de `AdminGate.tsx` y `CONTEXTO_PROYECTO.txt` | ✅ (código) / ⏳ (rotación manual) | Prueba E2E con `next start`: sin `ADMIN_PASSWORD` el login responde "Acceso por contraseña desactivado"; la contraseña antigua ya no existe en el código. **Sigue en el historial de Git → ver §6.** |
| C4 | Cookie de sesión admin con valor literal `"true"` (cualquiera podía crearla a mano) y "candado" del panel guardado en `sessionStorage` del navegador. | `src/lib/admin-auth.ts`, `src/app/admin/page.tsx` | ✅ | `tests/security.test.mjs` → "token firmado de sesión admin" (8 pruebas: alterado, expirado, otro secreto, cookie `true`…). E2E: `/admin` con `Cookie: oportunimed_admin=true` o con token falsificado → muestra la pantalla de contraseña; con la cookie real firmada → muestra el panel. |

### 3.2 Altas

| # | Vulnerabilidad | Ubicación | Estado | Prueba |
|---|---|---|---|---|
| A1 | `admin-auth.ts` tenía `"use server"`: **todas** sus funciones (incluida `requireAdmin` y `clearAdminSession`) eran endpoints públicos invocables. | `src/lib/admin-auth.ts` | ✅ | Revisado el manifiesto de Server Actions del build (`.next/server/server-reference-manifest.json`): ya no aparece `admin-auth.ts`; solo `loginAdmin` y `logoutAdmin` de `src/actions/admin-session.ts`. |
| A2 | **Open redirect** en el callback de login: `?next=@evil.com` producía `https://tu-sitio@evil.com` (el navegador iba a evil.com tras un login real → phishing). También `//evil.com`. | `src/app/api/auth/callback/route.ts` | ✅ | `tests/security.test.mjs` → "getSafeRedirectPath" (15 casos maliciosos) y "el destino final del callback siempre queda en el mismo dominio" (reproduce el bug original y demuestra la corrección). |
| A3 | Cron de correos aceptaba `Authorization: Bearer undefined` si `CRON_SECRET` no estaba configurado (cualquiera podía disparar envíos masivos). | `src/app/api/cron/deadline-reminders/route.ts` | ✅ | Unitarias "isAuthorizedCronRequest" (4). E2E: `Bearer undefined` → 401; secreto incorrecto → 401; secreto correcto → pasa la autorización. |
| A4 | Perfiles (nombre, universidad, país, bio, intereses) **legibles por cualquiera**, incluso sin cuenta. | `001_initial_schema.sql` | ✅ | `rls_test.sql`: "A NO puede LEER el perfil de B" (falla sin 019) y "A SÍ puede LEER su propio perfil" (regresión). |
| A5 | *Mass assignment*: `updateProfileJson()` escribía cualquier objeto recibido en `profiles`. | `src/actions/profiles.ts` | ✅ | Ahora solo columnas permitidas + zod. Además el trigger de la BD bloquea `role` (probado en C2). |
| A6 | XSS almacenado potencial: `opportunities.link` se pintaba en `<a href>` sin validar; mientras RLS estuvo abierta, cualquiera pudo guardar `javascript:…`. | `opportunities/[id]`, `comparar`, `LinkReportsPanel` | ✅ | `safeExternalUrl()` al renderizar + zod en el admin. Unitarias "safeExternalUrl / isSafeHref" (incluye `JaVaScRiPt:` y `data:`). React 19 también bloquea `javascript:` como segunda barrera. |
| A7 | Dependencias con vulnerabilidades conocidas: **33** (3 críticas, 15 altas), incluida `next 16.2.10`. | `package.json` | ✅ | `npm audit` → **0 vulnerabilidades** tras actualizar `next` a 16.5.3 y `npm audit fix`. Build, lint y pruebas pasan. |
| A8 | Sin protección contra fuerza bruta en la contraseña del panel. | `src/lib/admin-auth.ts` | ✅ | E2E: tras 5 intentos en 15 min la acción responde "Demasiados intentos. Espera 15 minutos." Unitarias del limitador. |

### 3.3 Medias

| # | Vulnerabilidad | Ubicación | Estado | Prueba |
|---|---|---|---|---|
| M1 | Página de error de auth mostraba `?detail=` crudo (paso de depuración): filtraba errores internos y permitía inyectar texto ("tu cuenta fue suspendida, llama a…"). | `src/app/auth/error/page.tsx` | ✅ | E2E: `/auth/error?reason=oauth&detail=Llama al 555` ya no muestra el texto inyectado; solo un mensaje fijo de una lista blanca. |
| M2 | Rate limiting se caía si faltaban las variables de Upstash (rompía login). | `src/lib/rate-limit.ts` | ✅ | Unitarias "createMemoryRateLimiter". E2E sin Upstash: el servidor funciona y el límite de intentos admin se activó (respaldo en memoria). |
| M3 | Server Actions y API sin validación de entradas en el servidor. | `src/actions/*`, `src/app/api/*` | ✅ | Esquemas zod en `src/lib/validations/actions.ts`. E2E: `/api/checklist?opportunityId=abc` → 400; onboarding con JSON inválido → 400. |
| M4 | CSRF en Route Handlers `POST` (las Server Actions sí traen verificación de origen, los Route Handlers no). | `src/app/api/onboarding/route.ts` | ✅ | Unitarias "isSameOriginRequest" (7). E2E: POST con `Origin: https://evil.com` → 403; sin Origin ni Referer → 403. También se comprobó que Next aborta una **Server Action** con origen ajeno (log: "does not match origin… Aborting the action"). |
| M5 | CSP débil: `'unsafe-eval'` en producción, orígenes de Stripe/Google One Tap no usados, sin `frame-ancestors`, `object-src`, `base-uri`, `form-action`. | `next.config.ts` | ✅ | `curl -I` contra `next start`: cabeceras CSP, HSTS, `X-Frame-Options: DENY`, COOP, sin `X-Powered-By`. |
| M6 | `link_reports`: se podía reportar suplantando el `user_id` de otro usuario, notas sin límite y sin límite de envíos. | `015_add_link_reports.sql`, `src/actions/link-reports.ts` | ✅ | `rls_test.sql`: "anon NO puede reportar suplantando a otro usuario". Límite de 10 reportes/hora por IP y nota ≤ 1000 caracteres. |
| M7 | Inyección HTML en el correo de recordatorio (título/ubicación sin escapar). | cron | ✅ | Unitaria "escapeHtml". |
| M8 | Cookies de sesión de Supabase legibles por JavaScript (`httpOnly: false` por defecto). | `src/lib/supabase/*` | ✅ | `tests/supabase-cookies.test.mjs` con la librería real `@supabase/ssr`: la cookie se crea `httpOnly` y `sameSite=lax`. |
| M9 | Enumeración de usuarios: se devolvían los mensajes crudos de Supabase Auth ("User already registered", etc.). | `src/actions/auth.ts` | 🟡 | Mensajes genéricos por código de error. No se pudo probar E2E sin un Supabase real. |
| M10 | `markNotificationRead` no verificaba sesión ni dueño (dependía solo de RLS). | `src/actions/notifications.ts` | 🟡 | Ahora exige sesión y filtra por `user_id`. RLS lo cubre además (probado: "A NO puede MODIFICAR notificaciones de B"). |

### 3.4 Bajas

| # | Vulnerabilidad | Estado | Nota |
|---|---|---|---|
| B1 | `.gitignore` no cubría `.env.production`, `.env.development`, etc. | ✅ | Ahora ignora `.env*` (excepto la plantilla). `git ls-files` confirma que no hay `.env` versionados. |
| B2 | `LEEME.txt` (público) contenía un valor concreto de ejemplo para `CRON_SECRET`. | 🟡 | Eliminado. Si lo usaste tal cual en Vercel, cámbialo (§6). |
| B3 | Cabecera `X-Powered-By` y `X-XSS-Protection: 1` (obsoleta). | ✅ | Probado con `curl -I`. |
| B4 | `createOpportunity/updateOpportunity/deleteOpportunity` permitían a cualquier usuario autenticado crear/editar convocatorias propias. | 🟡 | Ahora solo admin (no las usa la interfaz, pero eran endpoints públicos). |
| B5 | Comodines `%`/`_` del usuario en búsquedas `ilike` (no es inyección SQL, pero permitía búsquedas comodín costosas). | 🟡 | Escapados con `escapeLike()`. |
| B6 | `proxy.ts` duplicado en la raíz (código muerto; Next usa `src/proxy.ts`). | ✅ | Eliminado; el build sigue mostrando "Proxy (Middleware)". |

---

## 4. Checklist del propietario: qué se hizo y qué no aplica

| Pedido | Resultado |
|---|---|
| Autenticación sólida | Supabase Auth (correo/Google) + rate limit por correo e IP + mensajes genéricos. Panel admin: rol `admin` en Supabase o contraseña opcional con cookie HMAC. |
| Claves fuera del frontend | Ninguna clave secreta usa `NEXT_PUBLIC_`. `NEXT_PUBLIC_ADMIN_PASSWORD` eliminado. `supabase/admin.ts` lanza error si se importa en el navegador. (El paquete `server-only` no está instalado y no se añadieron paquetes; se usó un guard equivalente.) |
| Aislamiento de datos por usuario | RLS revisado tabla por tabla y reescrito en la 019 con un estado conocido (se borran todas las políticas viejas, incluso las de nombres desconocidos en producción). 52 pruebas. |
| HTTPS forzado | HSTS 2 años + `upgrade-insecure-requests` + cookies `secure`. Vercel redirige http→https automáticamente. |
| Contraseñas con hash | La app **nunca** guarda contraseñas: las gestiona Supabase Auth con **bcrypt**. La contraseña del panel admin se lee de una variable de entorno y se compara en tiempo constante. |
| Validación en servidor | zod en todas las Server Actions y Route Handlers. |
| XSS | React escapa todo; no hay `dangerouslySetInnerHTML`; `sanitize()` al guardar; enlaces externos solo http(s); CSP; cookies httpOnly. |
| Monitoreo de actividad sospechosa | Eventos registrados con prefijo `[seguridad]` (intentos fallidos de admin, rate limit, CSRF, cron no autorizado) → visibles en Vercel → Logs. Ver recomendaciones en §5. |
| Rutas de admin protegidas | `/admin` decide en el servidor; cada acción de escritura llama a `requireAdmin()`; la BD exige `is_admin()`. |
| Consultas parametrizadas / SQL injection | No hay SQL concatenado en la app: todo pasa por supabase-js/PostgREST (parametrizado). Las migraciones usan `format('%I')` para identificadores. |
| Variables de entorno | Documentadas en `.env.local.example`. |
| Rate limiting | Upstash si está configurado; respaldo en memoria si no. |
| CORS | La app **no** envía `Access-Control-Allow-Origin` en ninguna ruta (comprobado con un preflight desde `https://evil.com`: sin cabeceras CORS). No hace falta configurarlo. |
| Cabeceras de seguridad | Ver M5. |
| Cookies seguras | Admin: httpOnly + secure + sameSite=strict + firma + expiración 8 h. Supabase: httpOnly + secure + sameSite=lax. |
| CSRF | Server Actions: verificación nativa de Next (Origin vs Host, probado). Route Handlers POST: verificación manual (probado). Cookies sameSite. |
| Enlaces de recuperación con caducidad | ➖ en el código: la app no tiene flujo propio de recuperación. Lo controla Supabase Auth → configurar (§6). |
| Subida de archivos | ➖ **No aplica**: no existe ningún `<input type="file">` ni uso de Supabase Storage. |
| Precios / pagos | ➖ **No aplica**: no hay pagos ni precios. Se quitó Stripe de la CSP porque no se usaba. |
| Modo depuración en producción | `next start` es producción; se eliminó el detalle de errores de la página de auth; las respuestas de API ya no devuelven mensajes crudos de la BD; sin source maps del navegador. Los `console.error` del servidor no llegan al cliente. |
| Dependencias | `npm audit`: 33 → 0. Todas las dependencias se usan (`shadcn` solo aporta `shadcn/tailwind.css`; podría moverse a devDependencies, no se hizo para no tocar el build de Vercel). |
| Archivos sensibles públicos | `/public` solo contiene SVG. No hay `.env` versionados. |
| Historial de Git | Revisado (§5.1). |
| Documentos, anotaciones, almacenamiento en la nube, sincronización entre dispositivos | ➖ **No aplica a esta app**: Oportunimed no maneja documentos ni anotaciones ni archivos (eso corresponde a otra app tuya, el lector de PDF). Los datos personales que sí existen (perfil, favoritos, checklists, postulaciones, alertas) viven en Supabase y su aislamiento por usuario está probado. "Sincronización" entre dispositivos = misma cuenta de Supabase; no hay caché local de datos privados (`/api/checklist` responde `Cache-Control: private, no-store`). |

---

## 5. Riesgos pendientes (documentados, no corregidos)

### 5.1 Secretos en el historial de Git (el repo es público)

Escaneo de `git log --all -p` (36 commits) buscando JWT, claves de Supabase/Resend/Upstash/AWS/GitHub, llaves privadas y contraseñas. **No se encontraron claves de API reales** (ni anon key, ni service_role, ni Resend, ni Upstash). Sí se encontró:

| Secreto | Dónde (commit / archivo) | Acción |
|---|---|---|
| Contraseña del panel admin (la antigua contraseña hardcodeada) | `5d1aecf` `src/lib/admin-auth.ts`; `f4929d1` y `5d1aecf` `src/components/admin/AdminGate.tsx`; `ead1fe4`, `c6c26c8`, `153befb` `CONTEXTO_PROYECTO.txt` | **Comprometida.** Ya no funciona en el código nuevo, pero NO la reutilices en ningún sitio y cámbiala en cualquier cuenta donde la hayas usado. |
| Valor de ejemplo de `CRON_SECRET` | `322f0e6` `LEEME.txt` | Si lo pusiste en Vercel, genera uno nuevo. |
| URL / identificador del proyecto de Supabase | `CONTEXTO_PROYECTO.txt` (varios commits) | No es secreto (va en el frontend), pero junto con la RLS abierta era explotable. Se neutraliza aplicando la 019. |

Borrar el historial (con `git filter-repo`) es opcional y destructivo; **lo que protege es rotar**. Cualquier copia/clon existente conserva el historial.

### 5.2 Otros riesgos residuales

| # | Riesgo | Gravedad | Recomendación |
|---|---|---|---|
| R1 | **La 019 no está aplicada en producción** hasta que tú la ejecutes. Mientras tanto C1/C2/A4 siguen abiertas en tu base real. | Crítica | Paso 1 de §6, cuanto antes. |
| R2 | Mientras la RLS estuvo abierta, alguien pudo **alterar datos** o **hacerse admin**. | Alta | Ejecuta las consultas de verificación del paso 2 de §6. |
| R3 | `script-src 'unsafe-inline'`: Next.js necesita scripts en línea; quitarlo exige nonces y renderizado dinámico de todas las páginas. | Baja/Media | Mitigado por React (escapa todo) y por la ausencia de HTML crudo. Evaluar nonces en el futuro (guía en `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`). |
| R4 | El correo de alertas (`/dashboard/alertas`) se puede cambiar a cualquier dirección sin verificarla → alguien podría hacer que le lleguen recordatorios a un tercero. | Baja | Futuro: enviar un correo de confirmación antes de usar una dirección distinta a la de la cuenta. No se cambió para no quitar la función. |
| R5 | Sin Upstash, el límite de peticiones es **por instancia** de Vercel (no global). | Media | Configura `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`. |
| R6 | `opportunities.created_by` (UUID del admin creador) es visible públicamente. | Baja | No permite nada por sí solo; se puede ocultar con una vista si se desea. |
| R7 | Monitoreo limitado a logs. | Media | Activa en Supabase → Auth → Logs/Rate limits; en Vercel crea alertas o un *log drain* filtrando `[seguridad]`. |
| R8 | Sin MFA para cuentas admin. | Media | Usa una cuenta admin de Supabase con MFA (TOTP) y deja la contraseña del panel desactivada (no definas `ADMIN_PASSWORD`). |
| R9 | La CSP no se probó en un navegador real (solo cabeceras con curl). | Baja | Tras desplegar en un *preview* de Vercel, abre la consola del navegador y busca errores "Content Security Policy". |
| R10 | Login con Google, confirmación de correo y callback exitoso no se pudieron probar E2E (requieren un proyecto Supabase real). La lógica de redirección sí está probada con unitarias. | Media | Prueba en un *preview* de Vercel: registro, confirmación, login con Google, cierre de sesión. |
| R11 | Las cookies de Supabase ahora son `httpOnly`. Si algún día usas `src/lib/supabase/client.ts` en el navegador, ese cliente no verá la sesión. | Info | Está comentado en el código (`cookie-options.ts`). |

---

## 6. Pasos MANUALES que debes hacer tú (en este orden)

1. **Aplicar la migración 019** (lo más urgente):
   - Revisa `supabase/migrations/019_security_hardening.sql` (está comentada en español).
   - Supabase → SQL Editor → pega el archivo completo → Run. Es idempotente (se puede re-ejecutar).
   - Antes, asegúrate de que tu usuario tiene `role = 'admin'` en `profiles` si quieres entrar al panel con tu cuenta:
     `select id, role from profiles where id = (select id from auth.users where email = 'TU_CORREO');`
   - Si necesitas darte el rol: `update profiles set role = 'admin' where id = '<tu id>';` (desde el SQL Editor sí está permitido; desde la API no).

2. **Revisar si hubo abuso mientras la RLS estaba abierta** (SQL Editor):
   ```sql
   -- ¿Quién es admin? Debe salir SOLO tu cuenta
   select p.id, u.email, p.role from profiles p join auth.users u on u.id = p.id where p.role = 'admin';
   -- Enlaces sospechosos (no http/https)
   select id, title, link from opportunities where link is not null and link !~* '^https?://';
   -- Cambios recientes en el catálogo y el contenido
   select id, title, updated_at from opportunities order by updated_at desc limit 50;
   select key, updated_at from site_content order by updated_at desc limit 20;
   select page, section_key, updated_at from page_sections order by updated_at desc limit 20;
   ```
   Si ves admins o cambios que no reconoces: quita el rol (`update profiles set role='student' ...`) y restaura desde un respaldo de Supabase (Database → Backups).

3. **Variables de entorno en Vercel** (Settings → Environment Variables, entorno *Production* y *Preview*):
   - `CRON_SECRET` — nuevo, aleatorio, ≥ 32 caracteres (`openssl rand -base64 32`). **Obligatorio**: sin él el cron queda bloqueado.
   - `ADMIN_SESSION_SECRET` — aleatorio, ≥ 32 caracteres. Solo si quieres el acceso por contraseña.
   - `ADMIN_PASSWORD` — **nueva** contraseña larga (nunca la antigua). Opcional: si no la defines, el acceso por contraseña queda desactivado y solo entran usuarios con `role='admin'` (recomendado).
   - **Borra** `NEXT_PUBLIC_ADMIN_PASSWORD` si existe.
   - Verifica que `SUPABASE_SERVICE_ROLE_KEY` **no** tenga prefijo `NEXT_PUBLIC_`.
   - Recomendado: `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.
   - Vuelve a desplegar después de cambiarlas.

4. **Rotar credenciales:**
   - La antigua contraseña del panel: considérala pública. Cámbiala en cualquier otra cuenta donde la hayas usado.
   - `CRON_SECRET`: genera uno nuevo (paso 3).
   - Las claves de Supabase/Resend/Upstash **no** aparecen en el historial; rótalas solo si las compartiste por otros medios (chats, capturas). Supabase: Settings → API → rotar JWT/keys.

5. **Ajustes de Supabase Auth** (Authentication → Settings / Providers / Email):
   - *Confirm email*: **activado**.
   - Longitud mínima de contraseña: **8** (o más) y requisitos de caracteres (letras + números).
   - *Leaked password protection* (HaveIBeenPwned): **activado** (requiere plan que lo incluya).
   - Caducidad de enlaces de correo (OTP / recuperación / magic link): **3600 s (1 h) o menos**.
   - *Site URL* y *Redirect URLs*: solo tu dominio de producción (y `http://localhost:3000` para desarrollo). Nada de comodines amplios.
   - Rate limits de Auth: deja los valores por defecto o más estrictos.
   - MFA (TOTP) para la cuenta admin.

6. **Probar en un preview de Vercel** (R9, R10): registro, confirmación de correo, login con Google, panel admin, favoritos, checklist, alertas; revisar la consola del navegador por errores de CSP.

---

## 7. Cómo ejecutar las pruebas

```bash
npm test            # 46 pruebas unitarias (node --test, sin paquetes extra)
npm run test:rls    # 52 pruebas RLS en un PostgreSQL 16 local y desechable
bash supabase/tests/run_rls_tests.sh --before   # estado viejo: deben FALLAR 19
npx tsc --noEmit
npm run lint        # 0 errores (quedan avisos menores preexistentes)
npm run build
```

Resultados al cerrar esta auditoría:

| Prueba | Resultado |
|---|---|
| Unitarias (`npm test`) | 46 / 46 ✅ |
| RLS con migración 019 | 52 / 52 ✅ |
| RLS sin la 019 (demuestra que la prueba detecta el fallo) | 31 pasan, **19 fallan** (esperado) |
| `tsc --noEmit` | sin errores |
| ESLint | 0 errores (antes 3), 10 avisos |
| `npm run build` (Next 16.5.3) | ✅ |
| `npm audit` | 0 vulnerabilidades (antes 33) |
| Regresión con `next start` | `/`, `/opportunities`, `/auth/login`, `/admin`, `/dashboard*`, `/proximos`, `/recursos`, `/blog`, `/stories`, `/destinations`, `/comparar`, `/onboarding`, `/sitemap.xml`, `/robots.txt` → 200; cron sin secreto → 401; `?next=@evil.com` no sale del dominio; login admin E2E (cookie firmada, panel visible, fuerza bruta bloqueada al 5.º intento) |

Las pruebas RLS usan `supabase/tests/supabase_stub.sql`, que emula los roles `anon`/`authenticated`/`service_role`, `auth.users`, `auth.uid()` y los permisos por defecto de Supabase. **Nunca** ejecutes ese stub en tu proyecto real.

---

## 8. Archivos nuevos o modificados (principales)

- `supabase/migrations/019_security_hardening.sql` — RLS, `is_admin()`, trigger anti-escalada.
- `supabase/tests/` — stub de Supabase, pruebas RLS y script runner.
- `src/lib/security/helpers.ts`, `src/lib/security/url.ts` — helpers puros probados.
- `src/lib/admin-auth.ts`, `src/actions/admin-session.ts`, `src/app/admin/page.tsx`, `src/components/admin/AdminPanel.tsx` — panel admin seguro.
- `src/lib/rate-limit.ts`, `src/lib/api-utils.ts`, `src/lib/validations/actions.ts` — límites, anti-CSRF, validación.
- `src/lib/supabase/cookie-options.ts` — cookies de sesión endurecidas.
- `next.config.ts` — cabeceras de seguridad.
- `tests/` — pruebas unitarias.

---

## 9. Adenda: el rediseño (mismo día, commits posteriores a `ba5c601`)

Los commits de seguridad (`68ffd22` … `ba5c601`) se hicieron sobre el sitio anterior sin cambiar su diseño. Encima vino el rediseño, que **reduce mucho la superficie de ataque**:

| Cambio | Efecto en seguridad |
|---|---|
| El catálogo pasa a `src/data/opportunities.json` y las páginas se generan estáticas | El navegador ya no consulta Supabase: no hay lecturas ni escrituras públicas desde el sitio. |
| Se retiran el login, el panel `/admin`, el dashboard y sus Server Actions | Desaparecen la autenticación por contraseña de admin, las cookies de sesión y los endpoints de escritura de usuarios. R4, R8, R10 y R11 dejan de aplicar. |
| Guardados, perfil, comparador y checklists viven en `localStorage` | Ningún dato personal sale del navegador. Se validan al leerlos (pueden venir manipulados). |
| CSP más estricta | `connect-src 'self'`, `img-src 'self' data: blob:`, `form-action 'self'` (ya no se necesita Supabase en el navegador). |
| Enlaces externos del catálogo | Solo `https:` (prueba en `tests/catalog.test.mjs`) y se pasan por `safeExternalUrl` antes de pintarlos. |

### Alertas por correo (nuevo)

| Medida | Prueba |
|---|---|
| Tabla `alert_subscriptions` con RLS y **sin políticas**: solo `service_role` | `npm run test:rls` (5 pruebas nuevas: anon/usuario no leen ni insertan; service_role sí; correo normalizado) |
| Doble opt-in; el enlace de confirmación caduca en 24 h y es de un solo uso | `tests/alerts.test.mjs` (caducidad, formato del token) |
| Se guarda solo el **hash SHA-256** de los tokens de confirmación y de baja | `tests/alerts.test.mjs` |
| Validación en el servidor con zod, campo trampa anti-bots, límite por IP y por correo | Revisión de código (`src/app/alertas/actions.ts`) |
| Respuesta idéntica exista o no el correo (no revela suscriptores) | Revisión de código |
| Correos con HTML escapado (anti-XSS) | `tests/alerts.test.mjs` |
| Cron protegido por `CRON_SECRET` (sin secreto → 401) | Prueba existente de `isAuthorizedCronRequest` + `curl` local devolvió 401 |
| Baja con un clic que **borra** la fila | Revisión de código |

### Lo que sigue pendiente

- **La migración 019 sigue siendo urgente**: aunque el sitio nuevo no use esas tablas, la base de producción sigue expuesta a cualquiera con la clave pública (que ya circuló en el JavaScript del sitio anterior).
- Aplica la **020** solo si vas a activar las alertas por correo.
- Los perfiles y favoritos de usuarios del sitio anterior siguen en Supabase. No se borró nada; decide si conservarlos o eliminarlos.
- Las alertas por correo no se probaron de punta a punta (requieren Supabase + Resend reales).
