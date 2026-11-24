// Accès propriétaire : un code secret (dont seul le hash est stocké ici) donne Premium pour 1 an.
import crypto from "node:crypto";
import { readJson, limited, signToken } from "./_lib.js";

const OWNER_HASH = process.env.OWNER_CODE_SHA256 || "187c5ed6aa0252cbfad40591758c55df7317dc41d2bc52ce07643dade75b09c6";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (limited(req, 5, 10)) return res.status(429).json({ error: "rate_limited" });
  let body;
  try { body = await readJson(req); } catch { return res.status(400).json({ error: "bad_request" }); }
  const got = crypto.createHash("sha256").update(String(body.code || "")).digest();
  const want = Buffer.from(OWNER_HASH, "hex");
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(403).json({ error: "invalid" });
  const token = signToken({ plan: "premium", sub: "owner", exp: Date.now() + 365 * 24 * 3600 * 1000 });
  return res.status(200).json({ plan: "premium", token });
}
