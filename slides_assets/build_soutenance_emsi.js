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
const ENCADRANT_EMSI = "Mme Zineb BOUSBAA (Encadrante academique, EMSI)";

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "OUYHIA Ayoub - EMSI";
  pres.title = "Soutenance PFA - Detection AML par apprentissage automatique";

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
    if (withName) {
      s.addText(`${ETUDIANT}  ·  Soutenance — EMSI`, {
        x: 0.5, y: 7.05, w: 9.5, h: 0.32, fontSize: 11, bold: true, color: MUTED, fontFace: "Calibri",
      });
    }
    s.addText(String(n), { x: 12.5, y: 7.05, w: 0.7, h: 0.32, fontSize: 11, bold: true, color: MUTED, fontFace: "Calibri", align: "right" });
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
    s.addText("SOUTENANCE — PROJET DE FIN D'ANNEE", {
      x: 0.6, y: 1.5, w: 12, h: 0.38, fontSize: 15, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 3,
    });
    s.addText("Detection du blanchiment de capitaux par apprentissage automatique", {
      x: 0.6, y: 1.92, w: 12, h: 0.75, fontSize: 30, bold: true, color: NAVY, fontFace: "Cambria",
    });
    s.addShape("roundRect", { x: 0.6, y: 2.75, w: 12.1, h: 0.9, rectRadius: 0.04, fill: { color: WHITE }, line: { color: GREEN, width: 1.5 } });
    s.addText("Prototypes structuring/smurfing, cash-intensif et analyse de reseau", {
      x: 0.95, y: 2.75, w: 11.4, h: 0.9, fontSize: 18, bold: true, italic: true, color: NAVY, fontFace: "Cambria", valign: "middle",
    });
    s.addText([
      { text: "Presente par : ", options: { color: MUTED, bold: true } },
      { text: ETUDIANT, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.05, w: 8, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "Encadre par : ", options: { color: MUTED, bold: true } },
      { text: ENCADRANT_ADRIA, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.5, w: 10, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "                     ", options: { color: MUTED } },
      { text: ENCADRANT_EMSI, options: { bold: true, color: INK } },
    ], { x: 0.6, y: 4.92, w: 10, h: 0.42, fontSize: 16, fontFace: "Calibri" });
    s.addText([
      { text: "Formation : ", options: { color: MUTED, bold: true } },
      { text: "Ingenierie Informatique et Reseaux", options: { bold: true, color: INK } },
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
    s.addText("Plan de la presentation", { x: 1.0, y: 1.78, w: 8, h: 0.42, fontSize: 16, bold: true, italic: true, color: MUTED, fontFace: "Calibri" });
    const items = [
      ["01", "Introduction", "Cadre du stage · Objectif"],
      ["02", "Contexte general du projet", "Problematique · Feuille de route · Planning"],
      ["03", "Etude conceptuelle de la solution", "Architecture · Cas d'utilisation · 3 prototypes"],
      ["04", "Realisation et mise en oeuvre", "Outils · Resultats · Demonstration"],
      ["05", "Conclusion et perspectives", "Bilan · Limites · Prochaines etapes"],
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
      { text: "Adria Business & Technology souhaite developper une offre de detection du blanchiment de capitaux (AML) pour ses clients bancaires marocains, mais ne dispose d'aucune donnee bancaire reelle ni d'acces au core banking.\n\n", options: { breakLine: true } },
      { text: "Objectif du stage : ", options: { bold: true, color: GREEN } },
      { text: "demontrer la faisabilite technique de la detection par apprentissage automatique sur un jeu de donnees synthetique labellise (SAML-D, 9,5M transactions), avant tout investissement dans une integration bancaire reelle.", options: {} },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 3.8, fontSize: 19, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.4, valign: "top" });
    footer(s, 4);
  }

  // -----------------------------------------------------------------
  // 4. CONTEXTE GENERAL DU PROJET
  // -----------------------------------------------------------------
  sectionDivider("02", "Contexte general du projet", "Problematique · Feuille de route · Planning", 5);
  {
    const s = contentSlide("CONTEXTE", "Problematique");
    s.addText([
      { text: "Comment detecter des schemas de blanchiment de capitaux sans disposer de donnees bancaires marocaines reelles, tout en produisant un volume d'alertes exploitable par une equipe de conformite aux ressources limitees ?\n\n", options: {} },
      { text: "Questions cles :", options: { bold: true, color: GREEN } },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 1.7, fontSize: 18, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.3 });
    ["Les typologies de blanchiment (structuring, cash-intensif, reseau) sont-elles apprenables par un modele supervise ?",
     "Un modele ML reduit-il reellement le volume d'alertes par rapport a un moteur de regles seul ?",
     "Peut-on ancrer les regles metier sur des references reglementaires marocaines reelles plutot que sur des hypotheses ?"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 3.95 + i * 0.92, w: 11, h: 0.82, fontSize: 16.5, bold: true, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN } });
      });
    footer(s, 6);
  }
  {
    const s = contentSlide("CONTEXTE", "Objectifs et feuille de route");
    const steps = [
      ["Phase 1 (ce stage)", "Structuring/Smurfing, cash-intensif, analyse de reseau"],
      ["Phase 2", "Personnes Politiquement Exposees / notaires"],
      ["Phase 3", "Societes ecrans / immobilier (registres OMPIC/ANCFCC)"],
    ];
    const cardW = 3.9, gap = 0.25, startX = 0.6, y = 2.6;
    steps.forEach((st, i) => {
      const x = startX + i * (cardW + gap);
      s.addShape("roundRect", { x, y, w: cardW, h: 2.6, rectRadius: 0.08, fill: { color: i === 0 ? GREEN : CARD }, line: { type: "none" } });
      s.addText(st[0], { x: x + 0.25, y: y + 0.3, w: cardW - 0.5, h: 0.65, fontSize: 18, bold: true, color: i === 0 ? WHITE : NAVY, fontFace: "Calibri" });
      s.addText(st[1], { x: x + 0.25, y: y + 1.05, w: cardW - 0.5, h: 1.4, fontSize: 15, bold: true, color: i === 0 ? WHITE : INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Ce rapport couvre exclusivement la Phase 1, etendue en cours de stage a trois prototypes.", {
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
    s.addText("CONTEXTE", { x: 0.5, y: 0.75, w: 11, h: 0.3, fontSize: 12, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 2 });
    s.addText("Planning detaille du stage (8 semaines)", { x: 0.5, y: 1.0, w: 12.2, h: 0.55, fontSize: 22, bold: true, color: NAVY, fontFace: "Cambria", margin: 0 });
    // Diagramme de Gantt detaille (sous-taches par phase), genere avec la meme methode
    // que le reste des schemas (charts/schema_planification_detaillee.png).
    const imgH = 5.35, imgW = imgH * 4465 / 3335;
    s.addImage({ path: "../charts/schema_planification_detaillee.png", x: (13.33 - imgW) / 2, y: 1.6, w: imgW, h: imgH });
    footer(s, 8);
  }

  // -----------------------------------------------------------------
  // 5. ETUDE CONCEPTUELLE
  // -----------------------------------------------------------------
  sectionDivider("03", "Etude conceptuelle de la solution", "Architecture · Cas d'utilisation · 3 prototypes", 9);
  {
    const s = contentSlide("CONCEPTION", "Architecture generale du pipeline");
    const steps = ["Chargement +\ndetection colonnes", "Feature\nengineering", "Regles metier\n(R1-R12, RM1/RM2)", "Entrainement\nXGBoost", "Seuil de decision\noptimise", "Export dashboard\n+ API"];
    const w = 1.95, gap = 0.12, startX = 0.5, y = 3.1;
    steps.forEach((t, i) => {
      const x = startX + i * (w + gap);
      s.addShape("roundRect", { x, y, w, h: 1.6, rectRadius: 0.06, fill: { color: i % 2 === 0 ? NAVY : GREEN }, line: { type: "none" } });
      s.addText(t, { x: x + 0.08, y: y + 0.15, w: w - 0.16, h: 1.3, fontSize: 13, bold: true, color: WHITE, fontFace: "Calibri", align: "center", valign: "middle" });
    });
    s.addText("Architecture commune aux 3 prototypes - fonctions partagees par import plutot que dupliquees.", {
      x: 0.5, y: 5.1, w: 12, h: 0.5, fontSize: 15, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 10);
  }
  {
    const s = contentSlide("CONCEPTION", "Architecture logicielle en couches");
    // Meme diagramme que le rapport de stage (charts/schema_architecture_couches.png, ratio 1396x999).
    const imgH = 4.65, imgW = imgH * 1688 / 1227;
    s.addImage({ path: "../charts/schema_architecture_couches.png", x: (13.33 - imgW) / 2, y: 2.3, w: imgW, h: imgH });
    footer(s, 11);
  }
  {
    const s = contentSlide("CONCEPTION", "Diagramme de cas d'utilisation");
    // Meme diagramme que le rapport de stage (charts/schema_cas_utilisation.png, ratio 1290x895).
    const imgH = 4.65, imgW = imgH * 1560 / 1143;
    s.addImage({ path: "../charts/schema_cas_utilisation.png", x: (13.33 - imgW) / 2, y: 2.3, w: imgW, h: imgH });
    footer(s, 12);
  }
  {
    const s = contentSlide("CONCEPTION", "Trois prototypes complementaires, pas un modele unique");
    const cols = [
      ["Structuring / Smurfing", "Comportement individuel dans le temps : fractionnement pres d'un seuil, multiplicite d'emetteurs."],
      ["Cash-intensif", "Frequence et cumul des operations especes, seuils calibres sur le CGI marocain."],
      ["Reseau / Graphe", "Position du compte dans le graphe des transactions : cycles, fan-in, fan-out."],
    ];
    const colW = 3.9, gap = 0.25, startX = 0.6, y = 2.5;
    cols.forEach((c, i) => {
      const x = startX + i * (colW + gap);
      s.addShape("roundRect", { x, y, w: colW, h: 2.4, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addShape("rect", { x, y, w: colW, h: 0.08, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(c[0], { x: x + 0.25, y: y + 0.3, w: colW - 0.5, h: 0.65, fontSize: 17, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(c[1], { x: x + 0.25, y: y + 1.0, w: colW - 0.5, h: 1.3, fontSize: 14, bold: true, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Orchestration de 3 detecteurs specialises - fusionner degraderait la precision par typologie (constate empiriquement).", {
      x: 0.6, y: 5.15, w: 11.8, h: 0.5, fontSize: 15, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 13);
  }

  // -----------------------------------------------------------------
  // 6. REALISATION ET MISE EN OEUVRE
  // -----------------------------------------------------------------
  sectionDivider("04", "Realisation et mise en oeuvre", "Outils \u00b7 Resultats \u00b7 Demonstration", 14);
  {
    const s = contentSlide("REALISATION", "Outils de developpement");
    const tools = [
      ["python", "Python", "Traitement des donnees"],
      ["pandas", "Pandas", "9,5M transactions"],
      ["numpy", "NumPy", "Calculs vectorises"],
      ["scikitlearn", "scikit-learn", "Validation, calibration"],
      ["xgboost", "XGBoost", "Modele de classification"],
      ["networkx", "NetworkX", "Graphe et proprietes"],
      ["flask", "Flask", "API de scoring"],
      ["javascript", "JavaScript", "Dashboard interactif"],
      ["googlegemini", "Google Gemini", "Explications en langage naturel"],
    ];
    const cardW = 3.95, cardH = 1.35, gapX = 0.2, gapY = 0.18, startX = 0.5, startY = 2.15;
    tools.forEach((t, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      s.addShape("roundRect", { x, y, w: cardW, h: cardH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addImage({ path: `logos/${t[0]}.png`, x: x + 0.18, y: y + cardH / 2 - 0.4, w: 0.8, h: 0.8 });
      s.addText(t[1], { x: x + 1.15, y: y + 0.2, w: cardW - 1.3, h: 0.5, fontSize: 18, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(t[2], { x: x + 1.15, y: y + 0.72, w: cardW - 1.3, h: 0.5, fontSize: 13.5, bold: true, color: INK, fontFace: "Calibri", valign: "top" });
    });
    footer(s, 15);
  }
  {
    const s = contentSlide("RESULTATS", "Les trois prototypes, valides par split temporel");
    const rows = [
      ["Structuring/Smurfing", `${(metrics.precision * 100).toFixed(1)}%`, `${(metrics.recall * 100).toFixed(1)}%`, `${metrics.n_alerts_model}`],
      ["Cash-intensif", `${(metricsCash.precision * 100).toFixed(1)}%`, `${(metricsCash.recall * 100).toFixed(1)}%`, `${metricsCash.n_alerts_model}`],
      ["Reseau / Graphe", `${(metricsReseau.precision * 100).toFixed(1)}%`, `${(metricsReseau.recall * 100).toFixed(1)}%`, `${metricsReseau.n_alerts_model}`],
    ];
    s.addTable(
      [
        [{ text: "Prototype", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Precision", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Rappel", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } },
         { text: "Alertes generees", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 17 } }],
        ...rows.map(r => r.map(v => ({ text: v, options: { bold: true, color: INK, fontFace: "Calibri", fontSize: 17, fill: { color: CARD } } }))),
      ],
      { x: 0.6, y: 2.5, w: 12.1, h: 2.2, colW: [4.6, 2.5, 2.5, 2.5], border: { type: "solid", color: "E3E6EA", pt: 1 } }
    );
    s.addText(`Volume d'alertes : le moteur de regles seul genererait ~${business.regles_seules.alertes_par_jour.toLocaleString("fr-FR")} alertes/jour, contre ${business.modele_ml.alertes_par_jour} avec le modele - une reduction d'environ ${Math.round(business.regles_seules.alertes_par_jour / business.modele_ml.alertes_par_jour).toLocaleString("fr-FR")}x.`, {
      x: 0.6, y: 5.05, w: 11.9, h: 0.9, fontSize: 16, bold: true, color: MUTED, fontFace: "Calibri", italic: true, lineSpacingMultiple: 1.3,
    });
    footer(s, 16);
  }
  {
    const s = contentSlide("VALIDATION", "Tests et validation du scorer");
    const rows = [
      ["Structuring/Smurfing", "Fichier synthetique (1000 transactions, 70% normales / 30% avec vrais patterns statistiques)", "Alertes coherentes avec le score moyen attendu par typologie"],
      ["Multi-scenarios", "Fichier combine declenchant simultanement les 3 modeles (test_full_scenarios.csv)", "12 alertes / 165 comptes, dont 3 en risque eleve"],
      ["Coherence du pipeline", "Script dedie (diagnostic_structuring_vs_smurfing.py) rejouant le scoring et comparant aux metriques agregees", "Ecart explique - pas une regression du modele"],
      ["Robustesse", "Upload d'un fichier CSV de grande taille via l'API de scoring", "Traitement complet, avertissement de temps affiche a l'utilisateur"],
    ];
    s.addTable(
      [
        [{ text: "Domaine", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } },
         { text: "Scenario teste", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } },
         { text: "Resultat", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 15 } }],
        ...rows.map(r => r.map(v => ({ text: v, options: { bold: true, color: INK, fontFace: "Calibri", fontSize: 13.5, fill: { color: CARD }, valign: "middle" } }))),
      ],
      { x: 0.5, y: 2.3, w: 12.3, h: 3.9, colW: [2.4, 5.7, 4.2], border: { type: "solid", color: "E3E6EA", pt: 1 }, autoPage: false }
    );
    s.addText("Au-dela de la validation des 3 modeles sur SAML-D (out-of-time), le scorer a la demande fait l'objet de tests dedies plutot que d'une verification manuelle ponctuelle.", {
      x: 0.5, y: 6.4, w: 12.3, h: 0.6, fontSize: 14, bold: true, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 17);
  }
  {
    const s = contentSlide("REALISATION", "Demonstration : dashboard et scorer");
    s.addText([
      { text: "Dashboard unifie : ", options: { bold: true, color: GREEN } },
      { text: "indicateurs par prototype, alertes prioritaires expliquees, export PDF.\n\n", options: {} },
      { text: "Scorer un fichier : ", options: { bold: true, color: GREEN } },
      { text: "import CSV, orchestration automatique des 3 modeles, alertes classees par scenario avec motif explicite (regle CGI, comptage d'emetteurs, taille de cycle) - sans reentrainement.\n\n", options: {} },
      { text: "Precision : ", options: { bold: true, color: GREEN } },
      { text: "seuls les comptes depassant reellement le seuil de decision d'au moins un modele remontent comme alerte.", options: {} },
    ], { x: 0.6, y: 2.4, w: 11.8, h: 4.3, fontSize: 18, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.35, valign: "top" });
    footer(s, 18);
  }

  // -----------------------------------------------------------------
  // 7. CONCLUSION ET PERSPECTIVE
  // -----------------------------------------------------------------
  sectionDivider("05", "Conclusion et perspectives", "Bilan · Limites · Prochaines etapes", 19);
  {
    const s = contentSlide("CONCLUSION", "Bilan");
    s.addText([
      { text: "La question de faisabilite technique n'est plus ouverte pour les trois typologies cibles : chacune atteint, apres validation par split temporel hors echantillon, un point de fonctionnement exploitable avec une reduction tres significative du volume d'alertes.\n\n", options: {} },
      { text: "Deux erreurs methodologiques reelles ont ete detectees et corrigees en cours de route, documentees explicitement plutot que masquees - une preuve de rigueur au moins aussi importante que les scores obtenus.", options: {} },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 3.3, fontSize: 19, bold: true, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.35, valign: "top" });
    footer(s, 20);
  }
  {
    const s = contentSlide("CONCLUSION", "Constats cles de l'etude");
    const constats = [
      "Les regles seules noient l'analyste",
      "Verifier les resultats trop beaux evite un systeme biaise",
      "Le droit marocain permet un ancrage reel, mais pas partout",
      "Aucune donnee bancaire marocaine reelle n'est accessible",
      "Les techniques recentes ne sont pas automatiquement meilleures",
      "Expliquer une alerte compte autant que la detecter",
    ];
    const colW = 5.95, gap = 0.3, rowH = 1.35, rowGap = 0.22, startX = 0.5, startY = 2.15;
    constats.forEach((title, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = startX + col * (colW + gap);
      const y = startY + row * (rowH + rowGap);
      s.addShape("roundRect", { x, y, w: colW, h: rowH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addShape("rect", { x, y, w: 0.08, h: rowH, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(title, { x: x + 0.3, y, w: colW - 0.55, h: rowH, fontSize: 19, bold: true, color: NAVY, fontFace: "Calibri", valign: "middle", lineSpacingMultiple: 1.15 });
    });
    footer(s, 21);
  }
  {
    const s = contentSlide("PERSPECTIVES", "Limites assumees et prochaines etapes");
    ["Donnees exclusivement synthetiques (SAML-D) - pas encore de validation sur donnees bancaires reelles",
     "Traitement par lots (batch) uniquement - pas de streaming, coherent avec la nature multi-jours des signaux cibles",
     "Phases 2/3 necessitent un acces institutionnel aux registres OMPIC/ANCFCC (pas d'API publique en masse)",
     "Recherche d'un partenariat bancaire pour un Proof of Value sur donnees reelles"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 2.5 + i * 1.05, w: 11, h: 0.95, fontSize: 17, bold: true, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN }, valign: "top" });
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
