// Crée une page de paiement Lemon Squeezy pour le plan demandé.
import { lsConfig, paymentsOn, ls, readJson, limited } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return diagnose(req, res);
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!paymentsOn()) return res.status(503).json({ error: "payments_off" });
  if (limited(req, 20, 10)) return res.status(429).json({ error: "rate_limited" });

  let body;
  try { body = await readJson(req); } catch { return res.status(400).json({ error: "bad_request" }); }
  const c = lsConfig();
  const variant = body.plan === "premium" ? c.premium : body.plan === "pro" ? c.pro : null;
  if (!variant) return res.status(400).json({ error: "bad_request" });

  const origin = "https://" + (req.headers["x-forwarded-host"] || req.headers.host);
  const email = typeof body.email === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) ? body.email : undefined;

  try {
    const out = await ls("/checkouts", {
      method: "POST",
      body: JSON.stringify({
        data: {
          type: "checkouts",
          attributes: {
            product_options: { redirect_url: origin + "/?paiement=ok" },
            checkout_data: { ...(email ? { email } : {}), custom: { plan: body.plan } },
            ...(c.test ? { test_mode: true } : {}),
          },
          relationships: {
            store: { data: { type: "stores", id: String(c.store) } },
            variant: { data: { type: "variants", id: String(variant) } },
          },
        },
      }),
    });
    const url = out?.data?.attributes?.url;
    if (!url) return res.status(502).json({ error: "upstream" });
    return res.status(200).json({ url });
  } catch (e) {
    console.error("checkout_failed", e.status, JSON.stringify(e.body?.errors || e.message));
    return res.status(502).json({ error: "upstream", detail: e.body?.errors?.[0]?.detail || e.message });
  }
}

// Diagnostic sans secret : la clé, le store et les variantes sont-ils reconnus ?
async function diagnose(req, res) {
  if (!paymentsOn()) return res.status(200).json({ payments: false });
  if (limited(req, 10, 10)) return res.status(429).json({ error: "rate_limited" });
  const c = lsConfig();
  const probe = async path => {
    try { const r = await ls(path); return { ok: true, test_mode: r?.data?.attributes?.test_mode, status: r?.data?.attributes?.status }; }
    catch (e) { return { ok: false, http: e.status, detail: e.body?.errors?.[0]?.detail }; }
  };
  return res.status(200).json({
    test_mode_env: c.test,
    key: await probe("/users/me"),
    store: await probe("/stores/" + encodeURIComponent(c.store)),
    pro: await probe("/variants/" + encodeURIComponent(c.pro)),
    premium: await probe("/variants/" + encodeURIComponent(c.premium)),
  });
}
