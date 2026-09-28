const pptxgen = require("pptxgenjs");
const fs = require("fs");

const metrics = JSON.parse(fs.readFileSync("../metrics.json", "utf-8"));
const metricsCash = JSON.parse(fs.readFileSync("../metrics_cash_intensif.json", "utf-8"));
const metricsReseau = JSON.parse(fs.readFileSync("../metrics_reseau.json", "utf-8"));
const business = JSON.parse(fs.readFileSync("../business_value.json", "utf-8"));

const NAVY = "041C40";
const GREEN = "0E933F";
const ORANGE = "F75E1F";
const WHITE = "FFFFFF";
const INK = "0B0B0B";
const MUTED = "52514E";
const CARD = "F2F7F4";
const LOGO = "../shared_assets/emsi_logo.png";
const LOGO_ADRIA = "../shared_assets/adria_logo.png";
const ETUDIANT = "OUYHIA Ayoub";
const ENCADRANT_ADRIA = "M. Taha BEN-ABBOU (Adria Business & Technology)";
const ENCADRANT_EMSI = "Mme Zineb BOUSBAA (Encadrante académique, EMSI)";

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "OUYHIA Ayoub - EMSI";
  pres.title = "Soutenance PFA - Détection AML par apprentissage automatique";

  function logo(s) {
    s.addImage({ path: LOGO, x: 0.35, y: 0.3, w: 2.1, h: 0.46 });
  }
  function adriaLogo(s) {
    s.addImage({ path: LOGO_ADRIA, x: 11.55, y: 0.32, w: 1.4, h: 0.53 });
  }
  function deco(s) {
    s.addShape("ellipse", { x: -0.7, y: -0.7, w: 1.6, h: 1.6, fill: { color: GREEN }, line: { type: "none" } });
    s.addShape("ellipse", { x: 12.2, y: 6.4, w: 2.0, h: 2.0, fill: { color: GREEN }, line: { type: "none" } });
  }
  // footer : numero de page seul sur les dividers, "Nom . Soutenance - EMSI | N" sur le contenu
  function footer(s, n, withName = true) {
    n = pres.slides.length; // numérotation automatique (ordre de création des slides)
    if (withName) {
      s.addText(`${ETUDIANT}  ·  Soutenance — EMSI`, {
        x: 0.5, y: 7.05, w: 9.5, h: 0.32, fontSize: 11, bold: true, color: MUTED, fontFace: "Calibri",
      });
    }
    s.addText(String(n), { x: 12.5, y: 7.05, w: 0.7, h: 0.32, fontSize: 11, bold: true, color: MUTED, fontFace: "Calibri", align: "right" });
  }
  // capture d'écran de la plateforme (ratio 16:10) avec liseré
  function screenshot(s, file, x, y, h) {
    const w = h * 1.6;
    s.addShape("rect", { x: x - 0.04, y: y - 0.04, w: w + 0.08, h: h + 0.08, fill: { color: "CBD3DC" }, line: { type: "none" } });
    s.addImage({ path: `screens/${file}`, x, y, w, h });
    return w;
  }
  function bulletList(s, items, x, y, w, h, size = 16) {
    s.addText(items.map((t) => ({ text: t, options: { bullet: { code: "2022", color: GREEN }, breakLine: true, paraSpaceAfter: 12 } })),
      { x, y, w, h, fontSize: size, bold: true, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.15 });
  }
  // rangée d'étapes reliées par des flèches
  function flowRow(s, steps, x0, y, chipW, gap, h, size) {
    steps.forEach((t, i) => {
      const x = x0 + i * (chipW + gap);
      s.addShape("roundRect", { x, y, w: chipW, h, rectRadius: 0.06, fill: { color: i % 2 === 0 ? NAVY : GREEN }, line: { type: "none" } });
      s.addText(t, { x: x + 0.05, y, w: chipW - 0.1, h, fontSize: size, bold: true, color: WHITE, fontFace: "Calibri", align: "center", valign: "middle" });
      if (i < steps.length - 1) s.addShape("rightArrow", { x: x + chipW + 0.03, y: y + h / 2 - 0.16, w: gap - 0.06, h: 0.32, fill: { color: ORANGE }, line: { type: "none" } });
    });
  }
  function sectionDivider(num, title, subtitle, pageNum) {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addShape("rect", { x: 10.85, y: 0, w: 2.48, h: 0.65, fill: { color: GREEN }, line: { type: "none" } });
    s.addShape("rect", { x: 10.85, y: 6.85, w: 2.48, h: 0.65, fill: { color: GREEN }, line: { type: "none" } });
    s.addText(num, { x: 1.0, y: 1.65, w: 3.0, h: 1.15, fontSize: 64, bold: true, color: CARD, fontFace: "Cambria" });
    s.addText(`CHAPITRE ${num}`, { x: 1.05, y: 2.6, w: 6, h: 0.38, fontSize: 15, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 3 });
    s.addText(title, {
      x: 1.0, y: 3.02, w: 10.5, h: 1.2, fontSize: 37, bold: true, color: NAVY, fontFace: "Cambria", charSpacing: 1,
    });
    if (subtitle) {
      s.addText(subtitle, { x: 1.0, y: 4.15, w: 9.8, h: 0.45, fontSize: 16, bold: true, italic: true, color: MUTED, fontFace: "Calibri" });
    }
    if (pageNum) footer(s, pageNum, false);
    return s;
  }
  function contentSlide(kicker, title) {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addText(kicker, { x: 0.5, y: 0.95, w: 11, h: 0.32, fontSize: 13, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 2 });
    s.addText(title, { x: 0.5, y: 1.25, w: 12.2, h: 0.8, fontSize: 28, bold: true, color: NAVY, fontFace: "Cambria", margin: 0 });
    return s;
  }

  // -----------------------------------------------------------------
  // 1. TITRE
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    deco(s);
    logo(s);
    adriaLogo(s);
    s.addText("SOUTENANCE — PROJET DE FIN D'ANNÉE", {
      x: 0.6, y: 1.5, w: 12, h: 0.38, fontSize: 15, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 3,
    });
    s.addText("Détection du blanchiment de capitaux par apprentissage automatique", {
      x: 0.6, y: 1.92, w: 12, h: 0.75, fontSize: 28, bold: true, color: NAVY, fontFace: "Cambria",
    });
    s.addShape("roundRect", { x: 0.6, y: 2.95, w: 12.1, h: 0.8, rectRadius: 0.04, fill: { color: WHITE }, line: { color: GREEN, width: 1.5 } });
    s.addText("Prototypes structuring/smurfing, cash-intensif et analyse de réseau", {
      x: 0.95, y: 2.95, w: 11.4, h: 0.8, fontSize: 18, bold: true, italic: true, color: NAVY, fontFace: "Cambria", valign: "middle",
    });
    s.addText([
      { text: "Présenté par : ", options: { color: MUTED, bold: true } },
      { text: ETUDIANT, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.05, w: 8, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "Encadré par : ", options: { color: MUTED, bold: true } },
      { text: ENCADRANT_ADRIA, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.5, w: 10, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "                     ", options: { color: MUTED } },
      { text: ENCADRANT_EMSI, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.92, w: 10, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "Formation : ", options: { color: MUTED, bold: true } },
      { text: "Ingénierie Informatique et Réseaux", options: { bold: true, color: INK } },
    ], { x: 0.6, y: 5.5, w: 8, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText("EMSI  ·  2025-2026", { x: 0.6, y: 6.65, w: 5, h: 0.42, fontSize: 16, bold: true, color: NAVY, fontFace: "Calibri" });
  }

  // -----------------------------------------------------------------
  // 2. PLAN
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addShape("ellipse", { x: -0.9, y: -0.9, w: 2.2, h: 2.2, fill: { color: GREEN }, line: { type: "none" } });
    s.addText("Sommaire", { x: 1.0, y: 1.1, w: 6, h: 0.75, fontSize: 38, bold: true, color: NAVY, fontFace: "Cambria" });
    s.addText("Plan de la présentation", { x: 1.0, y: 1.78, w: 8, h: 0.42, fontSize: 16, bold: true, italic: true, color: MUTED, fontFace: "Calibri" });
    const items = [
      ["01", "Introduction", "Cadre du stage · Objectif"],
      ["02", "Contexte général du projet", "Problématique · Feuille de route · Planning"],
      ["03", "Étude conceptuelle de la solution", "Architecture · Cas d'utilisation · 3 prototypes"],
      ["04", "Réalisation et mise en œuvre", "Plateforme · Outils · Résultats · Démonstration"],
      ["05", "Conclusion et perspectives", "Bilan · Limites · Prochaines étapes"],
    ];
    let y = 2.62;
    items.forEach(([num, title, sub]) => {
      s.addShape("roundRect", { x: 1.0, y, w: 0.68, h: 0.68, rectRadius: 0.09, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(num, { x: 1.0, y, w: 0.68, h: 0.68, fontSize: 20, bold: true, color: WHITE, fontFace: "Cambria", align: "center", valign: "middle" });
      s.addText(title, { x: 1.9, y: y - 0.02, w: 9.5, h: 0.42, fontSize: 20, bold: true, color: NAVY, fontFace: "Cambria" });
      s.addText(sub, { x: 1.9, y: y + 0.4, w: 9.5, h: 0.32, fontSize: 13.5, bold: true, color: MUTED, fontFace: "Calibri" });
      y += 0.92;
    });
    footer(s, 2);
  }

  // -----------------------------------------------------------------
  // 3. INTRODUCTION
  // -----------------------------------------------------------------
  sectionDivider("01", "Introduction", "Cadre du stage · Objectif", 3);
  {
    const s = contentSlide("INTRODUCTION", "Contexte et objectif du stage");
    s.addText([
      { text: "Adria Business & Technology souhaite développer une offre de détection du blanchiment de capitaux (AML) pour ses clients bancaires marocains, mais ne dispose d'aucune donnée bancaire réelle ni d'accès au core banking.\n\n", options: { breakLine: true } },
      { text: "Objectif du stage : ", options: { bold: true, color: GREEN } },
      { text: "démontrer la faisabilité technique de la détection par apprentissage automatique sur un jeu de données synthétique labellisé (SAML-D, 9,5M transactions), avant tout investissement dans une intégration bancaire réelle.", options: {} },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 3.8, fontSize: 19, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.4, valign: "top" });
    footer(s, 4);
  }

  // -----------------------------------------------------------------
  // 4. CONTEXTE GÉNÉRAL DU PROJET
  // -----------------------------------------------------------------
  sectionDivider("02", "Contexte général du projet", "Problématique · Feuille de route · Planning", 5);
  {
    const s = contentSlide("CONTEXTE", "Problématique");
    s.addText([
      { text: "Comment détecter des schémas de blanchiment de capitaux sans disposer de données bancaires marocaines réelles, tout en produisant un volume d'alertes exploitable par une équipe de conformité aux ressources limitées ?\n\n", options: {} },
      { text: "Questions clés :", options: { bold: true, color: GREEN } },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 1.7, fontSize: 18, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.3 });
    ["Les typologies de blanchiment (structuring, cash-intensif, réseau) sont-elles apprenables par un modèle supervisé ?",
     "Un modèle ML réduit-il réellement le volume d'alertes par rapport à un moteur de règles seul ?",
     "Peut-on ancrer les règles métier sur des références réglementaires marocaines réelles plutôt que sur des hypothèses ?"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 3.95 + i * 0.92, w: 11, h: 0.82, fontSize: 16.5, bold: true, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN } });
      });
    footer(s, 6);
  }
  {
    const s = contentSlide("CONTEXTE", "Objectifs et feuille de route");
    const steps = [
      ["Phase 1 (ce stage)", "Structuring/Smurfing, cash-intensif, analyse de réseau"],
      ["Phase 2", "Personnes Politiquement Exposées / notaires"],
      ["Phase 3", "Sociétés écrans / immobilier (registres OMPIC/ANCFCC)"],
    ];
    const cardW = 3.9, gap = 0.25, startX = 0.6, y = 2.6;
    steps.forEach((st, i) => {
      const x = startX + i * (cardW + gap);
      s.addShape("roundRect", { x, y, w: cardW, h: 2.6, rectRadius: 0.08, fill: { color: i === 0 ? GREEN : CARD }, line: { type: "none" } });
      s.addText(st[0], { x: x + 0.25, y: y + 0.3, w: cardW - 0.5, h: 0.65, fontSize: 18, bold: true, color: i === 0 ? WHITE : NAVY, fontFace: "Calibri" });
      s.addText(st[1], { x: x + 0.25, y: y + 1.05, w: cardW - 0.5, h: 1.4, fontSize: 15, bold: true, color: i === 0 ? WHITE : INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Ce rapport couvre exclusivement la Phase 1, étendue en cours de stage à trois prototypes.", {
      x: 0.6, y: 5.6, w: 11.8, h: 0.5, fontSize: 15, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 7);
  }
  {
    // Titre compact (au lieu de contentSlide standard) pour liberer un maximum de
    // hauteur au Gantt detaille, dont chaque ligne de texte doit rester grande.
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addText("CONTEXTE", { x: 0.5, y: 0.88, w: 11, h: 0.25, fontSize: 12, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 2 });
    s.addText("Planning détaillé du stage (8 semaines)", { x: 0.5, y: 1.1, w: 12.2, h: 0.5, fontSize: 22, bold: true, color: NAVY, fontFace: "Cambria", margin: 0 });
    // Gantt natif (formes + texte reels) : bien plus lisible qu'une image, chaque libelle
    // est en 14 pt gras. Semaines : [debut, duree] ; couleurs = celles du schema du rapport.
    const phases = [
      ["État des lieux et cadrage", "3E5C9A", [["État des lieux réglementaire (Maroc, GAFI)", 1, 1], ["Benchmark marché + étude de faisabilité", 1, 2]]],
      ["Prototype Structuring/Smurfing", "A8701F", [["Feature engineering + règles R1-R4", 3, 1], ["Entraînement XGBoost + tuning", 3, 2], ["Diagnostic de calibration", 4, 1]]],
      ["Prototypes Cash-intensif et Réseau", "2F8C82", [["Cash-intensif : règles CGI + correction du seuil", 5, 1], ["Réseau/Graphe : graphe + correction fuite de données", 5, 2]]],
      ["Consolidation et rédaction", "B23A48", [["Plateforme v2 : SaaS, monitoring, exports", 7, 1], ["Sécurisation + déploiement (Render)", 7, 1], ["Rédaction du rapport de stage", 7, 2], ["Préparation de la soutenance", 8, 1]]],
    ];
    const gx = 0.5, lblW = 5.9, cx = gx + lblW, weekW = 0.8, rowH = 0.33, top = 1.68, hdrH = 0.3;
    const totalW = lblW + 8 * weekW;
    for (let w = 0; w < 8; w++) {
      s.addText(`S${w + 1}`, { x: cx + w * weekW, y: top, w: weekW, h: hdrH, fontSize: 16, bold: true, color: NAVY, fontFace: "Calibri", align: "center", valign: "middle", margin: 0 });
    }
    const gridTop = top + hdrH, nRows = phases.reduce((n, p) => n + 1 + p[2].length, 0);
    for (let w = 0; w <= 8; w++) {
      s.addShape("line", { x: cx + w * weekW, y: gridTop, w: 0, h: nRows * rowH, line: { color: "D5DAE0", width: 0.75 } });
    }
    let r = 0;
    phases.forEach(([title, col, tasks]) => {
      const y = gridTop + r * rowH;
      s.addShape("rect", { x: gx, y: y + 0.02, w: totalW, h: rowH - 0.04, fill: { color: col }, line: { type: "none" } });
      s.addText(title, { x: gx + 0.1, y, w: lblW - 0.1, h: rowH, fontSize: 16, bold: true, color: WHITE, fontFace: "Calibri", valign: "middle", margin: 0 });
      r++;
      tasks.forEach(([label, start, dur]) => {
        const ty = gridTop + r * rowH;
        s.addText(label, { x: gx + 0.25, y: ty, w: lblW - 0.25, h: rowH, fontSize: 16, bold: true, color: INK, fontFace: "Calibri", valign: "middle", margin: 0 });
        s.addShape("roundRect", { x: cx + (start - 1) * weekW + 0.05, y: ty + 0.05, w: dur * weekW - 0.1, h: rowH - 0.1, rectRadius: 0.05, fill: { color: col }, line: { type: "none" } });
        r++;
      });
    });
    footer(s, 8);
  }

  // -----------------------------------------------------------------
  // 5. ÉTUDE CONCEPTUELLE
  // -----------------------------------------------------------------
  sectionDivider("03", "Étude conceptuelle de la solution", "Architecture · Cas d'utilisation · 3 prototypes", 9);
  {
    const s = contentSlide("CONCEPTION", "Architecture générale du pipeline");
    const steps = ["Chargement +\ndétection colonnes", "Feature\nengineering", "Règles métier\n(R1-R12, RM1/RM2)", "Entraînement\nXGBoost", "Seuil de décision\noptimisé", "Export dashboard\n+ API"];
    const w = 1.75, gap = 0.36, startX = 0.5, y = 3.1;
    steps.forEach((t, i) => {
      const x = startX + i * (w + gap);
      s.addShape("roundRect", { x, y, w, h: 1.6, rectRadius: 0.06, fill: { color: i % 2 === 0 ? NAVY : GREEN }, line: { type: "none" } });
      if (i < steps.length - 1) {
        s.addShape("rightArrow", { x: x + w + 0.03, y: y + 0.6, w: gap - 0.06, h: 0.4, fill: { color: ORANGE }, line: { type: "none" } });
      }
      s.addText(t, { x: x + 0.08, y: y + 0.15, w: w - 0.16, h: 1.3, fontSize: 13, bold: true, color: WHITE, fontFace: "Calibri", align: "center", valign: "middle" });
    });
    s.addText("Architecture commune aux 3 prototypes - fonctions partagées par import plutôt que dupliquées.", {
      x: 0.5, y: 5.1, w: 12, h: 0.5, fontSize: 15, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 10);
  }
  {
    const s = contentSlide("CONCEPTION", "Architecture logicielle en couches");
    // Version 2 (plateforme complète) : charts/schema_architecture_couches_v2.png (3095x1675)
    const imgH = 4.85, imgW = imgH * 3095 / 1779;
    s.addImage({ path: "../charts/schema_architecture_couches_v2.png", x: (13.33 - imgW) / 2, y: 2.15, w: imgW, h: imgH });
    footer(s, 11);
  }
  {
    const s = contentSlide("CONCEPTION", "Diagramme de cas d'utilisation");
    // Version 2 (3 acteurs, plateforme complète) : charts/schema_cas_utilisation_v2.png (3271x2009)
    const imgH = 4.85, imgW = imgH * 3271 / 1909;
    s.addImage({ path: "../charts/schema_cas_utilisation_v2.png", x: (13.33 - imgW) / 2, y: 2.15, w: imgW, h: imgH });
    footer(s, 12);
  }
  {
    const s = contentSlide("CONCEPTION", "Trois prototypes complémentaires, pas un modèle unique");
    const cols = [
      ["Structuring / Smurfing", "Comportement individuel dans le temps : fractionnement près d'un seuil, multiplicité d'émetteurs."],
      ["Cash-intensif", "Fréquence et cumul des opérations espèces, seuils calibrés sur le CGI marocain."],
      ["Réseau / Graphe", "Position du compte dans le graphe des transactions : cycles, fan-in, fan-out."],
    ];
    const colW = 3.9, gap = 0.25, startX = 0.6, y = 2.5;
    cols.forEach((c, i) => {
      const x = startX + i * (colW + gap);
      s.addShape("roundRect", { x, y, w: colW, h: 2.4, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addShape("rect", { x, y, w: colW, h: 0.08, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(c[0], { x: x + 0.25, y: y + 0.3, w: colW - 0.5, h: 0.65, fontSize: 17, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(c[1], { x: x + 0.25, y: y + 1.0, w: colW - 0.5, h: 1.3, fontSize: 14, bold: true, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Orchestration de 3 détecteurs spécialisés - fusionner dégraderait la précision par typologie (constaté empiriquement).", {
      x: 0.6, y: 5.15, w: 11.8, h: 0.5, fontSize: 15, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 13);
  }

  // -----------------------------------------------------------------
  // 6. RÉALISATION ET MISE EN ŒUVRE
  // -----------------------------------------------------------------
  sectionDivider("04", "Réalisation et mise en œuvre", "Plateforme \u00b7 Outils \u00b7 Résultats \u00b7 Démonstration", 14);
  {
    const s = contentSlide("RÉALISATION", "Outils de développement");
    const tools = [
      ["python", "Python", "Traitement des données"],
      ["pandas", "Pandas", "9,5M transactions"],
      ["numpy", "NumPy", "Calculs vectorisés"],
      ["scikitlearn", "scikit-learn", "Validation, calibration"],
      ["xgboost", "XGBoost", "Modèle de classification"],
      ["networkx", "NetworkX", "Graphe et propriétés"],
      ["flask", "Flask", "API de scoring"],
      ["javascript", "JavaScript", "Dashboard interactif"],
      ["googlegemini", "Google Gemini", "Explications en langage naturel"],
      ["sqlite", "SQLite", "Persistance des runs et audit"],
      ["chartdotjs", "Chart.js", "Graphiques et monitoring"],
      ["gunicorn", "Gunicorn", "Serveur d'application"],
    ];
    const cardW = 3.95, cardH = 1.06, gapX = 0.2, gapY = 0.13, startX = 0.5, startY = 2.1;
    tools.forEach((t, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      s.addShape("roundRect", { x, y, w: cardW, h: cardH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addImage({ path: `logos/${t[0]}.png`, x: x + 0.18, y: y + cardH / 2 - 0.34, w: 0.68, h: 0.68 });
      s.addText(t[1], { x: x + 1.05, y: y + 0.12, w: cardW - 1.2, h: 0.42, fontSize: 18, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(t[2], { x: x + 1.05, y: y + 0.55, w: cardW - 1.2, h: 0.42, fontSize: 13.5, bold: true, color: INK, fontFace: "Calibri", valign: "top" });
    });
    footer(s, 15);
  }
  // -----------------------------------------------------------------
  // PLATEFORME AML (interface SaaS, scorer avance, monitoring, ingestion)
  // -----------------------------------------------------------------
  {
    const s = contentSlide("RÉALISATION", "Plateforme AML : parcours utilisateur");
    flowRow(s, ["Importer", "Mapper et contrôler", "Régler les seuils", "Scorer", "Traiter les alertes", "Monitorer", "Exporter"], 0.5, 2.1, 1.5, 0.3, 0.72, 13);
    const w = screenshot(s, "overview.png", 0.5, 3.15, 3.8);
    bulletList(s, ["Vue d'ensemble : indicateurs du run, tendance des alertes, répartition par scénario",
      "File de travail priorisée par niveau de risque",
      "Traitement des alertes suivi en temps réel : nouveau, en revue, escaladé, confirmé, faux positif",
      "Réduction de la charge d'alertes démontrée face aux règles seules"], 0.5 + w + 0.4, 3.2, 12.83 - (0.5 + w + 0.4), 3.7, 16);
    footer(s);
  }
  {
    const s = contentSlide("RÉALISATION", "Le scorer pour l'analyste data");
    const w = screenshot(s, "scoring_mapping.png", 0.5, 2.2, 4.5);
    bulletList(s, ["Mapping automatique (FR / EN) avec niveau de confiance, profils réutilisables",
      "Contrôle qualité en direct : score, dates et montants invalides, doublons, auto-virements",
      "Seuils réglables par modèle et simulateur de seuil sur la distribution des scores",
      "CSV ou Excel de toute taille, exécution asynchrone avec progression"], 0.5 + w + 0.4, 2.25, 12.83 - (0.5 + w + 0.4), 4.6, 16);
    footer(s);
  }
  {
    const s = contentSlide("RÉALISATION", "Dossier d'investigation de l'analyste");
    const w = screenshot(s, "alert_dossier.png", 0.5, 2.2, 4.5);
    bulletList(s, ["Score face au seuil et motif en langage clair",
      "Règles déclenchées avec leur référence réglementaire (CGI, MENAFATF, BAM)",
      "Position des variables dans la population, frise et réseau de contreparties",
      "Workflow : prise en charge, escalade (déclaration de soupçon), confirmé, faux positif, tracé dans un journal d'audit"], 0.5 + w + 0.4, 2.25, 12.83 - (0.5 + w + 0.4), 4.6, 16);
    footer(s);
  }
  {
    const s = contentSlide("RÉALISATION", "Monitoring des modèles");
    const w = screenshot(s, "monitoring.png", 0.5, 2.2, 4.5);
    bulletList(s, ["Débit, latence, taux d'alerte et qualité des données à chaque run",
      "Dérive des scores et des variables (PSI) par rapport au run précédent ou à un run de référence",
      "Précision « terrain » calculée à partir des décisions des analystes",
      "Sur un fichier étiqueté : précision, rappel et courbes ROC mesurés"], 0.5 + w + 0.4, 2.25, 12.83 - (0.5 + w + 0.4), 4.6, 16);
    footer(s);
  }
  {
    const s = contentSlide("RÉALISATION", "Prêt pour l'ingestion bancaire");
    const cards = [
      ["Entrée", "Schéma canonique de 12 champs (4 obligatoires), profils de mapping, gabarit CSV"],
      ["Sortie normalisée", "3 tables CSV (alerte, scénario, variable), NDJSON, JSON Schema, DDL PostgreSQL, manifeste SHA-256"],
      ["Intégration", "API REST v1 (fichier ou JSON), clé API, webhook signé HMAC, spécification OpenAPI"],
    ];
    const cw = 3.95, cg = 0.24, cy = 2.15;
    cards.forEach((c, i) => {
      const x = 0.5 + i * (cw + cg);
      s.addShape("roundRect", { x, y: cy, w: cw, h: 2.45, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addShape("rect", { x, y: cy, w: cw, h: 0.08, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(c[0], { x: x + 0.25, y: cy + 0.25, w: cw - 0.5, h: 0.5, fontSize: 19, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(c[1], { x: x + 0.25, y: cy + 0.85, w: cw - 0.5, h: 1.5, fontSize: 15, bold: true, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.15 });
    });
    flowRow(s, ["Export bancaire", "Mapping", "Contrôle qualité", "3 modèles + règles", "Paquet d'ingestion"], 0.5, 5.2, 2.05, 0.52, 1.0, 15);
    s.addText("Chaque run conserve : fichier source (SHA-256), mapping, seuils, version des modèles et journal d'audit.", { x: 0.5, y: 6.4, w: 12.3, h: 0.45, fontSize: 14, bold: true, italic: true, color: MUTED, fontFace: "Calibri" });
    footer(s);
  }

  {
    const s = contentSlide("RÉSULTATS", "Les trois prototypes, validés par split temporel");
    const rows = [
      ["Structuring/Smurfing", `${(metrics.precision * 100).toFixed(1)}%`, `${(metrics.recall * 100).toFixed(1)}%`, `${metrics.n_alerts_model}`],
      ["Cash-intensif", `${(metricsCash.precision * 100).toFixed(1)}%`, `${(metricsCash.recall * 100).toFixed(1)}%`, `${metricsCash.n_alerts_model}`],
      ["Réseau / Graphe", `${(metricsReseau.precision * 100).toFixed(1)}%`, `${(metricsReseau.recall * 100).toFixed(1)}%`, `${metricsReseau.n_alerts_model}`],
    ];
    s.addTable(
      [
        [{ text: "Prototype", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Précision", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Rappel", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Alertes générées", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } }],
        ...rows.map(r => r.map(v => ({ text: v, options: { bold: true, color: INK, fontFace: "Calibri", fontSize: 17, fill: { color: CARD } } }))),
      ],
      { x: 0.6, y: 2.5, w: 12.1, h: 2.2, colW: [4.6, 2.5, 2.5, 2.5], border: { type: "solid", color: "E3E6EA", pt: 1 } }
    );
    s.addText(`Volume d'alertes : le moteur de règles seul générerait ~${business.regles_seules.alertes_par_jour.toLocaleString("fr-FR")} alertes/jour, contre ${business.modele_ml.alertes_par_jour} avec le modèle - une réduction d'environ ${Math.round(business.regles_seules.alertes_par_jour / business.modele_ml.alertes_par_jour).toLocaleString("fr-FR")}x.`, {
      x: 0.6, y: 5.05, w: 11.9, h: 0.9, fontSize: 16, bold: true, color: MUTED, fontFace: "Calibri", italic: true, lineSpacingMultiple: 1.3,
    });
    footer(s, 16);
  }
  {
    const s = contentSlide("VALIDATION", "Tests et validation du scorer");
    const rows = [
      ["Structuring/Smurfing", "Fichier synthétique (1000 transactions, 70% normales / 30% avec vrais patterns statistiques)", "Alertes cohérentes avec le score moyen attendu par typologie"],
      ["Multi-scenarios", "Fichier combiné déclenchant simultanément les 3 modèles (test_full_scenarios.csv)", "12 alertes / 165 comptes, dont 3 en risque élevé"],
      ["Cohérence du pipeline", "Script dédié (diagnostic_structuring_vs_smurfing.py) rejouant le scoring et comparant aux métriques agrégées", "Écart expliqué - pas une régression du modèle"],
      ["Robustesse", "Upload d'un fichier CSV de grande taille via l'API de scoring", "Traitement complet, avertissement de temps affiché à l'utilisateur"],
      ["Plateforme (import)", "Excel, export français (« ; », virgule décimale), fichiers invalides, rôles et clé API", "Mapping et parsing corrects, erreurs explicites, accès refusé sans clé"],
    ];
    s.addTable(
      [
        [{ text: "Domaine", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } },
         { text: "Scénario testé", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } },
         { text: "Résultat", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } }],
        ...rows.map(r => r.map(v => ({ text: v, options: { bold: true, color: INK, fontFace: "Calibri", fontSize: 12.5, fill: { color: CARD }, valign: "middle" } }))),
      ],
      { x: 0.5, y: 2.15, w: 12.3, h: 4.1, colW: [2.4, 5.7, 4.2], border: { type: "solid", color: "E3E6EA", pt: 1 }, autoPage: false }
    );
    s.addText("Au-delà de la validation des 3 modèles sur SAML-D (out-of-time), le scorer et la plateforme font l'objet de tests dédiés plutôt que d'une vérification manuelle ponctuelle.", {
      x: 0.5, y: 6.4, w: 12.3, h: 0.6, fontSize: 14, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 17);
  }
  {
    const s = contentSlide("RÉALISATION", "Démonstration : la plateforme AML");
    s.addText([
      { text: "1. Import et mapping : ", options: { bold: true, color: GREEN } },
      { text: "un export bancaire au format français, colonnes reconnues automatiquement, contrôle qualité, profil enregistré.\n\n", options: {} },
      { text: "2. Scoring et alertes : ", options: { bold: true, color: GREEN } },
      { text: "seuils réglables, orchestration des 3 modèles, alerte à risque élevé expliquée (motif, règles, référence), escalade tracée.\n\n", options: {} },
      { text: "3. Monitoring et intégration : ", options: { bold: true, color: GREEN } },
      { text: "performance mesurée, dérive, précision terrain, paquet d'ingestion et appel de l'API en direct.", options: {} },
    ], { x: 0.6, y: 2.4, w: 11.8, h: 4.3, fontSize: 18, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.35, valign: "top" });
    footer(s, 18);
  }

  // -----------------------------------------------------------------
  // 7. CONCLUSION ET PERSPECTIVES
  // -----------------------------------------------------------------
  sectionDivider("05", "Conclusion et perspectives", "Bilan · Limites · Prochaines étapes", 19);
  {
    const s = contentSlide("CONCLUSION", "Bilan");
    s.addText([
      { text: "La question de faisabilité technique n'est plus ouverte pour les trois typologies cibles : chacune atteint, après validation par split temporel hors échantillon, un point de fonctionnement exploitable avec une réduction très significative du volume d'alertes.\n\n", options: {} },
      { text: "Deux erreurs méthodologiques réelles ont été détectées et corrigées en cours de route, documentées explicitement plutôt que masquées - une preuve de rigueur au moins aussi importante que les scores obtenus.\n\n", options: {} },
      { text: "Au-delà des modèles, une plateforme complète (interface SaaS, API, monitoring, exports d'ingestion) rend le résultat exploitable par un analyste et intégrable par une banque.", options: {} },
    ], { x: 0.6, y: 2.2, w: 11.8, h: 4.6, fontSize: 18, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.3, valign: "top" });
    footer(s, 20);
  }
  {
    const s = contentSlide("CONCLUSION", "Constats clés de l'étude");
    const constats = [
      "Les règles seules noient l'analyste",
      "Vérifier les résultats trop beaux évite un système biaisé",
      "Le droit marocain permet un ancrage réel, mais pas partout",
      "Aucune donnée bancaire marocaine réelle n'est accessible",
      "Les techniques récentes ne sont pas automatiquement meilleures",
      "Expliquer une alerte compte autant que la détecter",
      "Un modèle sans monitoring ni traçabilité n'est pas exploitable en banque",
      "Un résultat exploitable doit être prêt pour l'ingestion (schémas versionnés)",
    ];
    const colW = 5.95, gap = 0.3, rowH = 1.0, rowGap = 0.15, startX = 0.5, startY = 2.15;
    constats.forEach((title, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = startX + col * (colW + gap);
      const y = startY + row * (rowH + rowGap);
      s.addShape("roundRect", { x, y, w: colW, h: rowH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addShape("rect", { x, y, w: 0.08, h: rowH, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(title, { x: x + 0.3, y, w: colW - 0.55, h: rowH, fontSize: 17, bold: true, color: NAVY, fontFace: "Calibri", valign: "middle", lineSpacingMultiple: 1.1 });
    });
    footer(s, 21);
  }
  {
    const s = contentSlide("PERSPECTIVES", "Limites assumées et prochaines étapes");
    ["Données exclusivement synthétiques (SAML-D) - pas encore de validation sur données bancaires réelles",
     "Traitement par lots (batch) uniquement - pas de streaming, cohérent avec la nature multi-jours des signaux cibles",
     "Phases 2/3 nécessitent un accès institutionnel aux registres OMPIC/ANCFCC (pas d'API publique en masse)",
     "Recherche d'un partenariat bancaire pour un Proof of Value sur données réelles",
     "Dérive et précision terrain validées uniquement sur données synthétiques",
     "Authentification minimale et base SQLite : à remplacer (SSO, SGBD) en production"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 2.25 + i * 0.75, w: 11.6, h: 0.7, fontSize: 16, bold: true, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN }, valign: "top" });
      });
    footer(s, 22);
  }

  // -----------------------------------------------------------------
  // 8. MERCI
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: NAVY };
    s.addShape("ellipse", { x: -0.9, y: -0.9, w: 2.4, h: 2.4, fill: { color: GREEN }, line: { type: "none" } });
    s.addShape("ellipse", { x: 11.9, y: 6.0, w: 2.4, h: 2.4, fill: { color: GREEN }, line: { type: "none" } });
    s.addText("Merci pour votre attention", {
      x: 0.6, y: 3.2, w: 12.1, h: 1.0, fontSize: 36, bold: true, color: WHITE, fontFace: "Cambria", align: "center",
    });
    s.addText("Questions ?", {
      x: 0.6, y: 4.1, w: 12.1, h: 0.65, fontSize: 22, bold: true, color: "CADCFC", fontFace: "Calibri", align: "center",
    });
    s.addText(`${ETUDIANT}  ·  EMSI  ·  Adria Business & Technology`, {
      x: 0.6, y: 6.7, w: 12.1, h: 0.42, fontSize: 14, bold: true, color: "CADCFC", fontFace: "Calibri", align: "center",
    });
  }

  await pres.writeFile({ fileName: "../soutenance_EMSI.pptx" });
  console.log("Deck written: soutenance_EMSI.pptx");
})();
