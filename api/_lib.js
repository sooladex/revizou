// Outils partagés : Lemon Squeezy + jetons de plan signés.
import crypto from "node:crypto";

export const RANK = { free: 0, pro: 1, premium: 2 };

export function lsConfig() {
  const e = process.env;
  const id = v => String(v || "").replace(/[^0-9]/g, "");
  return {
    key: String(e.LEMONSQUEEZY_API_KEY || "").trim(),
    store: id(e.LEMONSQUEEZY_STORE_ID),
    pro: id(e.LEMONSQUEEZY_VARIANT_PRO),
    premium: id(e.LEMONSQUEEZY_VARIANT_PREMIUM),
    test: String(e.LEMONSQUEEZY_TEST_MODE || "").trim() === "1",
  };
}
export function paymentsOn() {
  const c = lsConfig();
  return Boolean(c.key && c.store && c.pro && c.premium);
}

export async function ls(path, init = {}) {
  const r = await fetch("https://api.lemonsqueezy.com/v1" + path, {
    ...init,
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: "Bearer " + lsConfig().key,
      ...(init.headers || {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error("ls_" + r.status); err.status = r.status; err.body = body; throw err; }
  return body;
}

function secret() {
  return process.env.TOKEN_SECRET || crypto.createHash("sha256").update("revizou:" + lsConfig().key).digest("hex");
}
const b64 = s => Buffer.from(s).toString("base64url");
export function signToken(payload) {
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return body + "." + sig;
}
export function readToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!p.exp || p.exp < Date.now()) return null;
    return p;
  } catch { return null; }
}
export function planFromRequest(req) {
  const h = String(req.headers.authorization || "");
  const p = readToken(h.startsWith("Bearer ") ? h.slice(7) : "");
  return p && RANK[p.plan] !== undefined ? p.plan : "free";
}

export async function readJson(req, max = 20000) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on("data", c => { size += c.length; if (size > max) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_request")); } });
    req.on("error", reject);
  });
}

const hits = new Map();
export function limited(req, max, minutes) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  const key = max + ":" + ip, now = Date.now(), win = minutes * 60 * 1000;
  const arr = (hits.get(key) || []).filter(t => now - t < win);
  arr.push(now); hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}
