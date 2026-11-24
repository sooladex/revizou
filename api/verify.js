// Active un abonnement : e-mail + numéro de commande -> jeton de plan signé (24 h).
import { lsConfig, paymentsOn, ls, readJson, limited, signToken } from "./_lib.js";

const VALID = new Set(["active", "on_trial", "past_due"]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!paymentsOn()) return res.status(503).json({ error: "payments_off" });
  if (limited(req, 15, 10)) return res.status(429).json({ error: "rate_limited" });

  let body;
  try { body = await readJson(req); } catch { return res.status(400).json({ error: "bad_request" }); }
  const email = String(body.email || "").trim().toLowerCase();
  const orderNumber = String(body.order || "").replace(/[^0-9]/g, "");
  if (!email.includes("@") || !orderNumber) return res.status(400).json({ error: "bad_request" });

  const c = lsConfig();
  try {
    const orders = await ls(`/orders?filter[store_id]=${encodeURIComponent(c.store)}&filter[order_number]=${orderNumber}`);
    const order = (orders.data || []).find(o => String(o.attributes?.user_email || "").toLowerCase() === email);
    if (!order) return res.status(404).json({ error: "not_found" });

    const subs = await ls(`/subscriptions?filter[store_id]=${encodeURIComponent(c.store)}&filter[order_id]=${encodeURIComponent(order.id)}`);
    const now = Date.now();
    let plan = "free", until = null;
    for (const s of subs.data || []) {
      const a = s.attributes || {};
      const ok = VALID.has(a.status) || (a.status === "cancelled" && a.ends_at && Date.parse(a.ends_at) > now);
      if (!ok) continue;
      const p = String(a.variant_id) === String(c.premium) ? "premium" : String(a.variant_id) === String(c.pro) ? "pro" : null;
      if (p === "premium" || (p === "pro" && plan === "free")) { plan = p; until = a.ends_at || a.renews_at || null; }
    }
    if (plan === "free") return res.status(404).json({ error: "inactive" });

    const token = signToken({ plan, sub: order.id, exp: now + 24 * 3600 * 1000 });
    return res.status(200).json({ plan, token, until });
  } catch {
    return res.status(502).json({ error: "upstream" });
  }
}
