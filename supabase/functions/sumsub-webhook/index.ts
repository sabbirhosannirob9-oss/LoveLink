import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function toHex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function digest(secret: string, body: string, algorithm: string) {
  const hash = algorithm === "HMAC_SHA512_HEX" ? "SHA-512" : algorithm === "HMAC_SHA1_HEX" ? "SHA-1" : "SHA-256";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("SUMSUB_WEBHOOK_SECRET");
  if (!secret) return new Response("Webhook secret missing", { status: 503 });
  const raw = await req.text();
  const signature = req.headers.get("x-payload-digest") ?? "";
  const algorithm = req.headers.get("x-payload-digest-alg") ?? "HMAC_SHA256_HEX";
  if (!signature || !safeEqual(signature.toLowerCase(), (await digest(secret, raw, algorithm)).toLowerCase())) {
    return new Response("Invalid signature", { status: 401 });
  }
  try {
    const event = JSON.parse(raw);
    if (event.testMode === true) return Response.json({ ok: true, test: true });
    if (event.type !== "applicantReviewed" || event.reviewStatus !== "completed") return Response.json({ ok: true, ignored: true });
    const userId = String(event.externalUserId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return new Response("Invalid external user", { status: 400 });
    const answer = event.reviewResult?.reviewAnswer;
    const status = answer === "GREEN" ? "verified" : answer === "RED" ? "rejected" : "review";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: profile, error } = await admin.from("profiles").select("id,gender_locked").eq("id", userId).single();
    if (error || !profile) return new Response("Unknown user", { status: 404 });
    const { data: latest } = await admin.from("face_verifications").select("id")
      .eq("user_id", userId).eq("provider", "sumsub").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (latest?.id) {
      await admin.from("face_verifications").update({
        status, provider_review_answer: answer ?? null, liveness_passed: status === "verified",
        reviewed_at: new Date().toISOString(), failure_reason: status === "rejected" ? "Provider verification rejected" : null,
      }).eq("id", latest.id);
    } else {
      await admin.from("face_verifications").insert({
        user_id: userId, status, provider: "sumsub", provider_applicant_id: userId,
        provider_review_answer: answer ?? null, liveness_passed: status === "verified", reviewed_at: new Date().toISOString(),
      });
    }
    await admin.from("profiles").update({
      verification_status: status,
      verified_at: status === "verified" ? new Date().toISOString() : null,
      gender_locked: status === "verified",
    }).eq("id", userId);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Sumsub webhook processing failed", e);
    return new Response("Webhook processing failed", { status: 500 });
  }
});