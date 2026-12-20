// Página 404 con estilo de "boleto no válido".
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
      <p className="kicker text-live">Error 404 · Boleto no válido</p>
      <h1 className="display mt-4 text-6xl">Esta puerta no lleva a ningún escenario.</h1>
      <p className="mt-4 text-fg-soft">La página no existe o cambió de lugar. La cartelera completa sigue abierta.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/oportunidades" className="btn btn-live">Ir a la cartelera</Link>
        <Link href="/" className="btn btn-ghost">Inicio</Link>
      </div>
    </div>
  );
}
