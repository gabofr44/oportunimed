// =====================================================================
// /como-postular — Guía práctica para preparar una solicitud
// ---------------------------------------------------------------------
// Contenido propio, pensado para estudiantes de salud en México. Evita
// cifras que cambian cada año (puntajes, costos): para eso se remite a
// la convocatoria oficial de cada programa.
// =====================================================================
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Cómo postular",
  description: "Guía paso a paso para preparar tu solicitud: calendario, documentos, cartas, idiomas y errores comunes.",
};

const TIMELINE = [
  ["12 meses antes", "Elige 3 a 5 oportunidades que encajen contigo y apunta sus fechas en tu agenda. Revisa si piden examen de idioma y agenda la fecha del examen."],
  ["9 meses antes", "Actualiza tu CV y pide tu constancia de estudios y kárdex con promedio. Si es una rotación clínica, pregunta en tu escuela si hay convenio y qué trámites pide."],
  ["6 meses antes", "Pide tus cartas de recomendación (da a cada profesor tu CV, la convocatoria y una fecha límite clara). Empieza el borrador de tu carta de motivos."],
  ["3 meses antes", "Pide a dos personas que lean tu carta de motivos. Revisa pasaporte, vacunas y seguro médico si vas al extranjero."],
  ["1 mes antes", "Llena el formulario en línea con calma, sube todo en PDF y guarda comprobantes. No esperes al último día: los portales se saturan."],
] as const;

const DOCS = [
  ["CV académico", "Una o dos páginas: formación, investigación, publicaciones o carteles, servicio social, voluntariado, idiomas y premios. En inglés si el programa es en inglés."],
  ["Carta de motivos", "Qué quieres aprender, por qué ese programa y no otro, y qué harás con lo aprendido al volver. Ejemplos concretos, nada de frases genéricas."],
  ["Cartas de recomendación", "De profesores o investigadores que te conozcan de verdad. Una carta específica pesa más que una firma famosa."],
  ["Certificado de idioma", "TOEFL o IELTS para inglés; DELF/DALF para francés; Goethe o TestDaF para alemán; JLPT para japonés. Cada programa pide su puntaje: revísalo en la convocatoria."],
  ["Constancia y kárdex", "Constancia de estudios vigente y calificaciones con promedio. Algunos programas piden traducción simple o certificada."],
  ["Pasaporte", "Vigente al menos seis meses después de tu regreso. Tramítalo con tiempo: las citas pueden tardar semanas."],
] as const;

const MED = [
  ["Rotaciones clínicas en EE. UU.", "Muchos hospitales piden aplicar por VSLO (AAMC), constancia de vacunas, seguro y una carta de tu escuela. Revisa si aceptan escuelas fuera de EE. UU. antes de pagar cualquier cuota."],
  ["Observerships", "Son estancias para observar sin tocar pacientes. Suelen tener costo; compara lo que incluye cada una y desconfía de intermediarios que cobran por \"conseguirte\" un lugar."],
  ["Investigación de verano", "Escribe a investigadores cuyo trabajo te interese con un correo breve: quién eres, qué leíste de su trabajo y qué podrías aportar. Adjunta tu CV."],
  ["Internado y servicio social", "Confirma con tu coordinación que la sede tenga validez oficial antes de comprometerte. Una estancia fuera del catálogo puede no contar."],
] as const;

export default function HowToApplyPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <p className="kicker text-live">Ensayo general</p>
      <h1 className="display mt-2 text-5xl sm:text-6xl">Cómo postular</h1>
      <p className="mt-3 max-w-2xl text-fg-soft">Lo que casi todas las convocatorias piden y cuándo prepararlo. Cada programa tiene sus reglas: la convocatoria oficial siempre manda.</p>

      <section className="mt-12">
        <h2 className="display text-3xl">Tu cuenta regresiva</h2>
        <ol className="mt-6 space-y-3">
          {TIMELINE.map(([when, what], i) => (
            <li key={when} className="grid grid-cols-[3rem_1fr] gap-4 rounded-3xl border border-line bg-card p-5">
              <span className="display grid h-12 w-12 place-items-center rounded-2xl bg-ink text-xl text-white dark:bg-white dark:text-ink">{i + 1}</span>
              <div>
                <p className="kicker text-live">{when}</p>
                <p className="mt-1">{what}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14">
        <h2 className="display text-3xl">Los documentos de siempre</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {DOCS.map(([t, d]) => (
            <div key={t} className="rounded-3xl border border-line bg-card p-5">
              <h3 className="font-bold">{t}</h3>
              <p className="mt-1 text-sm text-fg-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="display text-3xl">Si estudias medicina</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {MED.map(([t, d]) => (
            <div key={t} className="rounded-3xl border border-line bg-card p-5">
              <h3 className="font-bold">{t}</h3>
              <p className="mt-1 text-sm text-fg-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="stage mt-14 rounded-[32px] p-8 sm:p-10">
        <h2 className="display text-3xl">Errores que más cuestan</h2>
        <ul className="mt-4 space-y-2 text-white/80">
          <li>• Confiar en una fecha que leíste en redes: confirma siempre en la página oficial.</li>
          <li>• Mandar la misma carta de motivos a todos los programas.</li>
          <li>• Pedir cartas de recomendación una semana antes del cierre.</li>
          <li>• Pagar a intermediarios por un lugar que el programa ofrece gratis.</li>
        </ul>
        <Link href="/oportunidades" className="btn btn-live mt-6">
          Elegir mis oportunidades
        </Link>
      </section>
    </div>
  );
}
