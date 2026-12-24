// Couche commune : accès aux données (PocketBase ou mode démo) + petits outils
(function () {
  const PB = (window.PB_URL || "").replace(/\/$/, "");
  const demo = !PB;

  // ---------- Outils ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* navigation privée */ } };
  // date du jour (heure locale du poste) au format AAAA-MM-JJ, et affichage JJ/MM/AAAA
  function todayStr() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function fmtDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : ""; }
  const fmtDate = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  const nomComplet = (r) => (r.nom || "").toUpperCase() + " " + (r.prenom || "");

  function toast(msg, kind) {
    let box = document.getElementById("toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (kind || "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), 5000);
  }

  // ---------- Mode démo (navigateur seulement) ----------
  const DEMO_KEY = "rc_demo";
  function demoLoad() {
    let l = lsGet(DEMO_KEY, null);
    if (!l) {
      const now = Date.now();
      const mk = (i, prenom, nom, email, fournisseur, contenu, reference) => ({
        id: "d" + i, prenom, nom, email, fournisseur, contenu, reference, statut: "attendu",
        created: new Date(now - i * 3600e3 * 5).toISOString(), recu_le: "", operateur: "", etat: "", nb_recus: 0, abime: false, lieu: "", commentaire: "",
      });
      l = [
        Object.assign(mk(1, "Camille", "Martin", "camille.martin@example.com", "RS", "Roulements 6204 + vis M6", "CMD-1042"), { date_prevue: todayStr() }),
        mk(2, "Lucas", "Bernard", "lucas.bernard@example.com", "Amazon", "Câbles et connecteurs", ""),
        mk(3, "Inès", "Dubois", "ines.dubois@example.com", "Mouser", "Cartes Arduino", "SAE-12"),
        mk(4, "Hugo", "Moreau", "hugo.moreau@example.com", "Misumi", "Guidages linéaires", "MIS-778"),
        mk(5, "Léa", "Petit", "lea.petit@example.com", "Farnell", "Capteurs", ""),
        mk(6, "Antoine", "Durand", "antoine.durand@example.com", "Amazon", "Outils de mesure", ""),
      ];
      lsSet(DEMO_KEY, l);
    }
    return l;
  }
  const demoSave = (l) => lsSet(DEMO_KEY, l);
  const pubOf = (r) => { const o = Object.assign({}, r, { can_remind: !!r.email }); delete o.email; return o; };

  function demoMailText(r) {
    if (!r.email) return "Pas d'adresse e-mail : aucun mail envoyé (" + (r.nom || "destinataire") + ").";
    const c = r.etat === "complete";
    return "À : " + r.email + "\nObjet : 📦 Votre commande est arrivée (" + r.fournisseur + ")\n\n" +
      "Bonjour " + r.prenom + ",\n" +
      (c ? "✅ Commande complète" : "⚠️ Commande incomplète") + "\n📦 " + r.nb_recus + " colis reçu" + (r.nb_recus > 1 ? "s" : "") + "\n" +
      (r.abime ? "⚠️ Colis abîmé\n" : "") + (r.photo ? "📷 [photo de la réception jointe]\n" : "") + "📍 À récupérer : " + r.lieu + "\n" + (r.commentaire ? "💬 " + r.commentaire + "\n" : "");
  }

  const demoApi = {
    async list() { return { items: demoLoad().map(pubOf).sort((a, b) => b.created.localeCompare(a.created)) }; },
    async declare(b) {
      const l = demoLoad();
      const r = { id: "d" + Date.now(), prenom: b.prenom, nom: b.nom, email: String(b.email).toLowerCase(), fournisseur: b.fournisseur, contenu: b.contenu || "", reference: b.reference || "", date_prevue: /^\d{4}-\d{2}-\d{2}$/.test(b.date_prevue || "") ? b.date_prevue : "", statut: "attendu", created: new Date().toISOString(), recu_le: "", operateur: "", etat: "", nb_recus: 0, abime: false, lieu: "", commentaire: "" };
      l.push(r); demoSave(l);
      return { item: pubOf(r) };
    },
    async receive(b) {
      const l = demoLoad(), results = [], lot = "demo" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      for (const it of b.items) {
        const r = l.find((x) => x.id === it.id);
        if (!r) { results.push({ id: it.id, error: "Introuvable" }); continue; }
        if (r.statut === "recu") { results.push({ id: r.id, error: "Déjà réceptionné" }); continue; }
        Object.assign(r, { statut: "recu", recu_le: new Date().toISOString(), etat: b.etat, nb_recus: Math.max(1, Math.min(99, parseInt(it.nb_recus, 10) || 1)), abime: !!b.abime, lieu: b.lieu, commentaire: b.commentaire || "", operateur: b.operateur || "", lot, mail_envoye: false, photo: false });
        results.push({ id: r.id });
      }
      demoSave(l);
      return { lot, results };
    },
    async people() {
      const seen = {}, out = [];
      demoLoad().forEach((r) => { if (r.email && !seen[r.email]) { seen[r.email] = 1; out.push({ id: r.id, prenom: r.prenom, nom: r.nom }); } });
      out.sort((a, b) => (a.nom + " " + a.prenom).localeCompare(b.nom + " " + b.prenom));
      return { items: out };
    },
    async walkin(b) {
      const l = demoLoad(); let prenom = "", nom = String(b.nom || "").trim(), email = "";
      if (b.person_id) { const p = l.find((x) => x.id === b.person_id); if (!p) throw new Error("Personne introuvable."); prenom = p.prenom; nom = p.nom; email = p.email; }
      if (!prenom && !nom) throw new Error("Indiquez le destinataire.");
      const r = { id: "d" + Date.now(), prenom, nom, email, fournisseur: String(b.fournisseur || "").trim() || "Non précisé", contenu: b.contenu || "", reference: "", date_prevue: "", statut: "attendu", created: new Date().toISOString(), recu_le: "", operateur: "", etat: "", nb_recus: 0, abime: false, lieu: "", commentaire: "", non_declare: true };
      l.push(r); demoSave(l);
      return { item: pubOf(r) };
    },
    async walkinDiscard(b) {
      const l = demoLoad(), r = l.find((x) => x.id === b.id);
      if (!r || !r.non_declare || r.statut !== "attendu") throw new Error("Suppression impossible.");
      demoSave(l.filter((x) => x !== r)); return { ok: true };
    },
    async undoLot(b) {
      const l = demoLoad(), rows = l.filter((r) => r.lot === b.lot && r.statut === "recu");
      if (!rows.length) throw new Error("Réception introuvable.");
      if (rows.some((r) => r.mail_envoye)) throw new Error("Les mails sont déjà partis : la réception ne peut plus être annulée ici (voir l'administration).");
      const reste = l.filter((r) => !(rows.includes(r) && r.non_declare));
      rows.filter((r) => !r.non_declare).forEach((r) => Object.assign(r, { statut: "attendu", recup_le: "", recu_le: "", etat: "", nb_recus: 0, abime: false, lieu: "", commentaire: "", operateur: "", lot: "", mail_envoye: false }));
      demoSave(reste); return { ok: true };
    },
    async lot(lot) {
      const rows = demoLoad().filter((r) => r.lot === lot);
      if (!rows.length) throw new Error("Lot introuvable.");
      const sent = rows.every((r) => r.mail_envoye);
      const porte = rows.find((r) => r.photo_nom) || {};
      return { photo_rec: porte.photo_rec || "", photo_nom: porte.photo_nom || "", photo_data: porte.photo_data || "", items: rows.map((r) => ({ prenom: r.prenom, nom: r.nom, fournisseur: r.fournisseur })), sent, photo: rows.some((r) => r.photo), erreur: "", demoMails: sent ? rows.map(demoMailText) : [] };
    },
    async sendNow(lot, sansPhoto) {
      const l = demoLoad(); l.filter((r) => r.lot === lot).forEach((r) => { if (sansPhoto && !r.mail_envoye) { r.photo = false; r.photo_data = ""; r.photo_nom = ""; r.photo_rec = ""; } r.mail_envoye = true; }); demoSave(l); return { sent: true, erreur: "" };
    },
    async photo(lot, blob, envoyer) {
      const dataUrl = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      const l = demoLoad(), rows = l.filter((r) => r.lot === lot);
      if (!rows.length) throw new Error("Lot introuvable.");
      if (rows.every((r) => r.mail_envoye)) throw new Error("Les mails de ce lot sont déjà partis.");
      const nom = "demo" + Date.now() + ".jpg";
      rows.forEach((r) => { r.photo = true; r.photo_data = dataUrl; r.photo_nom = nom; r.photo_rec = rows[0].id; if (envoyer !== false) r.mail_envoye = true; });
      demoSave(l); return { sent: envoyer !== false, erreur: "", photo_rec: rows[0].id, photo_nom: nom };
    },
    async photoDiscard(lot, nom) {
      const l = demoLoad(); l.filter((r) => r.lot === lot && !r.mail_envoye && r.photo_nom === nom).forEach((r) => { r.photo = false; r.photo_data = ""; r.photo_nom = ""; r.photo_rec = ""; }); demoSave(l); return { ok: true };
    },
    async remind(b) {
      const l = demoLoad(), r = l.find((x) => x.id === b.id);
      if (!r || r.statut !== "recu") throw new Error("Cette commande n'est pas réceptionnée.");
      if (r.recup_le) throw new Error("Ce colis a déjà été récupéré.");
      if (!r.email) throw new Error("Pas d'adresse e-mail pour cette personne.");
      if (r.relance_le && Date.now() - new Date(r.relance_le).getTime() < 3600000) throw new Error("Une relance vient déjà de partir (une par heure au maximum).");
      r.relances = (r.relances || 0) + 1; r.relance_le = new Date().toISOString(); demoSave(l);
      return { item: pubOf(r) };
    },
    async recupere(b) {
      const l = demoLoad(), r = l.find((x) => x.id === b.id);
      if (!r || r.statut !== "recu") throw new Error("Cette commande n'est pas réceptionnée.");
      r.recup_le = b.annuler ? "" : new Date().toISOString(); demoSave(l);
      return { item: pubOf(r) };
    },
    async config() { const c = lsGet("rc_demo_config", {}); return { fournisseurs: c.fournisseurs || window.FOURNISSEURS || [], operateurs: c.operateurs || [], lieux: c.lieux || [], styles: c.styles || {}, emojis: c.emojis || {} }; },
    async mine(b) { const e = String(b.email).toLowerCase(); return { items: demoLoad().filter((r) => r.email === e).map(pubOf) }; },
    async cancel(b) {
      const l = demoLoad(), r = l.find((x) => x.id === b.id);
      if (!r || r.email !== String(b.email).toLowerCase() || r.statut !== "attendu") throw new Error("Impossible d'annuler.");
      demoSave(l.filter((x) => x !== r)); return { ok: true };
    },
  };

  // ---------- Mode PocketBase ----------
  async function call(path, body) {
    const r = await fetch(PB + path, { cache: "no-store", method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || "Erreur " + r.status);
    return j;
  }
  const pbApi = {
    list: () => call("/colis/list"),
    declare: (b) => call("/colis/declare", b),
    receive: (b) => call("/colis/receive", b),
    mine: (b) => call("/colis/mine", b),
    cancel: (b) => call("/colis/cancel", b),
    config: () => call("/colis/config"),
    people: () => call("/colis/people"),
    walkin: (b) => call("/colis/walkin", b),
    walkinDiscard: (b) => call("/colis/walkin-discard", b),
    undoLot: (b) => call("/colis/undo-lot", b),
    remind: (b) => call("/colis/remind", b),
    recupere: (b) => call("/colis/recupere", b),
    lot: (lot) => call("/colis/lot?lot=" + encodeURIComponent(lot)),
    sendNow: (lot, sansPhoto) => call("/colis/send-now", { lot, sans_photo: !!sansPhoto }),
    photoDiscard: (lot, nom) => call("/colis/photo-discard", { lot, nom }),
    async photo(lot, blob, envoyer) {
      const fd = new FormData(); fd.append("lot", lot); fd.append("envoyer", envoyer === false ? "0" : "1"); fd.append("photo", blob, "photo.jpg");
      const r = await fetch(PB + "/colis/photo", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || "Erreur " + r.status);
      return j;
    },
  };

  function themeBanner() {
    if (!demo) return;
    const d = document.createElement("div");
    d.className = "demo-banner";
    d.textContent = "MODE DÉMO — données enregistrées dans ce navigateur, aucun e-mail n'est envoyé";
    document.body.prepend(d);
  }
  document.addEventListener("DOMContentLoaded", themeBanner);

  // Numéro de version : à changer ICI à chaque nouvelle version, il s'affiche sous le titre de toutes les pages
  const VERSION = "v0.34";
  document.addEventListener("DOMContentLoaded", () => {
    const h = document.querySelector(".topbar h1");
    if (h) h.insertAdjacentHTML("beforeend", '<span class="ver">' + VERSION + "</span>");
  });

  // Accès « admin » du mode démo (en mode PocketBase, admin.html parle directement à l'API protégée)
  const demoAdmin = {
    all: () => demoLoad(),
    remove: (id) => demoSave(demoLoad().filter((r) => r.id !== id)),
    setConfig: (cfg) => lsSet("rc_demo_config", cfg),
    update: (id, patch) => { const l = demoLoad(), r = l.find((x) => x.id === id); if (r) Object.assign(r, patch); demoSave(l); },
  };

  // Adresse de la photo d'une commande réceptionnée (miniature légère si thumb = true), ou "" s'il n'y en a pas
  function photoUrl(r, thumb) {
    if (demo) return r.photo_data || "";
    if (!r.photo_rec || !r.photo_nom) return "";
    return PB + "/api/files/colis/" + r.photo_rec + "/" + encodeURIComponent(r.photo_nom) + (thumb ? "?thumb=480x0" : "");
  }

  // ---------- couleur et logo des fournisseurs (réglés dans l'admin) ----------
  const PALETTE = ["#d9480f", "#1c7ed6", "#2f9e44", "#7048e8", "#c2255c", "#0c8599", "#e8590c", "#5c940d", "#364fc7", "#a61e4d", "#087f5b", "#862e9c"];
  const normKey = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  let fStyles = {}, fList = [];
  // st = styles enregistrés ; list = liste des fournisseurs de l'admin (leur donne des couleurs automatiques toutes différentes)
  function setStyles(st, list) { fStyles = {}; Object.keys(st || {}).forEach((k) => { fStyles[normKey(k)] = st[k]; }); fList = (list || []).map(normKey); }
  function autoColor(name) { const k = normKey(name), idx = fList.indexOf(k); if (idx >= 0) return PALETTE[idx % PALETTE.length]; let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; }
  function inkFor(hex) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 >= 150 ? "#1f2a30" : "#ffffff"; }
  // { bg, fg, logo, custom } : couleur choisie par l'admin, sinon couleur automatique (stable pour un même nom)
  function fStyle(name) {
    const s = fStyles[normKey(name)] || {};
    const bg = /^#[0-9a-f]{6}$/i.test(s.c || "") ? s.c : autoColor(name);
    return { bg, fg: inkFor(bg), logo: s.l || "", custom: !!s.c };
  }

  // ---------- émoticone des opérateurs ----------
  let opEmojis = {};
  function decodeEmoji(s) {
    if (typeof s !== "string") return "";
    if (s.indexOf("u:") !== 0) return s;                                         // valeur brute (mode démo)
    return s.slice(2).split("-").map((h) => String.fromCodePoint(parseInt(h, 16))).join("");
  }
  function setEmojis(map) { opEmojis = {}; Object.keys(map || {}).forEach((k) => { opEmojis[normKey(k)] = decodeEmoji(map[k]); }); }
  const emojiOf = (name) => opEmojis[normKey(name)] || "";

  // ---------- icône des lieux de mise à disposition : choisie dans l'admin, sinon devinée d'après le nom ----------
  const ICONES_LIEUX = [[/secretar/, "🗂️"], [/accueil/, "🛎️"], [/atelier/, "🛠️"], [/pause|cafe|detente/, "☕"], [/coffre/, "🔒"], [/informatique/, "💻"], [/cours|amphi|\btd\b/, "🎓"], [/labo/, "🔬"],
    [/casier|courrier|boite aux lettres/, "📮"], [/enseignant|\bprof/, "🧑‍🏫"], [/magasin|reserve|stock/, "📦"], [/bureau/, "💼"]];
  const lieuKey = (name) => ("lieu:" + name).slice(0, 60);      // rangée avec les émoticones des opérateurs
  const guessLieu = (name) => (ICONES_LIEUX.find(([re]) => re.test(normKey(name))) || [null, "📍"])[1];
  const lieuIcon = (name) => emojiOf(lieuKey(name)) || guessLieu(name);

  window.RC = { todayStr, fmtDay, version: VERSION, api: demo ? demoApi : pbApi, setEmojis, emojiOf, lieuKey, guessLieu, lieuIcon, decodeEmoji, setStyles, fStyle, autoColor, normKey, demo, demoAdmin, PB, photoUrl, esc, lsGet, lsSet, fmtDate, nomComplet, toast };
})();
