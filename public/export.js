// Révizou — export des résultats en PDF (pdfmake) et Word (docx), réservé aux plans Pro et Premium.
// Les bibliothèques sont servies depuis /vendor et chargées seulement au premier clic.
(() => {
"use strict";
const R = window.Revizou; if (!R) return;
const $ = (s, r = document) => r.querySelector(s);
const RANK = { free: 0, pro: 1, premium: 2 };
const NEED = { summary: "free", notions: "pro", course: "premium" };
const SITE = "revizou.sooladex.com";
const COLORS = { ink: "#18233A", muted: "#566476", teal: "#167F70", tealSoft: "#D2EEE8", sun: "#FFF2C9", berry: "#E8466C", line: "#D3DDD0" };

/* ---------- Barre d'export ---------- */
const results = $(".card.results");
if (!results) return;
const css = document.createElement("style");
css.textContent = `
.export-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 22px;border-top:1px solid var(--line);background:var(--surface-2)}
.export-bar .lbl{font-weight:800;font-family:var(--f-display);margin-right:auto;display:flex;align-items:center;gap:8px}
.export-bar .btn{padding:8px 14px;border-radius:12px;font-size:.92rem}
.export-bar .btn svg{width:16px;height:16px}
.export-bar .btn[disabled]{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
.export-bar .badge{font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:999px;font-weight:800;font-family:var(--f-body)}
.export-bar .hint{flex-basis:100%;font-size:.8rem;color:var(--muted);margin:0}`;
document.head.appendChild(css);

const ICON_DL = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0L4.8 6.8M8 10l3.2-3.2M2.5 12.5v1h11v-1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_LOCK = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="2" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
const bar = document.createElement("div");
bar.className = "export-bar";
bar.innerHTML = `<span class="lbl">Télécharger mes fiches <span class="badge pro">Pro</span></span>
  <button class="btn" type="button" data-export="pdf">${ICON_DL}PDF</button>
  <button class="btn" type="button" data-export="docx">${ICON_DL}Word</button>
  <p class="hint" id="exportHint"></p>`;
results.appendChild(bar);
const hint = $("#exportHint", bar);

function included() {
  const plan = R.getPlan(), res = R.getResults(), st = R.getStatus();
  return Object.keys(NEED).filter(p => RANK[plan] >= RANK[NEED[p]] && res[p] && !(st[p] === "loading" || st[p] === "streaming"));
}
function busy() { const st = R.getStatus(); return Object.values(st).some(s => s === "loading" || s === "streaming"); }

let working = false;
function refresh() {
  const plan = R.getPlan(), paid = RANK[plan] >= 1, parts = included();
  bar.querySelectorAll("[data-export]").forEach(b => {
    const kind = b.dataset.export === "pdf" ? "PDF" : "Word";
    if (!paid) { b.dataset.unlock = "pro"; b.disabled = false; b.innerHTML = `${ICON_LOCK}${kind}`; b.title = "Disponible avec Pro et Premium"; }
    else { delete b.dataset.unlock; b.disabled = working || busy() || !parts.length; b.innerHTML = `${ICON_DL}${kind}`; b.title = ""; }
  });
  if (!paid) hint.textContent = "Avec Pro ou Premium, tu télécharges ton résumé, tes notions et ton cours en PDF ou en Word.";
  else if (busy()) hint.textContent = "Zou termine encore la génération. Le téléchargement sera prêt juste après.";
  else if (!parts.length) hint.textContent = "Lance une génération pour pouvoir télécharger tes fiches.";
  else {
    const names = { summary: "le résumé", notions: "les notions et liens", course: "le cours développé" };
    const list = parts.map(p => names[p]);
    hint.textContent = "Le fichier contiendra " + (list.length > 1 ? list.slice(0, -1).join(", ") + " et " + list.at(-1) : list[0]) + (R.isExample() ? " (exemple)." : ".");
  }
}
document.addEventListener("revizou:update", refresh);
refresh();

bar.addEventListener("click", async e => {
  const b = e.target.closest("[data-export]"); if (!b) return;
  if (RANK[R.getPlan()] < 1) { R.setPlan("pro", true); return; } // pay.js intercepte avant si le paiement est actif
  if (b.disabled) return;
  working = true; refresh();
  const old = b.innerHTML; b.textContent = "Préparation…";
  try {
    const doc = buildModel();
    if (b.dataset.export === "pdf") await toPdf(doc); else await toDocx(doc);
    R.toast(b.dataset.export === "pdf" ? "PDF téléchargé" : "Document Word téléchargé");
  } catch (err) {
    console.error("[export]", err);
    R.toast("Le téléchargement a échoué. Réessaie dans un instant.");
  } finally { working = false; b.innerHTML = old; refresh(); }
});

/* ---------- Chargement des bibliothèques ---------- */
const loaded = {};
function loadScript(src) {
  return loaded[src] ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res;
    s.onerror = () => { delete loaded[src]; rej(new Error("load " + src)); };
    document.head.appendChild(s);
  });
}

/* ---------- Modèle commun ----------
   bloc : {t:"title"|"subtitle"|"h1"|"h2"|"h3"|"p"|"callout"|"quote"|"muted"|"list"|"table"|"code"|"hr"|"break", runs, items, rows, text}
   run  : {text, b, i, code, link} */
const decoder = document.createElement("textarea");
const unesc = s => { decoder.innerHTML = String(s ?? ""); return decoder.value; };
const R_ = (text, o = {}) => ({ text: String(text ?? ""), ...o });

function inlineRuns(tokens, f = {}) {
  const out = [];
  for (const t of tokens || []) {
    switch (t.type) {
      case "strong": out.push(...inlineRuns(t.tokens, { ...f, b: true })); break;
      case "em": out.push(...inlineRuns(t.tokens, { ...f, i: true })); break;
      case "del": out.push(...inlineRuns(t.tokens, f)); break;
      case "codespan": out.push(R_(unesc(t.text), { ...f, code: true })); break;
      case "link": out.push(...inlineRuns(t.tokens, { ...f, link: t.href })); break;
      case "br": out.push(R_("\n", f)); break;
      case "html": { const txt = unesc(t.text.replace(/<[^>]*>/g, "")); if (txt) out.push(R_(txt, f)); break; }
      case "image": out.push(R_(unesc(t.text || ""), f)); break;
      default:
        if (t.tokens) out.push(...inlineRuns(t.tokens, f));
        else out.push(R_(unesc(t.text ?? t.raw ?? ""), f));
    }
  }
  return out;
}
const inlineMd = s => window.marked ? inlineRuns(marked.Lexer.lexInline(String(s))) : [R_(s)];

function blocksFromTokens(tokens, out) {
  for (const t of tokens || []) {
    switch (t.type) {
      case "heading": out.push({ t: t.depth <= 1 ? "h1" : t.depth === 2 ? "h2" : "h3", runs: inlineRuns(t.tokens) }); break;
      case "paragraph": case "text": out.push({ t: "p", runs: inlineRuns(t.tokens || [{ type: "text", text: t.text }]) }); break;
      case "blockquote": { const inner = []; blocksFromTokens(t.tokens, inner); inner.forEach(x => { if (x.t === "p") x.t = "quote"; out.push(x); }); break; }
      case "list": out.push(listBlock(t)); break;
      case "code": out.push({ t: "code", text: t.text }); break;
      case "hr": out.push({ t: "hr" }); break;
      case "table": out.push({ t: "table", rows: [t.header.map(c => inlineRuns(c.tokens)), ...t.rows.map(r => r.map(c => inlineRuns(c.tokens)))] }); break;
      case "html": { const txt = unesc(t.text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()); if (txt) out.push({ t: "p", runs: [R_(txt)] }); break; }
      case "space": break;
      default: if (t.text) out.push({ t: "p", runs: [R_(unesc(t.text))] });
    }
  }
}
function listBlock(t) {
  return { t: "list", ordered: !!t.ordered, start: Number(t.start) || 1, items: t.items.map(it => {
    const runs = [], children = [];
    for (const sub of it.tokens || []) {
      if (sub.type === "list") children.push(listBlock(sub));
      else if (sub.type === "text" || sub.type === "paragraph") { if (runs.length) runs.push(R_("\n")); runs.push(...inlineRuns(sub.tokens || [{ type: "text", text: sub.text }])); }
      else blocksFromTokens([sub], children);
    }
    return { runs, children };
  }) };
}

function buildModel() {
  const res = R.getResults(), parts = included(), arr = v => Array.isArray(v) ? v : [];
  const s = res.summary || {};
  const title = String(s.titre || (res.course || "").match(/^#\s+(.+)$/m)?.[1] || "Mes fiches de révision").replace(/[*_`]/g, "");
  const blocks = [{ t: "title", runs: [R_(title)] }];
  if (s.matiere) blocks.push({ t: "subtitle", runs: [R_(s.matiere)] });
  blocks.push({ t: "muted", runs: [R_(`Fiches générées avec Révizou le ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}${R.isExample() ? " · exemple" : ""}. Contenu produit par IA : vérifie les points importants dans ton support.`)] });
  let first = true;
  const section = name => { if (!first) blocks.push({ t: "break" }); first = false; blocks.push({ t: "h1", runs: [R_(name)] }); };

  if (parts.includes("summary")) {
    section("Résumé");
    if (s.tldr) blocks.push({ t: "callout", runs: [R_("En deux phrases : ", { b: true }), R_(s.tldr)] });
    if (arr(s.points).length) { blocks.push({ t: "h2", runs: [R_("L'essentiel")] }); blocks.push({ t: "list", ordered: true, start: 1, items: arr(s.points).map(p => ({ runs: [R_(p)], children: [] })) }); }
    if (arr(s.sections).length) {
      blocks.push({ t: "h2", runs: [R_("Partie par partie")] });
      arr(s.sections).forEach(x => { blocks.push({ t: "h3", runs: [R_(x.titre)] }); blocks.push({ t: "p", runs: [R_(x.resume)] }); });
    }
    if (arr(s.motsCles).length) {
      blocks.push({ t: "h2", runs: [R_("Mots-clés")] });
      blocks.push({ t: "table", rows: [[[R_("Terme")], [R_("Définition")]], ...arr(s.motsCles).map(k => [[R_(k.terme, { b: true })], [R_(k.definition)]])] });
    }
    if (s.blague) blocks.push({ t: "muted", runs: [R_("Le mot de Zou : ", { b: true }), R_(s.blague, { i: true })] });
  }

  if (parts.includes("notions")) {
    section("Notions importantes, vidéos et liens");
    const yt = q => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
    arr(res.notions).forEach(n => {
      const group = { t: "group", blocks: [] };
      blocks.push(group);
      const blocksOf = group.blocks;
      const name = String(n.nom || ""), qv = String(n.rechercheVideo || name), qw = String(n.rechercheWeb || name);
      blocksOf.push({ t: "h2", runs: [R_(name), R_(`  · ${n.niveau || "base"}`, { i: true })] });
      if (n.pourquoi) blocksOf.push({ t: "callout", runs: [R_("Pourquoi c'est important : ", { b: true }), R_(n.pourquoi)] });
      if (n.explication) blocksOf.push({ t: "p", runs: [R_(n.explication)] });
      const items = [
        [R_("Vidéos : ", { b: true }), R_(qv, { link: yt(qv) })],
        [R_("Wikipédia : ", { b: true }), R_(name, { link: "https://fr.wikipedia.org/w/index.php?search=" + encodeURIComponent(name) })],
        [R_("Khan Academy : ", { b: true }), R_(name, { link: "https://fr.khanacademy.org/search?page_search_query=" + encodeURIComponent(name) })],
        [R_("Cours écrits : ", { b: true }), R_(qw, { link: "https://www.google.com/search?q=" + encodeURIComponent(qw) })],
      ];
      const ch = arr(n.chaines).filter(Boolean).slice(0, 3);
      if (ch.length) items.push([R_("À regarder aussi : ", { b: true }), ...ch.flatMap((c, i) => [...(i ? [R_(" · ")] : []), R_(c, { link: yt(c + " " + name) })])]);
      blocksOf.push({ t: "list", ordered: false, items: items.map(runs => ({ runs, children: [] })) });
    });
  }

  if (parts.includes("course")) {
    section("Cours développé");
    const answers = [];
    let md = String(res.course || "").replace(/^#\s+.+\n?/, ""); // le titre est déjà en tête du document
    md = md.replace(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi, (_, sum, body) => {
      answers.push(body.trim()); return `\n\n*${sum.replace(/<[^>]*>/g, "").trim() || "Réponse"} n°${answers.length} : voir le corrigé en fin de document.*\n\n`;
    });
    if (window.marked) blocksFromTokens(marked.lexer(md), blocks);
    else md.split(/\n{2,}/).forEach(p => blocks.push({ t: "p", runs: [R_(p)] }));
    if (answers.length) {
      blocks.push({ t: "break" });
      blocks.push({ t: "h1", runs: [R_("Corrigé du mini-quiz")] });
      blocks.push({ t: "list", ordered: true, start: 1, items: answers.map(a => ({ runs: inlineMd(a), children: [] })) });
    }
  }
  return { title, blocks, file: "revizou-" + (title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "fiches") };
}

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- PDF ---------- */
async function toPdf(doc) {
  await loadScript("/vendor/pdfmake.min.js");
  await loadScript("/vendor/vfs_fonts.js");
  const runs = rs => rs.map(r => {
    const o = { text: r.text };
    if (r.b) o.bold = true; if (r.i) o.italics = true;
    if (r.code) { o.background = "#E7EEE4"; o.fontSize = 10; }
    if (r.link) { o.link = r.link; o.color = COLORS.teal; o.decoration = "underline"; }
    return o;
  });
  const box = (content, fill, color) => ({ table: { widths: ["*"], body: [[{ ...content, fillColor: fill, color, margin: [10, 8, 10, 8] }]] }, layout: "noBorders", margin: [0, 4, 0, 10] });
  const conv = (b, inGroup) => {
    switch (b.t) {
      case "title": return { text: runs(b.runs), style: "title" };
      case "subtitle": return { text: runs(b.runs), style: "subtitle" };
      case "h1": return { text: runs(b.runs), style: "h1" };
      case "h2": return { text: runs(b.runs), style: "h2", ...(inGroup ? {} : { headlineLevel: 2 }) };
      case "h3": return { text: runs(b.runs), style: "h3", ...(inGroup ? {} : { headlineLevel: 3 }) };
      case "group": return { stack: b.blocks.map(x => conv(x, true)).filter(Boolean), unbreakable: true };
      case "p": return { text: runs(b.runs), margin: [0, 0, 0, 8] };
      case "muted": return { text: runs(b.runs), color: COLORS.muted, fontSize: 9.5, margin: [0, 4, 0, 10] };
      case "callout": return box({ text: runs(b.runs) }, COLORS.sun);
      case "quote": return box({ text: runs(b.runs) }, COLORS.tealSoft);
      case "code": return box({ text: b.text, fontSize: 9.5, preserveLeadingSpaces: true }, "#E7EEE4");
      case "hr": return { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.8, lineColor: COLORS.line }], margin: [0, 6, 0, 10] };
      case "break": return { pageBreakMarker: true };
      case "list": {
        const items = b.items.map(it => it.children.length ? { stack: [{ text: runs(it.runs) }, ...it.children.map(c => conv(c, inGroup))] } : { text: runs(it.runs) });
        return b.ordered ? { ol: items, start: b.start, margin: [0, 0, 0, 10] } : { ul: items, margin: [0, 0, 0, 10] };
      }
      case "table": return {
        table: { headerRows: 1, widths: b.rows[0].length === 2 ? ["30%", "*"] : b.rows[0].map(() => "*"),
          body: b.rows.map((row, i) => row.map(c => ({ text: runs(c), bold: i === 0, fillColor: i === 0 ? COLORS.tealSoft : null, margin: [4, 3, 4, 3] }))) },
        layout: { hLineColor: () => COLORS.line, vLineColor: () => COLORS.line, hLineWidth: () => 0.6, vLineWidth: () => 0.6 }, margin: [0, 2, 0, 12] };
    }
    return null;
  };
  const content = [];
  let breakNext = false;
  for (const node of doc.blocks.map(b => conv(b, false)).filter(Boolean)) {
    if (node.pageBreakMarker) { breakNext = true; continue; }
    if (breakNext) { node.pageBreak = "before"; breakNext = false; }
    content.push(node);
  }
  const def = {
    info: { title: doc.title, author: "Révizou", creator: SITE },
    pageSize: "A4", pageMargins: [40, 48, 40, 52],
    defaultStyle: { fontSize: 11, lineHeight: 1.25, color: COLORS.ink },
    styles: {
      title: { fontSize: 24, bold: true, margin: [0, 0, 0, 4] },
      subtitle: { fontSize: 13, bold: true, color: COLORS.teal, margin: [0, 0, 0, 2] },
      h1: { fontSize: 18, bold: true, color: COLORS.teal, margin: [0, 6, 0, 10] },
      h2: { fontSize: 14, bold: true, margin: [0, 12, 0, 6] },
      h3: { fontSize: 12, bold: true, margin: [0, 8, 0, 4] },
    },
    // un titre ne reste jamais seul en bas de page (les nœuds du pied de page, placés plus haut dans la liste, sont ignorés)
    pageBreakBefore: (node, after) => Boolean(node.headlineLevel) && !after.some(n => n.startPosition.top > node.startPosition.top),
    footer: (page, count) => ({ columns: [
      { text: "Révizou · " + SITE, color: COLORS.muted, fontSize: 8.5 },
      { text: `${page} / ${count}`, alignment: "right", color: COLORS.muted, fontSize: 8.5 },
    ], margin: [40, 18, 40, 0] }),
    content,
  };
  const blob = await new Promise((res, rej) => { try { pdfMake.createPdf(def).getBlob(res); } catch (e) { rej(e); } });
  save(blob, doc.file + ".pdf");
}

/* ---------- Word ---------- */
async function toDocx(doc) {
  await loadScript("/vendor/docx.min.js");
  const D = window.docx;
  const hex = c => c.replace("#", "");
  const runs = rs => rs.flatMap(r => {
    const parts = String(r.text).split("\n");
    const mk = (text, br) => new D.TextRun({ text, bold: r.b, italics: r.i, break: br ? 1 : 0,
      font: r.code ? "Consolas" : undefined, shading: r.code ? { type: D.ShadingType.CLEAR, fill: "E7EEE4", color: "auto" } : undefined,
      style: r.link ? "Hyperlink" : undefined });
    const trs = parts.map((p, i) => mk(p, i > 0));
    return r.link ? [new D.ExternalHyperlink({ link: r.link, children: trs })] : trs;
  });
  let listId = 0;
  const out = [];
  const shaded = (b, fill) => new D.Paragraph({ children: runs(b.runs), shading: { type: D.ShadingType.CLEAR, fill, color: "auto" },
    border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: fill === hex(COLORS.sun) ? "FFC93C" : hex(COLORS.teal), space: 8 } },
    spacing: { before: 80, after: 160 }, indent: { left: 160, right: 160 } });
  const conv = (b, level = 0) => {
    switch (b.t) {
      case "group": b.blocks.forEach(x => conv(x, level)); break;
      case "title": out.push(new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: runs(b.runs) })); break;
      case "subtitle": out.push(new D.Paragraph({ style: "Subtitle", children: runs(b.runs) })); break;
      case "h1": out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: runs(b.runs) })); break;
      case "h2": out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: runs(b.runs) })); break;
      case "h3": out.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_3, children: runs(b.runs) })); break;
      case "p": out.push(new D.Paragraph({ children: runs(b.runs) })); break;
      case "muted": out.push(new D.Paragraph({ style: "Muted", children: runs(b.runs) })); break;
      case "callout": out.push(shaded(b, hex(COLORS.sun))); break;
      case "quote": out.push(shaded(b, hex(COLORS.tealSoft))); break;
      case "code": out.push(new D.Paragraph({ children: runs([{ text: b.text, code: true }]), spacing: { after: 160 } })); break;
      case "hr": out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: hex(COLORS.line), space: 1 } } })); break;
      case "break": out.push(new D.Paragraph({ children: [new D.PageBreak()] })); break;
      case "list": {
        const inst = ++listId;
        b.items.forEach(it => {
          out.push(new D.Paragraph({ children: runs(it.runs), spacing: { after: 60 },
            ...(b.ordered ? { numbering: { reference: "num", level: Math.min(level, 2), instance: inst } } : { bullet: { level: Math.min(level, 2) } }) }));
          it.children.forEach(c => conv(c, level + 1));
        });
        out.push(new D.Paragraph({ spacing: { after: 60 }, children: [] }));
        break;
      }
      case "table": {
        const two = b.rows[0].length === 2;
        out.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: b.rows.map((row, i) => new D.TableRow({ tableHeader: i === 0, children: row.map((c, j) => new D.TableCell({
            width: two ? { size: j === 0 ? 30 : 70, type: D.WidthType.PERCENTAGE } : undefined,
            shading: i === 0 ? { type: D.ShadingType.CLEAR, fill: hex(COLORS.tealSoft), color: "auto" } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new D.Paragraph({ children: runs(i === 0 ? c.map(r => ({ ...r, b: true })) : c) })] })) })) }));
        out.push(new D.Paragraph({ children: [] }));
        break;
      }
    }
  };
  doc.blocks.forEach(b => conv(b));
  const ink = hex(COLORS.ink), teal = hex(COLORS.teal), muted = hex(COLORS.muted);
  const file = new D.Document({
    creator: "Révizou", title: doc.title, description: "Fiches de révision générées avec Révizou",
    styles: {
      default: { document: { run: { font: "Calibri", size: 22, color: ink }, paragraph: { spacing: { after: 120, line: 288 } } } },
      paragraphStyles: [
        { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { size: 48, bold: true, color: ink }, paragraph: { spacing: { after: 80 } } },
        { id: "Subtitle", name: "Subtitle", basedOn: "Normal", next: "Normal", run: { size: 26, bold: true, color: teal }, paragraph: { spacing: { after: 60 } } },
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 34, bold: true, color: teal }, paragraph: { spacing: { before: 120, after: 200 }, keepNext: true } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 28, bold: true, color: ink }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: 24, bold: true, color: ink }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true } },
        { id: "Muted", name: "Muted", basedOn: "Normal", next: "Normal", run: { size: 19, color: muted }, paragraph: { spacing: { before: 60, after: 200 } } },
      ],
      characterStyles: [{ id: "Hyperlink", name: "Hyperlink", basedOn: "DefaultParagraphFont", run: { color: teal, underline: { type: D.UnderlineType.SINGLE } } }],
    },
    numbering: { config: [{ reference: "num", levels: [0, 1, 2].map(l => ({ level: l, format: [D.LevelFormat.DECIMAL, D.LevelFormat.LOWER_LETTER, D.LevelFormat.LOWER_ROMAN][l],
      text: `%${l + 1}.`, alignment: D.AlignmentType.START, style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } } })) }] },
    sections: [{
      properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } },
      footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [
        new D.TextRun({ text: "Révizou · " + SITE + "   ·   page ", size: 17, color: muted }),
        new D.TextRun({ children: [D.PageNumber.CURRENT], size: 17, color: muted }),
      ] })] }) },
      children: out,
    }],
  });
  save(await D.Packer.toBlob(file), doc.file + ".docx");
}
})();
