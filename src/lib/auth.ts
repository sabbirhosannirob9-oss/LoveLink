import type { AuthError, Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type AuthResult = { user: User | null; session: Session | null; error: AuthError | Error | null };

export async function signUp(email: string, password: string, nickname: string): Promise<AuthResult> {
  if (!supabase) return { user: null, session: null, error: new Error("Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY environment variables.") };
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { nickname: nickname.trim() } } });
  return { user: data.user, session: data.session, error };
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { user: null, session: null, error: new Error("Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY environment variables.") };
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return { user: data.user, session: data.session, error };
}

export async function signOut(): Promise<{ error: AuthError | null }> {
  if (!supabase) return { error: null };
  return supabase.auth.signOut();
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}
