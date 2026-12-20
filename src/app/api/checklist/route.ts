// =====================================================================
// GET /api/checklist?opportunityId=<uuid>
// Devuelve la checklist del usuario autenticado para una oportunidad.
// Seguridad: id validado, sesión obligatoria, filtro por user_id (y RLS),
// límite de peticiones. Es GET de solo lectura: no necesita anti-CSRF.
// =====================================================================
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validations/actions";
import { applyRateLimit } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  const opportunityId = req.nextUrl.searchParams.get("opportunityId");
  if (!opportunityId) return NextResponse.json({ error: "Missing opportunityId" }, { status: 400 });
  if (!uuidSchema.safeParse(opportunityId).success) {
    return NextResponse.json({ error: "Invalid opportunityId" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await applyRateLimit(`checklist:${user.id}`);
  if (limited) return limited;

  const { data } = await supabase
    .from("checklists")
    .select("items")
    .eq("user_id", user.id)
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  return NextResponse.json(data || { items: null }, {
    // Datos privados: que ningún caché intermedio los guarde
    headers: { "Cache-Control": "private, no-store" },
  });
}
