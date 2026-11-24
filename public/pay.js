// Révizou — abonnements (Lemon Squeezy) et liens légaux.
// Sans configuration de paiement côté serveur, tous les plans restent ouverts (phase de test).
(async () => {
"use strict";
const R = window.Revizou; if (!R) return;
const RANK = { free: 0, pro: 1, premium: 2 };
const NAME = { free: "Gratuit", pro: "Pro", premium: "Premium" };
const $ = (s, r = document) => r.querySelector(s);

const foot = $("footer");
if (foot && !$(".legal-links", foot)) {
  const nav = document.createElement("nav");
  nav.className = "legal-links";
  nav.setAttribute("aria-label", "Informations légales");
  nav.style.cssText = "display:flex;gap:14px;flex-wrap:wrap;width:100%";
  nav.innerHTML = '<a href="/cgu.html">Conditions d\'utilisation</a><a href="/confidentialite.html">Confidentialité</a><a href="/remboursement.html">Remboursement</a>';
  nav.querySelectorAll("a").forEach(a => { a.style.color = "var(--muted)"; });
  foot.appendChild(nav);
}

// Accès propriétaire : https://…/?acces=CODE
const ownerCode = new URLSearchParams(location.search).get("acces");
if (ownerCode) {
  history.replaceState(null, "", location.pathname);
  try {
    const r = await fetch("/api/owner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: ownerCode }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) throw 0;
    R.store.set("revizou-token", j.token);
    R.store.set("revizou-sub", "");
    R.setPlan("premium", true);
    R.toast("Accès Premium activé sur cet appareil.");
  } catch { R.toast("Code d'accès invalide."); }
}

const h = await R.health;
if (!h || !h.payments) return;

function tokenPlan() {
  const t = R.store.get("revizou-token");
  if (!t) return { plan: "free", exp: 0 };
  try {
    const p = JSON.parse(atob(t.split(".")[0].replace(/-/g, "+").replace(/_/g, "/")));
    if (!p.exp || p.exp < Date.now()) return { plan: "free", exp: 0 };
    return { plan: RANK[p.plan] !== undefined ? p.plan : "free", exp: p.exp };
  } catch { return { plan: "free", exp: 0 }; }
}
async function verify(email, order) {
  const r = await fetch("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, order }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw j.error || "upstream";
  R.store.set("revizou-token", j.token);
  R.store.set("revizou-sub", JSON.stringify({ email, order }));
  return j;
}
let paid = tokenPlan().plan;
if (paid === "free" || tokenPlan().exp - Date.now() < 3 * 3600 * 1000) {
  try {
    const saved = JSON.parse(R.store.get("revizou-sub") || "null");
    if (saved) { const j = await verify(saved.email, saved.order); paid = j.plan; }
  } catch (e) { if (e === "inactive" || e === "not_found") { R.store.set("revizou-token", ""); paid = "free"; } }
}
if (RANK[R.getPlan()] > RANK[paid]) R.setPlan(paid, false);

async function checkout(plan, btn) {
  const label = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Ouverture du paiement…"; }
  try {
    const r = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw 0;
    location.href = j.url;
  } catch {
    R.toast("Le paiement n'a pas pu s'ouvrir. Réessaie dans un instant.");
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-pick], .plan-switch button, [data-unlock]");
  if (!el) return;
  const want = el.dataset.pick || el.dataset.plan || el.dataset.unlock;
  if (RANK[want] === undefined || RANK[want] <= RANK[paid]) return;
  e.preventDefault(); e.stopImmediatePropagation();
  checkout(want, el.matches("[data-pick], [data-unlock]") ? el : null);
}, true);

const dlg = document.createElement("dialog");
dlg.id = "subDialog";
dlg.style.cssText = "border:1px solid var(--line);border-radius:18px;padding:0;max-width:min(440px,calc(100% - 32px));background:var(--surface);color:var(--ink);box-shadow:var(--shadow)";
dlg.innerHTML = `<form method="dialog" id="subForm" style="display:grid;gap:12px;padding:22px">
  <h3 style="font-size:1.35rem;font-weight:800" id="subTitle">Activer mon abonnement</h3>
  <p class="meta" id="subText" style="font-size:.92rem">Entre l'e-mail utilisé au paiement et le numéro de commande indiqué dans ton reçu Lemon Squeezy.</p>
  <label style="display:grid;gap:4px;font-weight:700">E-mail
    <input id="subEmail" type="email" required autocomplete="email" style="font:inherit;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink)"></label>
  <label style="display:grid;gap:4px;font-weight:700">Numéro de commande
    <input id="subOrder" inputmode="numeric" required placeholder="ex. 123456" style="font:inherit;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink)"></label>
  <p id="subErr" class="err" hidden></p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end">
    <button type="button" class="btn" id="subCancel">Annuler</button>
    <button type="submit" class="btn primary" id="subGo">Activer</button>
  </div>
</form>`;
document.body.appendChild(dlg);
const ERR = {
  not_found: "Aucune commande ne correspond à cet e-mail et ce numéro. Vérifie ton reçu.",
  inactive: "Cet abonnement n'est plus actif. Tu peux te réabonner dans « Les plans ».",
  rate_limited: "Trop d'essais. Patiente quelques minutes.",
  bad_request: "Remplis l'e-mail et le numéro de commande.",
};
$("#subCancel").onclick = () => dlg.close();
$("#subForm").addEventListener("submit", async e => {
  e.preventDefault();
  const go = $("#subGo"), err = $("#subErr");
  go.disabled = true; go.textContent = "Vérification…"; err.hidden = true;
  try {
    const j = await verify($("#subEmail").value.trim(), $("#subOrder").value.trim());
    paid = j.plan; dlg.close();
    R.setPlan(paid, true);
    R.toast(`Plan ${NAME[paid]} activé. Bonne révision !`);
  } catch (code) {
    err.textContent = ERR[code] || "Vérification impossible pour le moment. Réessaie dans un instant.";
    err.hidden = false;
  } finally { go.disabled = false; go.textContent = "Activer"; }
});
function openSub(thanks) {
  $("#subTitle").textContent = thanks ? "Merci pour ton abonnement !" : "Activer mon abonnement";
  $("#subText").textContent = thanks
    ? "Dernière étape : entre l'e-mail utilisé au paiement et le numéro de commande reçu par e-mail. Ton plan sera activé sur cet appareil."
    : "Entre l'e-mail utilisé au paiement et le numéro de commande indiqué dans ton reçu Lemon Squeezy.";
  try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
  $("#subEmail").focus();
}

const note = $(".plans-note");
if (note) {
  note.innerHTML = 'Paiement sécurisé par Lemon Squeezy. Résiliable à tout moment. <button type="button" class="btn" id="subOpen" style="margin-left:6px;padding:6px 12px">J\'ai déjà un abonnement</button>';
  $("#subOpen").onclick = () => openSub(false);
}
if (new URLSearchParams(location.search).get("paiement") === "ok") {
  history.replaceState(null, "", location.pathname + "#plans");
  openSub(true);
}
})();
