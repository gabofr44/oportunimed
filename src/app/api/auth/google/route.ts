import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyRateLimit, getRequestIp } from "@/lib/api-utils";
import { authIpLimiter } from "@/lib/rate-limit";

// Inicia el login con Google. Límite por IP para evitar abuso.
export async function GET(req: NextRequest) {
  const limited = await applyRateLimit(getRequestIp(req), authIpLimiter);
  if (limited) return limited;

  const supabase = await createClient();

  const { data } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/auth/callback`,
    },
  });

  if (data.url) {
    return NextResponse.redirect(data.url);
  }

  return NextResponse.redirect(
    `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/auth/error`
  );
}
