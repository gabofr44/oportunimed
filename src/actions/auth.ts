"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { authSchema, type AuthInput } from "@/lib/validations/opportunity";
import { authIpLimiter, getClientIp, loginLimiter } from "@/lib/rate-limit";

// Nota de seguridad: las contraseñas NUNCA se guardan en esta app. Se
// envían a Supabase Auth (por HTTPS), que las almacena con bcrypt.

/**
 * Límite de intentos por correo (5/min) y por IP (20/min). El de IP frena
 * ataques que prueban una contraseña común contra muchos correos.
 */
async function checkLoginRateLimit(email: string) {
  const ip = await getClientIp();
  const [byEmail, byIp] = await Promise.all([
    loginLimiter.limit(email.toLowerCase()),
    authIpLimiter.limit(ip),
  ]);
  if (!byEmail.success || !byIp.success) {
    console.warn("[seguridad] demasiados intentos de login/registro");
    throw new Error("Demasiados intentos. Espera un minuto e intenta de nuevo.");
  }
}

/**
 * Traduce errores de Supabase Auth a mensajes seguros. No se devuelven
 * mensajes crudos que permitan saber si un correo ya está registrado
 * (enumeración de usuarios) ni detalles internos.
 */
function safeAuthMessage(error: { code?: string; message: string }, mode: "signin" | "signup"): string {
  switch (error.code) {
    case "email_not_confirmed":
      return "Confirma tu correo antes de iniciar sesión (revisa tu bandeja de entrada).";
    case "weak_password":
      return "La contraseña es demasiado débil. Usa al menos 8 caracteres combinando letras, números y símbolos.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Demasiados intentos. Espera unos minutos e intenta de nuevo.";
    default:
      return mode === "signin"
        ? "Correo o contraseña incorrectos."
        : "No se pudo completar el registro. Verifica tus datos e intenta de nuevo.";
  }
}

export async function signUp(
  input: AuthInput
): Promise<{ error?: Record<string, string[]>; success?: boolean }> {
  const parsed = authSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  try {
    await checkLoginRateLimit(parsed.data.email);
  } catch (e) {
    return { error: { auth: [(e as Error).message] } };
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/auth/callback`,
    },
  });

  if (error) {
    return { error: { auth: [safeAuthMessage(error, "signup")] } };
  }

  return { success: true };
}

export async function signIn(
  input: AuthInput
): Promise<{ error?: Record<string, string[]>; success?: boolean }> {
  const parsed = authSchema.safeParse(input);

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  try {
    await checkLoginRateLimit(parsed.data.email);
  } catch (e) {
    return { error: { auth: [(e as Error).message] } };
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: { auth: [safeAuthMessage(error, "signin")] } };
  }

  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/auth/login");
}

export async function getCurrentUser() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*, educational_level, educational_field")
    .eq("id", user.id)
    .single();

  return { ...user, profile };
}
