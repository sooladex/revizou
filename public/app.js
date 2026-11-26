(() => {
"use strict";
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = {
  get(k){ try { return localStorage.getItem(k); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch {} }
};

function zouSVG(){
  return `<path class="body" d="M60 14c28 0 48 20 48 50 0 28-20 46-48 46S12 92 12 64c0-30 20-50 48-50z"/>
  <path class="cap" d="M28 26l32-13 32 13-32 13z"/><rect class="cap" x="45" y="27" width="30" height="10" rx="3"/>
  <path class="tassel" d="M88 26v14"/><circle cx="88" cy="42" r="3" fill="var(--berry)"/>
  <ellipse class="cheek" cx="31" cy="76" rx="7" ry="4"/><ellipse class="cheek" cx="89" cy="76" rx="7" ry="4"/>
  <circle class="eye-w" cx="45" cy="62" r="11"/><circle class="eye-w" cx="75" cy="62" r="11"/>
  <circle class="pupil" cx="45" cy="62" r="5.5"/><circle class="pupil" cx="75" cy="62" r="5.5"/>
  <path class="mouth" d="M49 84q11 9 22 0"/>`;
}
$$("svg.zou").forEach(s => s.innerHTML = zouSVG());
addEventListener("pointermove", e => {
  $$("svg.zou").forEach(svg => {
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    $$(".pupil", svg).forEach((p, i) => {
      const cx = r.left + r.width*(i ? .625 : .375), cy = r.top + r.height*.52;
      const a = Math.atan2(e.clientY-cy, e.clientX-cx), d = Math.min(4.5, Math.hypot(e.clientX-cx, e.clientY-cy)/40);
      p.style.transform = `translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px)`;
    });
  });
});
function zouMood(mood){
  $$("svg.zou").forEach(s => {
    s.classList.remove("thinking","happy");
    if (mood) { void s.getBoundingClientRect(); s.classList.add(mood); }
  });
}

const scene = $("#scene"), stack = $("#stack");
if (!reduced) {
  addEventListener("pointermove", e => {
    const r = scene.getBoundingClientRect();
    const x = (e.clientX - (r.left + r.width/2)) / innerWidth, y = (e.clientY - (r.top + r.height/2)) / innerHeight;
    stack.style.transform = `rotateY(${x*18}deg) rotateX(${-y*14}deg)`;
  });
}

const intro = $("#intro");
let introClosed = false, introRAF = 0, renderer = null;
function closeIntro(){
  if (introClosed) return; introClosed = true;
  intro.classList.add("gone");
  setTimeout(() => { cancelAnimationFrame(introRAF); try { renderer && renderer.dispose(); } catch {} intro.remove(); }, 950);
}
$("#introSkip").onclick = closeIntro;
$("#introEnter").onclick = closeIntro;
addEventListener("keydown", e => { if (!introClosed && (e.key === "Escape" || e.key === "Enter")) closeIntro(); });

function pageTexture(kind, i){
  const c = document.createElement("canvas"); c.width = 256; c.height = 320;
  const g = c.getContext("2d");
  const bg = ["#FFF9E8","#FFC93C","#FF8FA8","#7FD9C8","#FFFFFF","#C9B8FF"][kind];
  g.fillStyle = bg; g.fillRect(0,0,256,320);
  if (kind === 0 || kind === 4) {
    g.strokeStyle = "rgba(60,120,200,.25)"; g.lineWidth = 2;
    for (let y = 60; y < 320; y += 22) { g.beginPath(); g.moveTo(0,y); g.lineTo(256,y); g.stroke(); }
    g.strokeStyle = "rgba(232,70,108,.45)"; g.beginPath(); g.moveTo(34,0); g.lineTo(34,320); g.stroke();
  }
  const words = ["Résumé","Notion","Quiz","OSI","∫ f(x)dx","E = mc²","TCP/IP","Chapitre 3","À revoir !","Définition","Exemple","π ≈ 3,14","H₂O","Q.C.M.","Partiel"];
  g.fillStyle = "#18233A"; g.font = "bold 30px 'Bricolage Grotesque', sans-serif";
  g.fillText(words[i % words.length], 46, 48);
  g.strokeStyle = "rgba(24,35,58,.55)"; g.lineWidth = 3; g.lineCap = "round";
  for (let k = 0; k < 7; k++) {
    const y = 84 + k*28; let x = 46; g.beginPath(); g.moveTo(x,y);
    const len = 80 + Math.random()*120;
    while (x < 46+len) { x += 8; g.lineTo(x, y + Math.sin(x*.3+k)*3); }
    g.stroke();
  }
  if (Math.random() < .5) { g.fillStyle = "rgba(255,201,60,.55)"; g.fillRect(42, 118, 140, 18); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

function runIntro(){
  if (reduced || !window.THREE) { closeIntro(); return; }
  let ok = true;
  try { renderer = new THREE.WebGLRenderer({ canvas: $("#intro3d"), antialias: true }); } catch { ok = false; }
  if (!ok) { intro.classList.add("reveal"); setTimeout(closeIntro, 2600); return; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const sceneG = new THREE.Scene();
  sceneG.background = new THREE.Color("#0E1522");
  sceneG.fog = new THREE.Fog("#0E1522", 6, 34);
  const cam = new THREE.PerspectiveCamera(58, 1, .1, 100);
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); };
  size(); addEventListener("resize", size);

  const texes = Array.from({length: 18}, (_, i) => pageTexture(i % 6, i));
  const geo = new THREE.PlaneGeometry(1.6, 2);
  const pages = [];
  const N = innerWidth < 600 ? 70 : 110;
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texes[i % texes.length], side: THREE.DoubleSide, transparent: true }));
    const a = Math.random()*Math.PI*2, rad = 2.2 + Math.random()*4.5, z = -Math.random()*70;
    m.userData = { a, rad, z, spin: (Math.random()-.5)*1.2, wob: Math.random()*6, sp: .15 + Math.random()*.35 };
    m.rotation.set(Math.random()*.8, Math.random()*Math.PI, Math.random()*Math.PI);
    sceneG.add(m); pages.push(m);
  }
  const book = new THREE.Group();
  const coverMat = new THREE.MeshBasicMaterial({ color: "#FFC93C" });
  const pageMat = new THREE.MeshBasicMaterial({ color: "#FFF9E8" });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(3, 4, .25), coverMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.85, .4), pageMat); b2.position.z = -.25;
  book.add(b1, b2); book.position.set(0, 0, -78); sceneG.add(book);

  let mx = 0, my = 0;
  addEventListener("pointermove", e => { mx = e.clientX/innerWidth - .5; my = e.clientY/innerHeight - .5; });
  const t0 = performance.now(), DUR = 5200;
  let revealed = false;
  const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
  function frame(now){
    const t = (now - t0) / 1000, p = Math.min(1, (now - t0) / DUR), e = ease(p);
    cam.position.z = 10 - e*80;
    cam.position.x += (mx*1.6 - cam.position.x) * .05;
    cam.position.y += (-my*1.2 - cam.position.y) * .05;
    cam.rotation.z = Math.sin(t*.6)*.06 + e*.3;
    cam.lookAt(cam.position.x*.4, cam.position.y*.4, cam.position.z - 10);
    for (const m of pages) {
      const u = m.userData, a = u.a + t*u.sp;
      m.position.set(Math.cos(a)*u.rad, Math.sin(a)*u.rad + Math.sin(t+u.wob)*.3, u.z);
      m.rotation.y += u.spin*.012; m.rotation.x += u.spin*.006;
    }
    book.rotation.y = t*.9; book.rotation.x = Math.sin(t)*.2;
    const s = 1 + Math.max(0, p - .7)*2.4; book.scale.setScalar(s);
    if (!revealed && p > .55) { revealed = true; intro.classList.add("reveal"); }
    renderer.render(sceneG, cam);
    if (!introClosed) introRAF = requestAnimationFrame(frame);
  }
  introRAF = requestAnimationFrame(frame);
  setTimeout(closeIntro, 8500);
}
runIntro();

const RANK = { free: 0, pro: 1, premium: 2 };
const PLAN_NAME = { free: "Gratuit", pro: "Pro", premium: "Premium" };
const TAB_NEED = { summary: "free", notions: "pro", course: "premium" };
let plan = store.get("revizou-plan");
if (!RANK.hasOwnProperty(plan)) plan = "free";

function setPlan(p, announce){
  plan = p; store.set("revizou-plan", p);
  $$(".plan-switch button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.plan === p)));
  $$(".plan").forEach(el => el.classList.toggle("current", el.dataset.plan === p));
  $$("[data-pick]").forEach(b => {
    const r = RANK[b.dataset.pick];
    b.textContent = b.dataset.pick === p ? "Ton plan actuel" : (r < RANK[p] ? `Revenir en ${PLAN_NAME[b.dataset.pick]}` : `Passer en ${PLAN_NAME[b.dataset.pick]}`);
    b.disabled = b.dataset.pick === p;
  });
  $("#planLine").textContent = `Plan actuel : ${PLAN_NAME[p]}`;
  updateTabs(); render();
  if (announce) {
    toast(`Plan ${PLAN_NAME[p]} activé`);
    if (RANK[p] > 0) { burst(); zouMood("happy"); }
  }
}
$$(".plan-switch button").forEach(b => b.onclick = () => setPlan(b.dataset.plan, true));
$$("[data-pick]").forEach(b => b.onclick = () => { setPlan(b.dataset.pick, true); $("#atelier").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); });

const EXAMPLE_SRC = `Chapitre 2 — Le modèle OSI

Le modèle OSI (Open Systems Interconnection), publié par l'ISO en 1984, décrit la communication entre deux machines en 7 couches : physique, liaison de données, réseau, transport, session, présentation et application.

Chaque couche rend un service à la couche supérieure et utilise les services de la couche inférieure. À l'émission, les données descendent les couches : chaque couche ajoute son en-tête (encapsulation). À la réception, elles remontent et chaque couche retire l'en-tête qui la concerne (désencapsulation).

Les unités de données (PDU) changent de nom : bits (couche 1), trames (couche 2), paquets (couche 3), segments (couche 4).

La couche 2 utilise les adresses MAC pour communiquer sur un même réseau local ; la couche 3 utilise les adresses IP et assure le routage entre réseaux. La couche 4 gère le transport de bout en bout : TCP est fiable et orienté connexion (accusés de réception, retransmission), UDP est plus léger et sans connexion.

En pratique, Internet repose sur le modèle TCP/IP en 4 couches, qui regroupe les couches 5, 6 et 7 d'OSI dans une seule couche Application.`;

const EXAMPLE = {
  summary: {
    titre: "Le modèle OSI",
    matiere: "Réseaux informatiques · Chapitre 2",
    tldr: "Le modèle OSI découpe la communication réseau en 7 couches qui ont chacune un rôle précis. Les données descendent les couches en gagnant des en-têtes, puis les remontent chez le destinataire.",
    points: [
      "OSI est un modèle de référence de l'ISO (1984) en 7 couches.",
      "Chaque couche sert la couche du dessus et s'appuie sur celle du dessous.",
      "À l'envoi, chaque couche ajoute un en-tête : c'est l'encapsulation.",
      "Les PDU changent de nom : bits, trames, paquets, segments.",
      "MAC sert au réseau local (couche 2), IP au routage entre réseaux (couche 3).",
      "TCP est fiable et orienté connexion, UDP est léger et sans connexion.",
      "Internet utilise en pratique le modèle TCP/IP en 4 couches."
    ],
    sections: [
      { titre: "Les 7 couches", resume: "Physique, liaison, réseau, transport, session, présentation, application. Chaque couche a une responsabilité unique, du signal électrique jusqu'au logiciel." },
      { titre: "Encapsulation et désencapsulation", resume: "En descendant, les données reçoivent un en-tête par couche. En remontant chez le destinataire, chaque couche lit et retire le sien." },
      { titre: "Adressage et transport", resume: "Les adresses MAC identifient une carte réseau sur le LAN, les adresses IP permettent le routage. TCP garantit la livraison, UDP privilégie la vitesse." },
      { titre: "OSI face à TCP/IP", resume: "TCP/IP fusionne les couches session, présentation et application. OSI reste le modèle de référence pour raisonner et diagnostiquer." }
    ],
    motsCles: [
      { terme: "PDU", definition: "Unité de données propre à une couche : bit, trame, paquet ou segment." },
      { terme: "Encapsulation", definition: "Ajout d'un en-tête par chaque couche lors de l'envoi des données." },
      { terme: "Adresse MAC", definition: "Identifiant physique d'une interface réseau, utilisé en couche 2." },
      { terme: "Adresse IP", definition: "Adresse logique utilisée en couche 3 pour router entre réseaux." },
      { terme: "TCP", definition: "Protocole de transport fiable, avec connexion et accusés de réception." },
      { terme: "UDP", definition: "Protocole de transport sans connexion, plus rapide mais sans garantie." }
    ],
    blague: "Pourquoi le modèle OSI ne se dispute jamais ? Parce que chaque couche reste à sa place."
  },
  notions: [
    { nom: "Les 7 couches du modèle OSI", niveau: "base", pourquoi: "C'est la carte mentale de tout le module réseau.", explication: "Chaque couche résout un problème : transmettre des bits, livrer une trame au voisin, router un paquet, fiabiliser l'échange, jusqu'à l'application. Retiens l'ordre avec un moyen mnémotechnique.", rechercheVideo: "modèle OSI 7 couches expliqué simplement", rechercheWeb: "modèle OSI 7 couches cours", chaines: ["Cookie connecté"] },
    { nom: "Encapsulation", niveau: "base", pourquoi: "Sans elle, impossible de comprendre ce qui circule vraiment sur le câble.", explication: "Chaque couche emballe les données de la couche du dessus avec son propre en-tête, comme des poupées russes. Le destinataire défait les emballages un par un.", rechercheVideo: "encapsulation désencapsulation réseau animation", rechercheWeb: "encapsulation modèle OSI PDU", chaines: [] },
    { nom: "Adresse MAC et adresse IP", niveau: "intermédiaire", pourquoi: "Question d'examen classique : qui sert à quoi, et à quelle couche.", explication: "La MAC est gravée dans la carte réseau et sert pour le saut local. L'IP est logique et permet de traverser plusieurs réseaux. ARP fait le lien entre les deux.", rechercheVideo: "différence adresse MAC adresse IP ARP", rechercheWeb: "adresse MAC vs adresse IP couche 2 couche 3", chaines: [] },
    { nom: "TCP contre UDP", niveau: "intermédiaire", pourquoi: "Il faut savoir justifier le choix du protocole selon l'usage.", explication: "TCP établit une connexion (three-way handshake), numérote et renvoie ce qui est perdu. UDP envoie sans vérifier : idéal pour le streaming ou les jeux où la vitesse compte plus que la perfection.", rechercheVideo: "TCP vs UDP explication three way handshake", rechercheWeb: "TCP UDP différences cours", chaines: [] },
    { nom: "Modèle TCP/IP", niveau: "avancé", pourquoi: "C'est le modèle réellement utilisé par Internet.", explication: "Il regroupe les couches 5 à 7 d'OSI en une couche Application et fusionne souvent physique et liaison. Savoir passer d'un modèle à l'autre est très demandé.", rechercheVideo: "modèle TCP/IP vs modèle OSI comparaison", rechercheWeb: "correspondance modèle OSI TCP/IP", chaines: [] }
  ],
  course: `# Le modèle OSI, raconté simplement

## Ce qu'il faut retenir
- OSI découpe la communication en **7 couches**, chacune avec un seul métier.
- Les données **descendent** les couches chez l'émetteur et **remontent** chez le récepteur.
- Dans la vraie vie, Internet parle **TCP/IP**, mais on raisonne avec OSI.

## 1. Pourquoi découper en couches ?
Imagine l'envoi d'un colis. Toi, tu écris la lettre. Le service postal s'occupe de l'adresse, le centre de tri choisit l'itinéraire, et le camion roule. Personne n'a besoin de connaître le travail des autres. Le modèle OSI applique la même idée au réseau : chaque couche a un rôle précis et ne parle qu'avec ses voisines.

> L'intérêt : on peut remplacer le Wi-Fi par de la fibre sans réécrire ton navigateur.

## 2. L'encapsulation, ou les poupées russes
Quand tu envoies un message, la couche transport ajoute un en-tête (ports, numéros de séquence) : on obtient un **segment**. La couche réseau ajoute les adresses IP : c'est un **paquet**. La couche liaison ajoute les adresses MAC : c'est une **trame**. Enfin, la couche physique transforme tout en **bits**.

*Attention :* on confond souvent paquet et trame. Retiens : paquet = IP = couche 3, trame = MAC = couche 2.

## 3. TCP ou UDP ?
TCP, c'est la lettre recommandée : il ouvre une connexion, numérote chaque segment et renvoie ce qui se perd. UDP, c'est la carte postale : rapide, mais sans garantie.

**Exemple résolu.** Pour un appel vidéo, on choisit UDP : une image perdue n'a plus d'intérêt une seconde plus tard, mieux vaut passer à la suivante. Pour télécharger un fichier, on choisit TCP : un seul octet manquant et le fichier est corrompu.

## Pour aller plus loin
Le protocole **ARP** fait le pont entre couche 3 et couche 2 : il trouve l'adresse MAC qui correspond à une adresse IP sur le réseau local.

## Mini-quiz
**Q1.** Comment s'appelle la PDU de la couche 3 ?
<details><summary>Réponse</summary>Le paquet. Il contient les adresses IP source et destination.</details>

**Q2.** Quelle couche gère les adresses MAC ?
<details><summary>Réponse</summary>La couche 2, liaison de données.</details>

**Q3.** TCP ou UDP pour un appel vidéo ? Pourquoi ?
<details><summary>Réponse</summary>UDP : la rapidité compte plus que la livraison parfaite de chaque image.</details>

**Q4.** Combien de couches dans le modèle TCP/IP ?
<details><summary>Réponse</summary>Quatre : accès réseau, Internet, transport, application.</details>

**Q5.** Que fait le destinataire avec chaque en-tête ?
<details><summary>Réponse</summary>Chaque couche lit l'en-tête qui la concerne puis le retire avant de passer les données à la couche du dessus : c'est la désencapsulation.</details>`
};

let results = { summary: EXAMPLE.summary, notions: EXAMPLE.notions, course: EXAMPLE.course };
let isExample = true;
let status = { summary: "idle", notions: "idle", course: "idle" };
let errors = {};
let activeTab = "summary";
let images = [];
let docs = [];
let courseCtl = null;
const srcEl = $("#src");
srcEl.value = EXAMPLE_SRC;

function updateCount(){
  const n = srcEl.value.length + docs.reduce((a,d) => a + d.text.length, 0);
  $("#countLine").textContent = `${n.toLocaleString("fr-FR")} caractère${n > 1 ? "s" : ""}${images.length ? ` · ${images.length} photo${images.length > 1 ? "s" : ""}` : ""}${n > 60000 ? " · seuls les 60 000 premiers seront lus" : ""}`;
}
srcEl.addEventListener("input", updateCount);
$("#clearBtn").onclick = () => { srcEl.value = ""; docs = []; images = []; encodedCache = null; renderChips(); updateCount(); srcEl.focus(); };

let pdfReady = null;
function loadScript(src){ return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function ensurePdf(){
  if (!pdfReady) pdfReady = loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js")
    .then(() => loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"));
  return pdfReady;
}
async function pdfText(file){
  await ensurePdf();
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = "";
  for (let i = 1; i <= Math.min(pdf.numPages, 80); i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    out += tc.items.map(it => it.str + (it.hasEOL ? "\n" : " ")).join("") + "\n\n";
    if (out.length > 80000) break;
  }
  return out.trim();
}
async function addFiles(list){
  for (const f of list) {
    const name = f.name || "fichier";
    try {
      if (/^image\//.test(f.type)) { images.push(f); }
      else if (f.type === "application/pdf" || /\.pdf$/i.test(name)) {
        toast(`Lecture de ${name}…`);
        const t = await pdfText(f);
        if (!t) { toast(`${name} ne contient pas de texte lisible. Essaie une photo des pages.`); continue; }
        docs.push({ name, text: t });
      } else {
        docs.push({ name, text: await f.text() });
      }
      if (isExample && srcEl.value === EXAMPLE_SRC) srcEl.value = "";
    } catch {
      toast(`Impossible de lire ${name}. Colle plutôt le texte.`);
    }
  }
  encodedCache = null; renderChips(); updateCount();
}
function renderChips(){
  const box = $("#chips"); box.innerHTML = "";
  [...docs.map((d,i) => ({ label: d.name, kind: "doc", i })), ...images.map((f,i) => ({ label: f.name || `photo ${i+1}`, kind: "img", i }))].forEach(it => {
    const c = document.createElement("span"); c.className = "chip";
    c.innerHTML = `<span>${esc(it.label)}</span><button aria-label="Retirer ${esc(it.label)}">×</button>`;
    c.querySelector("button").onclick = () => { (it.kind === "doc" ? docs : images).splice(it.i, 1); encodedCache = null; renderChips(); updateCount(); };
    box.appendChild(c);
  });
}
$("#fileIn").addEventListener("change", e => { addFiles([...e.target.files]); e.target.value = ""; });
const drop = $("#drop");
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles([...(e.dataTransfer?.files || [])]));

const MAINT = "La génération est en maintenance pour quelques minutes. L'exemple sur le modèle OSI reste consultable.";
const health = fetch("/api/generate", { method: "GET" }).then(r => r.json()).catch(() => ({ ok: false }));
health.then(h => { if (!h.configured) showAiNote(MAINT); });
function showAiNote(t){ const n = $("#aiNote"); n.textContent = t; n.hidden = false; }

const ERR = {
  rate_limited: "Zou a besoin d'une pause : trop de demandes d'un coup. Réessaie dans une minute.",
  too_large: "Le support est trop long ou les photos trop lourdes. Garde un chapitre à la fois.",
  refused: "Le contenu n'a pas pu être traité. Vérifie le texte collé.",
  invalid_json: "La réponse est arrivée dans un format inattendu. Clique sur Réessayer.",
  empty: "Zou n'a rien trouvé à dire. Le support contient-il bien du texte ?",
  not_configured: "La génération est en maintenance. Réessaie un peu plus tard.",
  bad_request: "Ajoute du texte ou une photo de ton cours avant de lancer.",
  plan_required: "Cette partie demande un plan supérieur. Active-le dans « Les plans » plus bas.",
};
const errCopy = c => ERR[c] || "Petit souci de connexion. Clique sur Réessayer.";
const permanent = c => c === "not_configured";

function sourceText(){
  let text = srcEl.value.trim();
  docs.forEach(d => { text += `\n\n--- ${d.name} ---\n${d.text}`; });
  return text.trim().slice(0, 60000);
}
async function encodeImages(){
  const out = [];
  for (const f of images.slice(0, 4)) {
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width*k); c.height = Math.round(bmp.height*k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      out.push({ mimeType: "image/jpeg", data: c.toDataURL("image/jpeg", .82).split(",")[1] });
    } catch { throw { code: "too_large" }; }
  }
  return out;
}
let encodedCache = null;
async function payload(task){
  if (!encodedCache) encodedCache = encodeImages();
  return { task, text: sourceText(), images: await encodedCache };
}
async function api(task, signal){
  const headers = { "Content-Type": "application/json" };
  const tok = store.get("revizou-token"); if (tok) headers.Authorization = "Bearer " + tok;
  const r = await fetch("/api/generate", { method: "POST", headers, body: JSON.stringify(await payload(task)), signal });
  if (!r.ok) { let c = r.status === 413 ? "too_large" : "upstream"; try { c = (await r.json()).error || c; } catch {} throw { code: c }; }
  return r;
}

async function runPart(part){
  status[part] = "loading"; errors[part] = null; updateTabs(); if (activeTab === part) render();
  try {
    if (part === "course") {
      courseCtl = new AbortController();
      results.course = "";
      const r = await api("course", courseCtl.signal);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let pending = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        results.course += dec.decode(value, { stream: true });
        if (status.course !== "streaming") { status.course = "streaming"; updateTabs(); }
        if (activeTab === "course" && !pending) { pending = true; requestAnimationFrame(() => {
          pending = false; if (activeTab !== "course") return;
          const art = $("#courseArticle");
          if (art && $("#stopBtn")) art.innerHTML = md(results.course); else render();
        }); }
      }
      const marker = results.course.lastIndexOf("\n[[ERREUR:");
      if (marker >= 0) { const code = results.course.slice(marker + 10).replace(/\]\][\s\S]*$/, ""); results.course = results.course.slice(0, marker); throw { code, text: results.course }; }
      if (!results.course.trim()) throw { code: "empty" };
    } else {
      const r = await api(part);
      const data = await r.json();
      if (part === "summary") {
        if (!data || typeof data !== "object" || (!data.titre && !data.points)) throw { code: "invalid_json" };
        results.summary = data;
      } else {
        const list = Array.isArray(data?.notions) ? data.notions : (Array.isArray(data) ? data : null);
        if (!list || !list.length) throw { code: "invalid_json" };
        results.notions = list;
      }
    }
    status[part] = "done";
  } catch (e) {
    const code = e?.name === "AbortError" ? "cancelled" : (e?.code || "upstream");
    if (code === "cancelled") { status[part] = results[part] ? "done" : "idle"; }
    else {
      status[part] = "error"; errors[part] = code;
      if (part === "course" && e?.text) results.course = e.text;
      if (permanent(code)) showAiNote(errCopy(code));
    }
  } finally {
    if (part === "course") courseCtl = null;
    updateTabs(); if (activeTab === part) render();
    checkAllDone();
  }
}
function checkAllDone(){
  const parts = Object.keys(TAB_NEED).filter(p => RANK[plan] >= RANK[TAB_NEED[p]]);
  if (parts.some(p => status[p] === "loading" || status[p] === "streaming")) return;
  setBusy(false);
  if (parts.every(p => status[p] === "done")) { zouMood("happy"); burst(); toast("C'est prêt. Bonne révision !"); }
  else zouMood(null);
}
function setBusy(b){ const g = $("#goBtn"); g.disabled = b; g.textContent = b ? "Zou travaille…" : (isExample ? "Résumer mon cours" : "Relancer sur ce support"); }

$("#goBtn").onclick = async () => {
  if (!srcEl.value.trim() && !docs.length && !images.length) { toast("Colle d'abord ton cours ou ajoute un fichier."); srcEl.focus(); return; }
  setBusy(true);
  const h = await health;
  if (!h.configured) { setBusy(false); showAiNote(MAINT); return; }
  encodedCache = null;
  if (courseCtl) courseCtl.abort();
  isExample = false;
  results = { summary: null, notions: null, course: null };
  status = { summary: "idle", notions: "idle", course: "idle" };
  zouMood("thinking");
  selectTab("summary");
  runPart("summary");
  if (RANK[plan] >= 1) runPart("notions");
  if (RANK[plan] >= 2) runPart("course");
  render();
};

function updateTabs(){
  $$(".tab").forEach(t => {
    const part = t.dataset.tab, locked = RANK[plan] < RANK[TAB_NEED[part]];
    t.querySelector(".lock")?.remove(); t.querySelector(".dot")?.remove();
    if (locked) t.insertAdjacentHTML("beforeend", `<svg class="lock" viewBox="0 0 16 16" aria-label="verrouillé"><rect x="3" y="7" width="10" height="7" rx="2" fill="currentColor"/><path d="M5 7V5a3 3 0 016 0v2" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>`);
    else if (status[part] === "loading" || status[part] === "streaming") t.insertAdjacentHTML("beforeend", `<span class="dot" aria-label="en cours"></span>`);
  });  document.dispatchEvent(new CustomEvent("revizou:update"));
}
function selectTab(name){
  activeTab = name;
  $$(".tab").forEach(t => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
  render();
}
$$(".tab").forEach(t => t.onclick = () => selectTab(t.dataset.tab));
$(".tabs").addEventListener("keydown", e => {
  if (!["ArrowRight","ArrowLeft"].includes(e.key)) return;
  const tabs = $$(".tab"), i = tabs.findIndex(t => t.dataset.tab === activeTab);
  const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
  selectTab(n.dataset.tab); n.focus();
});

const QUIPS = ["Je surligne au fluo…","Je range les idées par couleur…","Je cherche la phrase que le prof adore…","Je fais des poupées russes avec tes notions…","Je relis pour ne rien oublier…","Je prépare des questions pièges (gentilles)…"];
let quipTimer = 0;
function thinkingView(){
  clearInterval(quipTimer);
  const id = "q" + Math.random().toString(36).slice(2);
  setTimeout(() => {
    let i = Math.floor(Math.random()*QUIPS.length);
    quipTimer = setInterval(() => { const el = document.getElementById(id); if (!el) { clearInterval(quipTimer); return; } i = (i+1) % QUIPS.length; el.textContent = QUIPS[i]; }, 2400);
  }, 0);
  return `<div class="thinking"><svg class="zou thinking" viewBox="0 0 120 120">${zouSVG()}</svg><p id="${id}">${QUIPS[Math.floor(Math.random()*QUIPS.length)]}</p><div class="skels"><div class="skel"></div><div class="skel" style="width:85%"></div><div class="skel" style="width:65%"></div></div></div>`;
}
const exampleFlag = () => isExample ? `<div class="example-flag">Exemple · cours sur le modèle OSI</div>` : "";

function lockedView(part){
  const need = TAB_NEED[part];
  const copy = need === "pro"
    ? { h: "Les vidéos et liens sont en Pro", p: "Zou repère les notions qui comptent vraiment et te donne, pour chacune, des recherches vidéo ciblées et des liens vers de bons cours.", li: ["Notions importantes classées par difficulté","Explication courte de chaque notion","Recherches YouTube, Wikipédia et Khan Academy prêtes à cliquer"] }
    : { h: "Le cours développé est en Premium", p: "Zou reprend ton support et te le réexplique de A à Z, comme un prof particulier patient.", li: ["Explications approfondies partie par partie","Analogies, exemples résolus et pièges classiques","Mini-quiz corrigé","Inclut le Résumé et les Vidéos et liens"] };
  return `<div class="locked"><svg class="zou" viewBox="0 0 120 120">${zouSVG()}</svg><h3>${copy.h}</h3><p>${copy.p}</p><ul>${copy.li.map(l => `<li>${l}</li>`).join("")}</ul><button class="btn primary" data-unlock="${need}">Activer ${PLAN_NAME[need]}</button></div>`;
}
function missingView(part){
  return `<div class="locked"><h3>Pas encore généré pour ce support</h3><p>Tu viens de débloquer cette partie. Zou peut la préparer maintenant à partir du même cours.</p><button class="btn primary" data-run="${part}">Générer maintenant</button></div>`;
}
function errorView(part){
  return `<div class="err">${esc(errCopy(errors[part]))}</div>${permanent(errors[part]) ? "" : `<p style="margin-top:12px"><button class="btn" data-run="${part}">Réessayer</button></p>`}`;
}

const yt = q => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
const ICON = {
  play: `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="3" width="14" height="10" rx="3" fill="var(--berry)"/><path d="M6.5 5.8v4.4L10.3 8z" fill="#fff"/></svg>`,
  book: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5C4 2.5 6 2.5 8 4c2-1.5 4-1.5 6-.5V13c-2-1-4-1-6 .5-2-1.5-4-1.5-6-.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 4v9.5" stroke="currentColor" stroke-width="1.5"/></svg>`,
  search: `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  star: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="var(--teal)"/></svg>`
};

function summaryView(s){
  const arr = v => Array.isArray(v) ? v : [];
  return `${exampleFlag()}
  <h2 class="sum-title">${esc(s.titre || "Résumé")}</h2>
  ${s.matiere ? `<div class="sum-sub">${esc(s.matiere)}</div>` : ""}
  ${s.tldr ? `<div class="tldr"><b>En deux phrases :</b> ${esc(s.tldr)}</div>` : ""}
  ${arr(s.points).length ? `<h3 class="part">L'essentiel</h3><ol class="points">${arr(s.points).map(p => `<li><span>${esc(p)}</span></li>`).join("")}</ol>` : ""}
  ${arr(s.sections).length ? `<h3 class="part">Partie par partie</h3><div class="sections">${arr(s.sections).map(x => `<div class="section-item"><h4>${esc(x.titre)}</h4><p>${esc(x.resume)}</p></div>`).join("")}</div>` : ""}
  ${arr(s.motsCles).length ? `<h3 class="part">Mots-clés <span class="meta" style="font-family:var(--f-body);font-weight:400">· touche une carte pour la retourner</span></h3><div class="flash">${arr(s.motsCles).map(k => `<button class="flip" aria-pressed="false"><div class="flip-in"><div class="face front">${esc(k.terme)}<small>Définition ?</small></div><div class="face back">${esc(k.definition)}</div></div></button>`).join("")}</div>` : ""}
  ${s.blague ? `<div class="joke"><svg class="zou" viewBox="0 0 120 120">${zouSVG()}</svg><span>${esc(s.blague)}</span></div>` : ""}`;
}
function lvlClass(n){ n = String(n||"").toLowerCase(); return n.startsWith("av") ? "adv" : n.startsWith("int") ? "inter" : "base"; }
function notionsView(list){
  return `${exampleFlag()}
  <p class="meta" style="margin-bottom:14px">Chaque bouton ouvre une recherche ciblée sur le site indiqué. Les liens s'ouvrent dans un nouvel onglet.</p>
  <div class="notions">${list.map(n => {
    const name = String(n.nom || ""), qv = String(n.rechercheVideo || name), qw = String(n.rechercheWeb || name);
    const ch = (Array.isArray(n.chaines) ? n.chaines : []).filter(Boolean).slice(0,3);
    return `<article class="notion">
      <div class="notion-head"><h4>${esc(name)}</h4><span class="lvl ${lvlClass(n.niveau)}">${esc(n.niveau || "base")}</span></div>
      ${n.pourquoi ? `<div class="why">${esc(n.pourquoi)}</div>` : ""}
      ${n.explication ? `<p>${esc(n.explication)}</p>` : ""}
      <div class="links">
        <a class="lnk yt" href="${yt(qv)}" target="_blank" rel="noopener">${ICON.play}Vidéos : ${esc(qv)}</a>
        <a class="lnk" href="https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}" target="_blank" rel="noopener">${ICON.book}Wikipédia</a>
        <a class="lnk" href="https://fr.khanacademy.org/search?page_search_query=${encodeURIComponent(name)}" target="_blank" rel="noopener">${ICON.star}Khan Academy</a>
        <a class="lnk" href="https://www.google.com/search?q=${encodeURIComponent(qw)}" target="_blank" rel="noopener">${ICON.search}Cours écrits</a>
      </div>
      ${ch.length ? `<div class="channels">À regarder aussi : ${ch.map(c => `<a href="${yt(c + " " + name)}" target="_blank" rel="noopener">${esc(c)}</a>`).join(" · ")}</div>` : ""}
    </article>`;
  }).join("")}</div>`;
}
function md(text){
  if (window.marked && window.DOMPurify) {
    try { return DOMPurify.sanitize(marked.parse(text, { mangle: false, headerIds: false })); } catch {}
  }
  return esc(text).replace(/\n/g, "<br>");
}
function courseView(text, streaming){
  return `${exampleFlag()}
  ${streaming ? `<div class="course-bar"><span class="meta">Zou écrit ton cours…</span><button class="btn" id="stopBtn">Arrêter</button></div>` : ""}
  <article class="prose${streaming ? " stream-caret" : ""}" id="courseArticle">${md(text)}</article>`;
}

function render(){
  const part = activeTab, panel = $("#panel");
  clearInterval(quipTimer);
  let html;
  if (RANK[plan] < RANK[TAB_NEED[part]]) html = lockedView(part);
  else if (status[part] === "loading") html = thinkingView();
  else if (status[part] === "error" && !(part === "course" && results.course)) html = errorView(part);
  else if (part === "course" && (status.course === "streaming" || results.course)) {
    html = courseView(results.course || "", status.course === "streaming");
    if (status.course === "error") html += `<div style="margin-top:14px">${errorView("course")}</div>`;
  }
  else if (part === "summary" && results.summary) html = summaryView(results.summary);
  else if (part === "notions" && results.notions) html = notionsView(results.notions);
  else html = missingView(part);
  panel.innerHTML = html;
  $$(".flip", panel).forEach(b => b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")));
  $$("[data-unlock]", panel).forEach(b => b.onclick = () => setPlan(b.dataset.unlock, true));
  $$("[data-run]", panel).forEach(b => b.onclick = async () => {
    if (!srcEl.value.trim() && !docs.length && !images.length) { toast("Colle d'abord ton cours ou ajoute un fichier."); return; }
    const h = await health;
    if (!h.configured) { toast("La génération est en maintenance."); return; }
    if (isExample) { isExample = false; results = { summary: null, notions: null, course: null }; }
    zouMood("thinking"); setBusy(true); runPart(b.dataset.run);
  });
  const stop = $("#stopBtn", panel); if (stop) stop.onclick = () => courseCtl?.abort();
}

let toastT = 0;
function toast(msg){ const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800); }
const cv = $("#confetti"), cx = cv.getContext("2d");
let bits = [], confRAF = 0;
function burst(){
  if (reduced) return;
  cv.width = innerWidth * (devicePixelRatio||1); cv.height = innerHeight * (devicePixelRatio||1);
  const cs = getComputedStyle(document.documentElement);
  const cols = ["--sun","--berry","--teal"].map(v => cs.getPropertyValue(v).trim());
  for (let i = 0; i < 140; i++) bits.push({ x: cv.width/2, y: cv.height*.35, vx: (Math.random()-.5)*22, vy: -Math.random()*22-6, r: 4+Math.random()*7, c: cols[i%3], a: Math.random()*6, s: Math.random() < .5 });
  if (!confRAF) confRAF = requestAnimationFrame(tick);
}
function tick(){
  cx.clearRect(0,0,cv.width,cv.height);
  bits = bits.filter(b => b.y < cv.height + 40);
  for (const b of bits) {
    b.vy += .7; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.a += .15;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.a); cx.fillStyle = b.c;
    if (b.s) cx.fillRect(-b.r, -b.r/2, b.r*2, b.r); else { cx.beginPath(); cx.arc(0,0,b.r*.7,0,7); cx.fill(); }
    cx.restore();
  }
  confRAF = bits.length ? requestAnimationFrame(tick) : 0;
}

setPlan(plan, false);
updateCount();
setBusy(false);
window.Revizou = { setPlan, getPlan: () => plan, getResults: () => results, getStatus: () => ({ ...status }), isExample: () => isExample, toast, burst, zouMood, store, health };
const payScript = document.createElement("script"); payScript.src = "/pay.js"; document.body.appendChild(payScript);
const exportScript = document.createElement("script"); exportScript.src = "/export.js"; document.body.appendChild(exportScript);
})();
