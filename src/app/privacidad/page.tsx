// =====================================================================
// /privacidad — Aviso de privacidad en lenguaje claro
// =====================================================================
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidad" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Letra grande, no letra chica</p>
      <h1 className="display mt-2 text-5xl">Privacidad</h1>
      <div className="mt-8 space-y-5 leading-relaxed text-fg-soft">
        <p><strong className="text-fg">No necesitas cuenta.</strong> Puedes usar todo Oportunimed sin registrarte.</p>
        <p><strong className="text-fg">Tu perfil, tu agenda, tu comparador y tus checklists se guardan solo en tu navegador</strong> (almacenamiento local). No los recibimos ni los vemos. Si borras los datos del navegador, se borran.</p>
        <p><strong className="text-fg">Alertas por correo:</strong> si te suscribes, guardamos tu correo y las áreas y regiones que elegiste, solo para mandarte el resumen. Confirmas con un enlace que caduca en 24 horas, y cada correo trae un enlace para darte de baja, que borra tus datos.</p>
        <p><strong className="text-fg">No vendemos datos</strong> ni usamos publicidad.</p>
        <p>Al abrir una convocatoria oficial sales de Oportunimed; ese sitio tiene su propio aviso de privacidad.</p>
      </div>
    </div>
  );
}
