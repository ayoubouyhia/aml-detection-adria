const pptxgen = require("pptxgenjs");
const fs = require("fs");

const metrics = JSON.parse(fs.readFileSync("../metrics.json", "utf-8"));
const metricsCash = JSON.parse(fs.readFileSync("../metrics_cash_intensif.json", "utf-8"));
const metricsReseau = JSON.parse(fs.readFileSync("../metrics_reseau.json", "utf-8"));
const business = JSON.parse(fs.readFileSync("../business_value.json", "utf-8"));

const NAVY = "041C40";
const GREEN = "0E933F";
const WHITE = "FFFFFF";
const INK = "0B0B0B";
const MUTED = "52514E";
const CARD = "F2F7F4";
const LOGO = "../shared_assets/emsi_logo.png";

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "OUYHIA Ayoub - EMSI";
  pres.title = "Soutenance PFA - Detection AML par apprentissage automatique";

  function logo(s) {
    s.addImage({ path: LOGO, x: 0.35, y: 0.3, w: 2.1, h: 0.46 });
  }
  function deco(s) {
    s.addShape("ellipse", { x: -0.7, y: -0.7, w: 1.6, h: 1.6, fill: { color: GREEN }, line: { type: "none" } });
    s.addShape("ellipse", { x: 12.2, y: 6.4, w: 2.0, h: 2.0, fill: { color: GREEN }, line: { type: "none" } });
  }
  function footer(s, n) {
    s.addText(String(n), { x: 12.6, y: 7.1, w: 0.6, h: 0.3, fontSize: 10, color: MUTED, fontFace: "Calibri", align: "right" });
  }
  function sectionDivider(title) {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addShape("rect", { x: 10.85, y: 0, w: 2.48, h: 0.65, fill: { color: GREEN }, line: { type: "none" } });
    s.addShape("rect", { x: 10.85, y: 6.85, w: 2.48, h: 0.65, fill: { color: GREEN }, line: { type: "none" } });
    s.addText(title, {
      x: 1.0, y: 3.1, w: 9.5, h: 1.2, fontSize: 34, bold: true, color: NAVY, fontFace: "Cambria", charSpacing: 3,
    });
    return s;
  }
  function contentSlide(kicker, title) {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addText(kicker, { x: 0.5, y: 0.95, w: 11, h: 0.3, fontSize: 12, bold: true, color: GREEN, fontFace: "Calibri", charSpacing: 2 });
    s.addText(title, { x: 0.5, y: 1.25, w: 12.2, h: 0.8, fontSize: 26, bold: true, color: NAVY, fontFace: "Cambria", margin: 0 });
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
    s.addText("Soutenance du projet de fin d'annee", {
      x: 0.6, y: 2.2, w: 12, h: 0.6, fontSize: 30, bold: true, color: NAVY, fontFace: "Cambria",
    });
    s.addShape("roundRect", { x: 0.6, y: 3.0, w: 12.1, h: 1.5, rectRadius: 0.04, fill: { color: WHITE }, line: { color: GREEN, width: 1.5 } });
    s.addText("Detection du blanchiment de capitaux par apprentissage automatique : prototypes structuring/smurfing, cash-intensif et analyse de reseau", {
      x: 0.95, y: 3.2, w: 11.4, h: 1.1, fontSize: 18, color: NAVY, fontFace: "Cambria", valign: "middle",
    });
    s.addText([
      { text: "Presente par : ", options: { color: MUTED } },
      { text: "OUYHIA Ayoub", options: { bold: true, color: INK } },
    ], { x: 0.6, y: 5.3, w: 6, h: 0.4, fontSize: 14, fontFace: "Calibri" });
    s.addText([
      { text: "Encadre par : ", options: { color: MUTED } },
      { text: "M. Taha BEN-ABBOU (Adria Business & Technology)", options: { bold: true, color: INK } },
    ], { x: 0.6, y: 5.75, w: 8, h: 0.4, fontSize: 14, fontFace: "Calibri" });
    s.addText("2025-2026", { x: 0.6, y: 6.7, w: 3, h: 0.4, fontSize: 14, bold: true, color: NAVY, fontFace: "Calibri" });
  }

  // -----------------------------------------------------------------
  // 2. PLAN
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    logo(s);
    s.addShape("ellipse", { x: -0.9, y: -0.9, w: 2.2, h: 2.2, fill: { color: GREEN }, line: { type: "none" } });
    s.addText("Plan", { x: 1.0, y: 1.6, w: 6, h: 0.9, fontSize: 40, bold: true, color: NAVY, fontFace: "Cambria" });
    const items = ["Introduction", "Contexte general du projet", "Etude conceptuelle de la solution", "Realisation et mise en oeuvre", "Conclusion et perspectives"];
    let y = 2.9;
    items.forEach(it => {
      s.addShape("triangle", { x: 1.0, y: y + 0.06, w: 0.22, h: 0.22, fill: { color: GREEN }, line: { type: "none" }, rotate: 90 });
      s.addText(it, { x: 1.4, y, w: 8, h: 0.4, fontSize: 17, color: NAVY, fontFace: "Cambria" });
      y += 0.72;
    });
  }

  // -----------------------------------------------------------------
  // 3. INTRODUCTION
  // -----------------------------------------------------------------
  sectionDivider("INTRODUCTION");
  {
    const s = contentSlide("INTRODUCTION", "Contexte et objectif du stage");
    s.addText([
      { text: "Adria Business & Technology souhaite developper une offre de detection du blanchiment de capitaux (AML) pour ses clients bancaires marocains, mais ne dispose d'aucune donnee bancaire reelle ni d'acces au core banking.\n\n", options: { breakLine: true } },
      { text: "Objectif du stage : ", options: { bold: true, color: GREEN } },
      { text: "demontrer la faisabilite technique de la detection par apprentissage automatique sur un jeu de donnees synthetique labellise (SAML-D, 9,5M transactions), avant tout investissement dans une integration bancaire reelle.", options: {} },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 3.5, fontSize: 16, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.4, valign: "top" });
    footer(s, 4);
  }

  // -----------------------------------------------------------------
  // 4. CONTEXTE GENERAL DU PROJET
  // -----------------------------------------------------------------
  sectionDivider("CONTEXTE GENERAL\nDU PROJET");
  {
    const s = contentSlide("CONTEXTE", "Problematique");
    s.addText([
      { text: "Comment detecter des schemas de blanchiment de capitaux sans disposer de donnees bancaires marocaines reelles, tout en produisant un volume d'alertes exploitable par une equipe de conformite aux ressources limitees ?\n\n", options: {} },
      { text: "Questions cles :", options: { bold: true, color: GREEN } },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 1.6, fontSize: 16, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.35 });
    ["Les typologies de blanchiment (structuring, cash-intensif, reseau) sont-elles apprenables par un modele supervise ?",
     "Un modele ML reduit-il reellement le volume d'alertes par rapport a un moteur de regles seul ?",
     "Peut-on ancrer les regles metier sur des references reglementaires marocaines reelles plutot que sur des hypotheses ?"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 3.85 + i * 0.75, w: 11, h: 0.65, fontSize: 14.5, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN } });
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
      s.addText(st[0], { x: x + 0.25, y: y + 0.3, w: cardW - 0.5, h: 0.6, fontSize: 16, bold: true, color: i === 0 ? WHITE : NAVY, fontFace: "Calibri" });
      s.addText(st[1], { x: x + 0.25, y: y + 1.0, w: cardW - 0.5, h: 1.4, fontSize: 13, color: i === 0 ? WHITE : INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Ce rapport couvre exclusivement la Phase 1, etendue en cours de stage a trois prototypes.", {
      x: 0.6, y: 5.6, w: 11.8, h: 0.5, fontSize: 13, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 7);
  }
  {
    const s = contentSlide("CONTEXTE", "Planning du stage (8 semaines)");
    const phases = [
      ["S1-2", "Etat des lieux et cadrage"],
      ["S3-4", "Structuring/Smurfing"],
      ["S5-6", "Cash-intensif et Reseau"],
      ["S7-8", "Consolidation et redaction"],
    ];
    const w = 2.85, gap = 0.2, startX = 0.6, y = 3.0;
    phases.forEach((p, i) => {
      const x = startX + i * (w + gap);
      s.addShape("roundRect", { x, y, w, h: 1.3, rectRadius: 0.06, fill: { color: GREEN }, line: { type: "none" } });
      s.addText(p[0], { x, y: y + 0.15, w, h: 0.4, fontSize: 15, bold: true, color: WHITE, fontFace: "Cambria", align: "center" });
      s.addText(p[1], { x: x + 0.15, y: y + 0.6, w: w - 0.3, h: 0.6, fontSize: 11.5, color: WHITE, fontFace: "Calibri", align: "center", valign: "top" });
      if (i < 3) s.addShape("rightArrow", { x: x + w + 0.02, y: y + 0.5, w: 0.16, h: 0.3, fill: { color: NAVY }, line: { type: "none" } });
    });
    footer(s, 8);
  }

  // -----------------------------------------------------------------
  // 5. ETUDE CONCEPTUELLE
  // -----------------------------------------------------------------
  sectionDivider("ETUDE CONCEPTUELLE\nDE LA SOLUTION");
  {
    const s = contentSlide("CONCEPTION", "Architecture generale du pipeline");
    const steps = ["Chargement +\ndetection colonnes", "Feature\nengineering", "Regles metier\n(R1-R12, RM1/RM2)", "Entrainement\nXGBoost", "Seuil de decision\noptimise", "Export dashboard\n+ API"];
    const w = 1.95, gap = 0.12, startX = 0.5, y = 3.1;
    steps.forEach((t, i) => {
      const x = startX + i * (w + gap);
      s.addShape("roundRect", { x, y, w, h: 1.6, rectRadius: 0.06, fill: { color: i % 2 === 0 ? NAVY : GREEN }, line: { type: "none" } });
      s.addText(t, { x: x + 0.08, y: y + 0.15, w: w - 0.16, h: 1.3, fontSize: 11, bold: true, color: WHITE, fontFace: "Calibri", align: "center", valign: "middle" });
    });
    s.addText("Architecture commune aux 3 prototypes - fonctions partagees par import plutot que dupliquees.", {
      x: 0.5, y: 5.1, w: 12, h: 0.5, fontSize: 13, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 10);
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
      s.addText(c[0], { x: x + 0.25, y: y + 0.3, w: colW - 0.5, h: 0.6, fontSize: 15, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(c[1], { x: x + 0.25, y: y + 0.95, w: colW - 0.5, h: 1.3, fontSize: 12, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    s.addText("Orchestration de 3 detecteurs specialises - fusionner degraderait la precision par typologie (constate empiriquement).", {
      x: 0.6, y: 5.15, w: 11.8, h: 0.5, fontSize: 13, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, 11);
  }

  // -----------------------------------------------------------------
  // 6. REALISATION ET MISE EN OEUVRE
  // -----------------------------------------------------------------
  sectionDivider("REALISATION ET\nMISE EN OEUVRE");
  {
    const s = contentSlide("REALISATION", "Outils de developpement");
    const tools = [
      ["Python / Pandas / NumPy", "Traitement des 9,5M transactions, feature engineering sur fenetres glissantes"],
      ["XGBoost / scikit-learn", "Modelisation, validation, courbe precision-rappel, calibration"],
      ["NetworkX", "Construction du graphe et calcul des proprietes structurelles"],
      ["Flask + JavaScript", "API de scoring et dashboard unifie"],
    ];
    let y = 2.4;
    tools.forEach(t => {
      s.addText(t[0], { x: 0.6, y, w: 4.2, h: 0.6, fontSize: 14.5, bold: true, color: GREEN, fontFace: "Calibri" });
      s.addText(t[1], { x: 4.9, y, w: 7.5, h: 0.6, fontSize: 13.5, color: INK, fontFace: "Calibri", valign: "top" });
      y += 0.85;
    });
    footer(s, 13);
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
        [{ text: "Prototype", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 14 } },
         { text: "Precision", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 14 } },
         { text: "Rappel", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 14 } },
         { text: "Alertes generees", options: { bold: true, color: WHITE, fill: { color: NAVY }, fontFace: "Calibri", fontSize: 14 } }],
        ...rows.map(r => r.map(v => ({ text: v, options: { color: INK, fontFace: "Calibri", fontSize: 14, fill: { color: CARD } } }))),
      ],
      { x: 0.6, y: 2.5, w: 12.1, h: 2.0, colW: [4.6, 2.5, 2.5, 2.5], border: { type: "solid", color: "E3E6EA", pt: 1 } }
    );
    s.addText(`Volume d'alertes : le moteur de regles seul genererait ~${business.regles_seules.alertes_par_jour.toLocaleString("fr-FR")} alertes/jour, contre ${business.modele_ml.alertes_par_jour} avec le modele - une reduction d'environ ${Math.round(business.regles_seules.alertes_par_jour / business.modele_ml.alertes_par_jour).toLocaleString("fr-FR")}x.`, {
      x: 0.6, y: 4.9, w: 11.9, h: 0.8, fontSize: 14, color: MUTED, fontFace: "Calibri", italic: true, lineSpacingMultiple: 1.3,
    });
    footer(s, 14);
  }
  {
    const s = contentSlide("RESULTATS", "Deux erreurs methodologiques detectees et corrigees");
    const cases = [
      ["Seuil de decision degrade (cash-intensif)", "Un plancher de rappel repris du prototype 1 forcait un point de fonctionnement inexploitable (0,1% precision, 510 441 alertes). Retire et documente plutot que masque."],
      ["Fuite de donnees temporelle (reseau)", "Le graphe etait construit sur tout le fichier avant le split - resultat suspect (100% precision). Corrige : graphe construit uniquement sur les transactions anterieures a la coupure."],
    ];
    const w = 5.85, gap = 0.3, startX = 0.6, y = 2.5;
    cases.forEach((c, i) => {
      const x = startX + i * (w + gap);
      s.addShape("roundRect", { x, y, w, h: 3.0, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addText(c[0], { x: x + 0.3, y: y + 0.3, w: w - 0.6, h: 0.9, fontSize: 15, bold: true, color: NAVY, fontFace: "Calibri", valign: "top" });
      s.addText(c[1], { x: x + 0.3, y: y + 1.2, w: w - 0.6, h: 1.6, fontSize: 12.5, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    });
    footer(s, 15);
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
    ], { x: 0.6, y: 2.4, w: 11.8, h: 4.0, fontSize: 15.5, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.4, valign: "top" });
    footer(s, 16);
  }

  // -----------------------------------------------------------------
  // 7. CONCLUSION ET PERSPECTIVE
  // -----------------------------------------------------------------
  sectionDivider("CONCLUSION ET\nPERSPECTIVE");
  {
    const s = contentSlide("CONCLUSION", "Bilan");
    s.addText([
      { text: "La question de faisabilite technique n'est plus ouverte pour les trois typologies cibles : chacune atteint, apres validation par split temporel hors echantillon, un point de fonctionnement exploitable avec une reduction tres significative du volume d'alertes.\n\n", options: {} },
      { text: "Deux erreurs methodologiques reelles ont ete detectees et corrigees en cours de route, documentees explicitement plutot que masquees - une preuve de rigueur au moins aussi importante que les scores obtenus.", options: {} },
    ], { x: 0.6, y: 2.3, w: 11.8, h: 3.0, fontSize: 16, color: INK, fontFace: "Calibri", lineSpacingMultiple: 1.4, valign: "top" });
    footer(s, 18);
  }
  {
    const s = contentSlide("PERSPECTIVES", "Limites assumees et prochaines etapes");
    ["Donnees exclusivement synthetiques (SAML-D) - pas encore de validation sur donnees bancaires reelles",
     "Traitement par lots (batch) uniquement - pas de streaming, coherent avec la nature multi-jours des signaux cibles",
     "Phases 2/3 necessitent un acces institutionnel aux registres OMPIC/ANCFCC (pas d'API publique en masse)",
     "Recherche d'un partenariat bancaire pour un Proof of Value sur donnees reelles"]
      .forEach((t, i) => {
        s.addText(t, { x: 0.9, y: 2.5 + i * 0.85, w: 11, h: 0.75, fontSize: 14.5, color: INK, fontFace: "Calibri", bullet: { code: "2022", color: GREEN }, valign: "top" });
      });
    footer(s, 19);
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
      x: 0.6, y: 4.1, w: 12.1, h: 0.6, fontSize: 18, color: "CADCFC", fontFace: "Calibri", align: "center",
    });
  }

  await pres.writeFile({ fileName: "../soutenance_EMSI.pptx" });
  console.log("Deck written: soutenance_EMSI.pptx");
})();
