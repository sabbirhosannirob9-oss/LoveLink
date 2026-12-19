import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return Response.json({ error: "Sign in required" }, { status: 401, headers: cors });
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return Response.json({ error: "Invalid session" }, { status: 401, headers: cors });

    const appToken = Deno.env.get("SUMSUB_APP_TOKEN");
    const secret = Deno.env.get("SUMSUB_SECRET_KEY");
    const level = Deno.env.get("SUMSUB_LEVEL_NAME");
    if (!appToken || !secret || !level) return Response.json({ error: "Verification provider is not configured. Add Sumsub secrets to Supabase Edge Function secrets." }, { status: 503, headers: cors });

    const admin = createClient(url, service);
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id,gender,gender_locked,adult_confirmed,verification_status,sumsub_applicant_id")
      .eq("id", user.id).single();
    if (profileError || !profile) throw new Error("Profile not found");
    if (!profile.adult_confirmed) throw new Error("Confirm that you are 18 or older first.");
    if (!profile.gender) throw new Error("Choose your gender before verification.");
    if (profile.gender_locked) throw new Error("Your gender is already locked.");
    if (profile.verification_status === "verified") return Response.json({ verified: true }, { headers: cors });

    const body = JSON.stringify({ userId: user.id, levelName: level, ttlInSecs: 600 });
    const path = "/resources/accessTokens/sdk";
    const ts = Math.floor(Date.now() / 1000).toString();
    const signature = await sign(secret, ts + "POST" + path + body);
    const providerResponse = await fetch("https://api.sumsub.com" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-App-Token": appToken, "X-App-Access-Ts": ts, "X-App-Access-Sig": signature },
      body,
    });
    const result = await providerResponse.json();
    if (!providerResponse.ok) {
      console.error("Sumsub token error", providerResponse.status, result);
      throw new Error("Could not start identity verification. Check Sumsub credentials and level configuration.");
    }
    await admin.from("face_verifications").insert({
      user_id: user.id, status: "pending", provider: "sumsub",
      provider_applicant_id: user.id, attempt_number: 1,
    });
    await admin.from("profiles").update({ verification_status: "pending", sumsub_applicant_id: user.id }).eq("id", user.id);
    return Response.json({ token: result.token, userId: user.id }, { headers: cors });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Verification could not start" }, { status: 400, headers: cors });
  }
});