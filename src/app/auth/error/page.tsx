import Link from "next/link";
import { Button } from "@/components/ui/button";

// =====================================================================
// Página de error de autenticación.
// SEGURIDAD: antes mostraba el parámetro ?detail= tal cual (se añadió como
// paso de depuración). Eso exponía mensajes internos del proveedor y
// permitía a un atacante inyectar texto arbitrario en una página del sitio
// (por ejemplo "Tu cuenta fue suspendida, llama a ..."). Ahora solo se
// muestra un mensaje fijo según una lista cerrada de códigos.
// =====================================================================

interface Props {
  searchParams: Promise<{ reason?: string }>;
}

// Lista blanca de motivos → mensaje amigable (nunca se muestra texto del usuario)
const REASONS: Record<string, string> = {
  oauth: "El proveedor de inicio de sesión rechazó o canceló la solicitud.",
  exchange_failed: "El enlace de acceso no es válido o ya expiró. Intenta iniciar sesión de nuevo.",
  no_code: "Falta el código de autenticación en el enlace.",
};

export default async function AuthErrorPage({ searchParams }: Props) {
  const { reason } = await searchParams;
  const message = reason ? REASONS[reason] : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-text-main">Error de autenticación</h1>
        <p className="mt-2 text-text-muted">
          Algo salió mal durante la autenticación. Por favor, intenta de nuevo.
        </p>
        {message && (
          <div className="mt-4 mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-4 text-left text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <p className="break-words">{message}</p>
          </div>
        )}
        <Link href="/auth/login" className="mt-6 inline-block">
          <Button className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90">
            Volver al inicio de sesión
          </Button>
        </Link>
      </div>
    </div>
  );
}
