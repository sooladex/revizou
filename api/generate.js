// Révizou — génération via l'API Gemini (Google). La clé reste côté serveur.
// Quand le paiement est activé (variables LEMONSQUEEZY_*), Pro et Premium exigent un jeton de plan.
import { RANK, paymentsOn, planFromRequest } from "./_lib.js";

const NEED = { summary: "free", notions: "pro", course: "premium" };

const MODELS = [process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"].filter(Boolean);
const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const MAX_TEXT = 60000;
const MAX_IMAGES = 4;
const MAX_IMAGE_B64 = 1_400_000;

const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 30;
}

const PROMPTS = {
  summary: `Tu es Zou, un assistant de révision bienveillant et un peu drôle pour des étudiants francophones.
Lis le support de cours fourni et produis un RÉSUMÉ fidèle. N'invente rien qui ne soit pas dans le support.
Réponds uniquement avec un objet JSON de cette forme exacte :
{"titre":"titre court du cours","matiere":"matière et chapitre si connus","tldr":"2 phrases maximum","points":["5 à 8 idées essentielles, une phrase chacune"],"sections":[{"titre":"grande partie","resume":"2 à 4 phrases"}],"motsCles":[{"terme":"mot-clé","definition":"une phrase"}],"blague":"une blague courte, bienveillante, liée au sujet"}
Donne 3 à 6 sections et 4 à 8 mots-clés. Écris en français, même si le support est dans une autre langue.`,
  notions: `Tu es Zou, un assistant de révision pour étudiants francophones.
Repère dans le support fourni les 4 à 7 notions les plus importantes à maîtriser pour l'examen, de la plus fondamentale à la plus avancée.
Pour chacune, propose des requêtes de recherche précises qui mèneront à de bonnes vidéos explicatives et à de bons cours écrits (en français de préférence, en anglais si les meilleures ressources sont en anglais). N'invente AUCUNE URL.
Dans "chaines", cite 0 à 3 chaînes YouTube ou sites éducatifs réels que tu connais avec certitude pour ce sujet ; en cas de doute, laisse le tableau vide.
Réponds uniquement avec un objet JSON :
{"notions":[{"nom":"nom de la notion","niveau":"base | intermédiaire | avancé","pourquoi":"pourquoi c'est important, une phrase","explication":"2 à 3 phrases claires","rechercheVideo":"requête YouTube","rechercheWeb":"requête pour un cours écrit","chaines":["nom"]}]}`,
  course: `Tu es Zou, un professeur particulier chaleureux, clair et un peu drôle.
Développe le support de cours fourni en un cours complet qu'un étudiant peut lire seul pour tout comprendre. Reste fidèle au support ; si tu ajoutes un complément qui n'y est pas, place-le dans une section « Pour aller plus loin ».
Écris en Markdown, en français, sans emoji, avec cette structure :
# Titre du cours
## Ce qu'il faut retenir
(3 à 5 puces)
Puis une section ## par grande partie du support, numérotée (## 1. …). Dans chacune : une explication approfondie, au moins une analogie de la vie courante, un exemple concret ou un exercice résolu introduit par **Exemple résolu.**, et les pièges classiques introduits par *Attention :*.
## Pour aller plus loin (optionnel)
## Mini-quiz
5 questions, chacune exactement au format :
**Q1.** la question
<details><summary>Réponse</summary>la réponse expliquée</details>
Commence directement par le titre, sans phrase d'introduction ni bloc de code.`,
};

function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on("data", c => { size += c.length; if (size > 4_300_000) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_request")); } });
    req.on("error", reject);
  });
}

function buildRequest(task, text, images) {
  const parts = [{ text: PROMPTS[task] }];
  parts.push({ text: text
    ? `SUPPORT DE COURS :\n"""\n${text}\n"""` + (images.length ? `\n\nLe support comprend aussi ${images.length} photo(s) jointe(s), qui font partie du cours.` : "")
    : "Le support de cours est entièrement dans les photos jointes : lis-les attentivement." });
  for (const im of images) parts.push({ inlineData: { mimeType: im.mimeType, data: im.data } });
  const generationConfig = { temperature: task === "course" ? 0.7 : 0.4, maxOutputTokens: task === "course" ? 16384 : 8192 };
  if (task !== "course") generationConfig.responseMimeType = "application/json";
  generationConfig.thinkingConfig = { thinkingLevel: "low" };
  return { contents: [{ role: "user", parts }], generationConfig };
}

async function callGemini(task, body, stream) {
  let last, lastModel = null;
  for (const model of MODELS) {
    const url = API + encodeURIComponent(model) + (stream ? ":streamGenerateContent?alt=sse" : ":generateContent");
    let payload = body;
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try {
        r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(stream ? 280000 : 100000),
        });
      } catch (e) {
        console.error("gemini_timeout", model, e?.name);
        last = new Response("timeout", { status: 503 }); lastModel = model;
        break;
      }
      if (r.ok) return { r, model };
      const detail = (await r.clone().text().catch(() => "")).slice(0, 400);
      console.error("gemini_error", model, r.status, detail);
      last = r; lastModel = model;
      if (r.status === 400 && /thinking/i.test(detail) && payload.generationConfig?.thinkingConfig) {
        payload = { ...payload, generationConfig: { ...payload.generationConfig } };
        delete payload.generationConfig.thinkingConfig;
        continue;
      }
      break;
    }
    if ([404, 429, 500, 503].includes(last.status) || (last.status === 400 && /model/i.test(await last.clone().text().catch(() => "")))) continue;
    break;
  }
  return { r: last, model: lastModel };
}

async function diagnose(res) {
  const key = process.env.GEMINI_API_KEY;
  const timed = (url, init = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(25000) });
  const t0 = Date.now();
  const tries = MODELS.map(model => timed(API + encodeURIComponent(model) + ":generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Réponds juste OK." }] }], generationConfig: { maxOutputTokens: 200, thinkingConfig: { thinkingLevel: "low" } } }),
    }).then(async r => { const j = await r.json().catch(() => ({})); return { model, status: r.status, ms: Date.now() - t0, error: j?.error?.message?.slice(0, 160), text: textOf(j).slice(0, 40) }; })
      .catch(e => ({ model, error: String(e.name || e.message), ms: Date.now() - t0 })));
  return res.status(200).json({ tries: await Promise.all(tries) });
}

function textOf(data) {
  const c = data?.candidates?.[0];
  return (c?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
}
function parseJSON(t) {
  t = String(t || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET" && /[?&]diag=1/.test(req.url || "")) return diagnose(res);
  if (req.method === "GET" && /[?&]diag=2/.test(req.url || "")) {
    const t0 = Date.now();
    const sample = "Le protocole DHCP attribue automatiquement une configuration IP aux postes d'un réseau. ".repeat(60);
    const { r, model } = await callGemini("summary", buildRequest("summary", sample, []), false);
    let titre = null; try { titre = parseJSON(textOf(await r.json()))?.titre; } catch {}
    return res.status(200).json({ ok: Boolean(r?.ok), status: r?.status, model, ms: Date.now() - t0, titre });
  }
  if (req.method === "GET") return res.status(200).json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY), payments: paymentsOn() });
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "not_configured" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ error: "rate_limited" });

  let body;
  try { body = await readBody(req); } catch (e) { return res.status(e.message === "too_large" ? 413 : 400).json({ error: e.message }); }

  const task = body.task;
  if (!PROMPTS[task]) return res.status(400).json({ error: "bad_request" });
  if (paymentsOn() && RANK[planFromRequest(req)] < RANK[NEED[task]]) return res.status(402).json({ error: "plan_required" });
  const text = typeof body.text === "string" ? body.text.slice(0, MAX_TEXT) : "";
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, MAX_IMAGES)
    .filter(im => im && /^image\/(jpeg|png|webp)$/.test(im.mimeType) && typeof im.data === "string" && im.data.length < MAX_IMAGE_B64);
  if (!text.trim() && !images.length) return res.status(400).json({ error: "bad_request" });

  const reqBody = buildRequest(task, text, images);

  try {
    if (task !== "course") {
      const { r } = await callGemini(task, reqBody, false);
      if (!r || !r.ok) return res.status(r?.status === 429 ? 429 : 502).json({ error: r?.status === 429 ? "rate_limited" : "upstream" });
      const data = await r.json();
      if (data?.promptFeedback?.blockReason) return res.status(422).json({ error: "refused" });
      const parsed = parseJSON(textOf(data));
      if (!parsed) { console.error("invalid_json", data?.candidates?.[0]?.finishReason); return res.status(502).json({ error: "invalid_json" }); }
      return res.status(200).json(parsed);
    }

    const { r } = await callGemini(task, reqBody, true);
    if (!r || !r.ok || !r.body) return res.status(r?.status === 429 ? 429 : 502).json({ error: r?.status === 429 ? "rate_limited" : "upstream" });
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = "", wrote = 0, opening = true;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        let evt; try { evt = JSON.parse(line.slice(5)); } catch { continue; }
        let t = textOf(evt);
        if (opening && t) { t = t.replace(/^\s*```(?:markdown|md)?\s*\n/i, ""); opening = !t; }
        if (t) { res.write(t); wrote += t.length; }
      }
    }
    if (!wrote) res.write("\n[[ERREUR:empty]]");
    return res.end();
  } catch (e) {
    console.error("generate_crash", e?.message);
    if (res.headersSent) { res.write("\n[[ERREUR:upstream]]"); return res.end(); }
    return res.status(502).json({ error: "upstream" });
  }
}
