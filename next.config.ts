import type { NextConfig } from "next";

// =====================================================================
// Cabeceras HTTP de seguridad (se aplican a TODAS las rutas)
// ---------------------------------------------------------------------
// Auditoría dic-2026:
//   * 'unsafe-eval' solo en desarrollo (React lo necesita para depurar;
//     en producción no se usa y abre la puerta a XSS más graves).
//   * Eliminado js.stripe.com y el script de Google One Tap: la app no usa
//     Stripe ni One Tap (el login con Google es por redirección).
//   * frame-ancestors 'none' + X-Frame-Options DENY: nadie puede meter el
//     sitio en un <iframe> (anti clickjacking).
//   * object-src 'none', base-uri 'self', form-action limitado.
//   * upgrade-insecure-requests en producción (todo por HTTPS).
//   * HSTS: obliga al navegador a usar siempre HTTPS (Vercel además
//     redirige automáticamente http → https).
//   * CORS: la app NO envía Access-Control-Allow-Origin en ninguna ruta,
//     así que el navegador bloquea lecturas desde otros dominios.
//
// Nota: 'unsafe-inline' en script-src se mantiene porque Next.js inserta
// scripts en línea para hidratar las páginas estáticas; quitarlo exigiría
// nonces y renderizado dinámico de todas las páginas (cambio de
// arquitectura). React escapa todo el texto, así que el riesgo residual es
// bajo; queda documentado en SECURITY_AUDIT.md.
// =====================================================================

const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Rediseño: el navegador ya no habla con Supabase ni carga imágenes externas.
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  // Los formularios solo se envían al propio sitio; se permiten Supabase y
  // Google por si un flujo de login redirige tras un envío.
  "form-action 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    // 2 años, subdominios incluidos, apto para la lista "preload"
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  {
    // El "filtro XSS" de navegadores antiguos está obsoleto y puede causar
    // fugas; la recomendación actual (OWASP) es desactivarlo y confiar en CSP.
    key: "X-XSS-Protection",
    value: "0",
  },
  {
    // Aísla la ventana de otras pestañas abiertas desde/para otros sitios
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
];

const nextConfig: NextConfig = {
  // No anunciar "X-Powered-By: Next.js" (menos información para atacantes)
  poweredByHeader: false,
  // Sin source maps del navegador en producción (no exponer el código fuente)
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Respuestas de la API: nunca en caché compartida
        source: "/api/(.*)",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
  // Redirecciones permanentes desde las rutas del sitio anterior, para no
  // romper enlaces compartidos ni lo que Google ya tenía indexado.
  async redirects() {
    return [
      { source: "/opportunities", destination: "/oportunidades", permanent: true },
      { source: "/opportunities/:id", destination: "/oportunidades", permanent: true },
      { source: "/proximos", destination: "/calendario", permanent: true },
      { source: "/destinations", destination: "/mapa", permanent: true },
      { source: "/destinations/:country", destination: "/mapa", permanent: true },
      { source: "/dashboard/favoritos", destination: "/guardados", permanent: true },
      { source: "/dashboard/alertas", destination: "/alertas", permanent: true },
      { source: "/dashboard/:path*", destination: "/guardados", permanent: true },
      { source: "/how-to-apply", destination: "/como-postular", permanent: true },
      { source: "/recursos", destination: "/como-postular", permanent: true },
      { source: "/stories", destination: "/historias", permanent: true },
      { source: "/privacy", destination: "/privacidad", permanent: true },
      { source: "/onboarding", destination: "/para-ti", permanent: true },
      { source: "/blog", destination: "/", permanent: true },
      { source: "/auth/:path*", destination: "/", permanent: false },
      { source: "/admin", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
