const pptxgen = require("pptxgenjs");
const fs = require("fs");

const metrics = JSON.parse(fs.readFileSync("../metrics.json", "utf-8"));
const business = JSON.parse(fs.readFileSync("../business_value.json", "utf-8"));
const metricsCash = JSON.parse(fs.readFileSync("../metrics_cash_intensif.json", "utf-8"));
const metricsReseau = JSON.parse(fs.readFileSync("../metrics_reseau.json", "utf-8"));

const NAVY = "1E2761";
const ICE = "CADCFC";
const ORANGE = "EB6834";
const WHITE = "FFFFFF";
const INK = "0B0B0B";
const MUTED = "52514E";
const CARD = "F4F6FB";

const CHARTS = "../charts/";
const ICONS = "./";

function newPres() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.3 x 7.5
  pres.author = "Adria Business & Technology - Stage AML";
  pres.title = "Detection de blanchiment - Structuring / Smurfing";
  return pres;
}

function iconCircle(slide, iconPath, x, y, d, bg) {
  slide.addShape("ellipse", { x, y, w: d, h: d, fill: { color: bg }, line: { type: "none" } });
  const pad = d * 0.26;
  slide.addImage({ path: iconPath, x: x + pad / 2, y: y + pad / 2, w: d - pad, h: d - pad });
}

function footer(slide, pageLabel) {
  slide.addText(pageLabel, {
    x: 0.5, y: 7.12, w: 6, h: 0.3, fontSize: 9, color: MUTED, fontFace: "Calibri",
  });
  slide.addText("Adria Business & Technology - Detection AML", {
    x: 7.3, y: 7.12, w: 5.5, h: 0.3, fontSize: 9, color: MUTED, fontFace: "Calibri", align: "right",
  });
}

function titleBlock(slide, kicker, title, opts = {}) {
  const color = opts.color || NAVY;
  if (kicker) {
    slide.addText(kicker.toUpperCase(), {
      x: 0.6, y: 0.42, w: 11, h: 0.3, fontSize: 12, bold: true, color: ORANGE,
      fontFace: "Calibri", charSpacing: 2,
    });
  }
  slide.addText(title, {
    x: 0.6, y: kicker ? 0.72 : 0.5, w: 12.1, h: 0.9, fontSize: 30, bold: true, color,
    fontFace: "Cambria", margin: 0,
  });
}

(async () => {
  const pres = newPres();

  // ---------------------------------------------------------------
  // 1. TITRE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: NAVY };
    iconCircle(s, ICONS + "shield.png", 0.9, 0.75, 0.9, "2A3B7D");
    s.addText("DETECTION DE BLANCHIMENT DE CAPITAUX", {
      x: 0.6, y: 2.65, w: 12, h: 0.4, fontSize: 14, bold: true, color: ORANGE,
      fontFace: "Calibri", charSpacing: 2,
    });
    s.addText("Structuring & Smurfing", {
      x: 0.6, y: 3.05, w: 12, h: 1.1, fontSize: 46, bold: true, color: WHITE, fontFace: "Cambria", margin: 0,
    });
    s.addText("Prototype de detection par Machine Learning - valide de bout en bout", {
      x: 0.6, y: 4.05, w: 11, h: 0.5, fontSize: 18, color: ICE, fontFace: "Calibri",
    });
    s.addText("Stage Adria Business & Technology", {
      x: 0.6, y: 6.6, w: 8, h: 0.4, fontSize: 13, color: ICE, fontFace: "Calibri",
    });
  }

  // ---------------------------------------------------------------
  // 2. CONTEXTE & OBJECTIF
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Contexte", "Prouver que le ML detecte, ET que c'est exploitable par une banque");

    iconCircle(s, ICONS + "target.png", 0.7, 1.85, 0.75, CARD);
    s.addText([
      { text: "Objectif du stage (2 mois) : ", options: { bold: true, color: NAVY } },
      { text: "demontrer qu'un modele de Machine Learning peut detecter des typologies de blanchiment marocaines, avec un resultat concretement exploitable par une banque - pas un simple score academique.", options: { color: INK } },
    ], { x: 1.75, y: 1.8, w: 10.8, h: 1.1, fontSize: 15, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });

    const phases = [
      { n: "Phase 1", d: "Structuring / Smurfing\n(cash-intensif) - CE PROTOTYPE", active: true },
      { n: "Phase 2", d: "PEP / notaires", active: false },
      { n: "Phase 3", d: "Societes ecrans / immobilier\n(registres OMPIC/ANCFCC)", active: false },
    ];
    const cardW = 3.85, gap = 0.3, startX = 0.7, y = 3.4;
    phases.forEach((p, i) => {
      const x = startX + i * (cardW + gap);
      s.addShape("roundRect", {
        x, y, w: cardW, h: 2.6, rectRadius: 0.08,
        fill: { color: p.active ? NAVY : CARD }, line: { type: "none" },
        shadow: p.active ? { type: "outer", color: "1E2761", opacity: 0.35, blur: 8, offset: 3, angle: 90 } : undefined,
      });
      s.addText(p.n, { x: x + 0.25, y: y + 0.25, w: cardW - 0.5, h: 0.4, fontSize: 15, bold: true, color: p.active ? ORANGE : NAVY, fontFace: "Calibri" });
      s.addText(p.d, { x: x + 0.25, y: y + 0.75, w: cardW - 0.5, h: 1.6, fontSize: 13.5, color: p.active ? WHITE : INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    footer(s, "2");
  }

  // ---------------------------------------------------------------
  // 3. LE CONSTAT QUI ORIENTE L'APPROCHE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Approche", "ML d'abord, BI ensuite, LLM en dernier");

    iconCircle(s, ICONS + "xcircle.png", 0.7, 1.9, 0.75, CARD);
    s.addText([
      { text: "Adria n'a ni donnees, ni schema, ni connecteurs vers le core banking de ses clients", options: { bold: true, color: NAVY } },
      { text: " (verifie explicitement). Son avantage est commercial et sectoriel - relation client, connaissance reglementaire - pas technique.", options: { color: INK } },
    ], { x: 1.75, y: 1.85, w: 10.7, h: 1.3, fontSize: 15.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.3 });

    const steps = [
      ["1. ML", "Valider que le motif est detectable dans les donnees"],
      ["2. BI", "Dashboard pour exploiter les alertes"],
      ["3. IA generative", "Expliquer l'alerte a l'analyste"],
    ];
    const cardW = 3.85, gap = 0.3, startX = 0.7, y = 3.75;
    steps.forEach((st, i) => {
      const x = startX + i * (cardW + gap);
      s.addShape("roundRect", { x, y, w: cardW, h: 1.9, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addText(st[0], { x: x + 0.25, y: y + 0.2, w: cardW - 0.5, h: 0.4, fontSize: 16, bold: true, color: ORANGE, fontFace: "Cambria" });
      s.addText(st[1], { x: x + 0.25, y: y + 0.7, w: cardW - 0.5, h: 1.1, fontSize: 13, color: INK, fontFace: "Calibri", valign: "top" });
      if (i < steps.length - 1) {
        s.addText("→", { x: x + cardW, y: y + 0.6, w: gap, h: 0.6, fontSize: 22, color: NAVY, align: "center" });
      }
    });
    s.addText("Inverse du chemin classique Data Engineering -> BI -> cas d'usage IA : il n'y avait pas de donnee existante a organiser au depart.", {
      x: 0.7, y: 5.9, w: 11.6, h: 0.5, fontSize: 12.5, italic: true, color: MUTED, fontFace: "Calibri",
    });
    footer(s, "3");
  }

  // ---------------------------------------------------------------
  // 4. PIPELINE DU PROTOTYPE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Methodologie", "Pipeline du prototype");

    const steps = [
      ["database", "Donnees", "SAML-D\n9,5M transactions"],
      ["sliders", "Features", "10 variables\npar compte & beneficiaire"],
      ["checksquare", "Regles R1-R4", "Fractionnement, cumul,\nhawala, smurfing"],
      ["cpu", "XGBoost", "Entraine + seuil\noptimise"],
      ["alerttriangle", "Alertes", "Classees et\nexpliquees"],
    ];
    const n = steps.length, w = 12.1, cardW = 2.15, totalCards = cardW * n;
    const gap = (w - totalCards) / (n - 1);
    const y = 2.3;
    steps.forEach((st, i) => {
      const x = 0.6 + i * (cardW + gap);
      iconCircle(s, ICONS + st[0] + ".png", x + cardW / 2 - 0.45, y, 0.9, i === 4 ? "FDECE3" : CARD);
      s.addText(st[1], { x, y: y + 1.05, w: cardW, h: 0.4, fontSize: 14, bold: true, color: NAVY, fontFace: "Calibri", align: "center" });
      s.addText(st[2], { x, y: y + 1.45, w: cardW, h: 0.9, fontSize: 11, color: MUTED, fontFace: "Calibri", align: "center", valign: "top" });
      if (i < n - 1) {
        s.addText("→", { x: x + cardW, y: y + 0.2, w: gap, h: 0.6, fontSize: 20, color: ORANGE, align: "center" });
      }
    });

    s.addShape("roundRect", { x: 0.6, y: 5.0, w: 12.1, h: 1.55, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    s.addText([
      { text: "17 typologies suspectes presentes dans SAML-D. Cible retenue : ", options: { color: INK } },
      { text: "Structuring + Smurfing", options: { bold: true, color: NAVY } },
      { text: " (1 870 + 932 = 2 802 cas sur 9,5M transactions).", options: { color: INK } },
    ], { x: 0.9, y: 5.2, w: 11.5, h: 0.5, fontSize: 14, fontFace: "Calibri", valign: "top" });
    s.addText([
      { text: "Piege deja rencontre : sur SAML-D, le structuring passe par virement / carte / cheque - ", options: { color: INK } },
      { text: "jamais par du cash", options: { bold: true, color: ORANGE } },
      { text: ". Les regles R1/R2 ont ete adaptees en consequence.", options: { color: INK } },
    ], { x: 0.9, y: 5.75, w: 11.5, h: 0.6, fontSize: 13, fontFace: "Calibri", valign: "top" });
    footer(s, "4");
  }

  // ---------------------------------------------------------------
  // 5. VALIDATION & ROBUSTESSE (split temporel)
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Validation", "Un split temporel, pas aleatoire");

    s.addText([
      { text: "Un split aleatoire aurait pu donner de bons chiffres simplement parce que le modele \"voit\" des motifs de la meme periode des deux cotes. ", options: { color: INK } },
      { text: "Le split temporel elimine ce risque", options: { bold: true, color: NAVY } },
      { text: " : entraine avant le " + metrics.split_date_coupure + ", teste uniquement sur des transactions postérieures (" + metrics.test_date_debut + " → " + metrics.test_date_fin + "), jamais vues a l'entrainement.", options: { color: INK } },
    ], { x: 0.6, y: 1.75, w: 6.0, h: 3.2, fontSize: 14.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.3 });

    s.addShape("roundRect", { x: 0.6, y: 5.1, w: 6.0, h: 1.5, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    s.addText("Ecart entre les deux splits : 0,2 a 0,6 point - du bruit statistique.", {
      x: 0.85, y: 5.25, w: 5.5, h: 0.5, fontSize: 13, bold: true, color: NAVY, fontFace: "Calibri", valign: "top",
    });
    s.addText("Le modele a appris un vrai motif de structuring/smurfing, pas les particularites d'une periode precise.", {
      x: 0.85, y: 5.75, w: 5.5, h: 0.8, fontSize: 12, color: MUTED, fontFace: "Calibri", valign: "top",
    });

    s.addImage({ path: CHARTS + "chart_stabilite_split.png", x: 6.9, y: 1.6, w: 5.8, h: 3.48 });
    footer(s, "5");
  }

  // ---------------------------------------------------------------
  // 6. DIAGNOSTIC DE CONFIANCE (calibration)
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Diagnostic", "Le modele tranche net - et alors ?");

    const stats = [
      [`${(metrics.diagnostic_surconfiance.fraction_scores_extremes * 100).toFixed(1)}%`, "des scores sont extremes\n(< 1% ou > 99%)"],
      [`${metrics.diagnostic_surconfiance.brier_score}`, "Brier score\n(0 = parfaitement calibre)"],
    ];
    stats.forEach((st, i) => {
      const x = 0.7 + i * 3.3;
      s.addText(st[0], { x, y: 1.85, w: 3, h: 1.0, fontSize: 44, bold: true, color: ORANGE, fontFace: "Cambria", align: "left", margin: 0 });
      s.addText(st[1], { x, y: 2.85, w: 3, h: 0.8, fontSize: 13, color: MUTED, fontFace: "Calibri", valign: "top" });
    });

    s.addShape("roundRect", { x: 0.7, y: 4.1, w: 11.9, h: 2.55, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    iconCircle(s, ICONS + "alertcircle.png", 1.0, 4.4, 0.7, WHITE);
    s.addText([
      { text: "Interpretation retenue : ", options: { bold: true, color: NAVY } },
      { text: "plausible sur des motifs synthetiques tres separables (SAML-D genere le structuring/smurfing par regles mathematiques). Un modele qui tranche net n'est pas suspect en soi sur ce type de donnees.", options: { color: INK } },
    ], { x: 1.95, y: 4.35, w: 10.4, h: 1.1, fontSize: 14, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    s.addText([
      { text: "Reserve gardee explicitement : ", options: { bold: true, color: ORANGE } },
      { text: "a revalider sur des donnees reelles ou PaySim avant tout deploiement - risque de sur-apprentissage aux motifs synthetiques.", options: { color: INK } },
    ], { x: 1.95, y: 5.45, w: 10.4, h: 0.9, fontSize: 14, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    footer(s, "6");
  }

  // ---------------------------------------------------------------
  // 7. REPARTITION PAR TYPOLOGIE
  // ---------------------------------------------------------------
  {
    const rep = metrics.repartition_typologies.rappel_par_typologie;
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Resultats", "Le chiffre agrege cachait un vrai ecart");

    s.addImage({ path: CHARTS + "chart_typologie.png", x: 0.6, y: 1.7, w: 5.9, h: 3.54 });

    s.addText([
      { text: "Structuring : ", options: { bold: true, color: NAVY } },
      { text: `${(rep.Structuring.recall * 100).toFixed(1)}% de rappel - bien detecte.`, options: { color: INK } },
    ], { x: 6.9, y: 1.85, w: 5.8, h: 0.5, fontSize: 15, fontFace: "Calibri", valign: "top" });
    s.addText([
      { text: "Smurfing : ", options: { bold: true, color: ORANGE } },
      { text: `${(rep.Smurfing.recall * 100).toFixed(1)}% de rappel - nettement plus faible.`, options: { color: INK } },
    ], { x: 6.9, y: 2.4, w: 5.8, h: 0.5, fontSize: 15, fontFace: "Calibri", valign: "top" });

    s.addShape("roundRect", { x: 6.9, y: 3.2, w: 5.8, h: 2.6, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    s.addText([
      { text: "Cause identifiee : ", options: { bold: true, color: NAVY } },
      { text: "le signal le plus discriminant du modele (contreparties distinctes, 34%) est un signal cote emetteur. Le signal specifiquement smurfing (emetteurs distincts vers 1 beneficiaire) ne pese que 6% - le smurfing est structurellement sous-represente dans ce que le modele apprend.", options: { color: INK } },
    ], { x: 7.15, y: 3.4, w: 5.3, h: 2.2, fontSize: 13, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    footer(s, "7");
  }

  // ---------------------------------------------------------------
  // 8. IMPORTANCE DES VARIABLES
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Resultats", "Ce que le modele regarde vraiment");
    s.addImage({ path: CHARTS + "chart_feature_importance.png", x: 1.9, y: 1.55, w: 9.5, h: 5.94 });
    footer(s, "8");
  }

  // ---------------------------------------------------------------
  // 9. VALEUR METIER
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Valeur metier", "D'un volume intraitable a une charge realiste");

    s.addImage({ path: CHARTS + "chart_alertes_jour.png", x: 0.6, y: 1.65, w: 6.4, h: 3.84 });

    s.addShape("roundRect", { x: 7.3, y: 1.85, w: 5.4, h: 3.3, rectRadius: 0.08, fill: { color: NAVY }, line: { type: "none" } });
    s.addText(`~${Math.round(business.regles_seules.alertes_par_jour / business.modele_ml.alertes_par_jour).toLocaleString("fr-FR")}x`, {
      x: 7.6, y: 2.1, w: 4.8, h: 1.1, fontSize: 48, bold: true, color: ORANGE, fontFace: "Cambria", margin: 0,
    });
    s.addText("moins d'alertes a traiter qu'avec le moteur de regles seul (R1-R4)", {
      x: 7.6, y: 3.15, w: 4.8, h: 0.9, fontSize: 14, color: WHITE, fontFace: "Calibri", valign: "top" });
    s.addText(`${business.modele_ml.dont_vraies_par_jour.toFixed(1)} vraies alertes / jour sur ${business.modele_ml.alertes_par_jour} generees - un volume qu'un analyste peut reellement traiter.`, {
      x: 7.6, y: 4.15, w: 4.8, h: 0.9, fontSize: 13, italic: true, color: ICE, fontFace: "Calibri", valign: "top" });

    s.addText("Volume calcule sur l'echelle du jeu de test SAML-D (97 jours), pas sur le volume reel d'une banque marocaine (donnee non disponible). Le ratio et le % de vraies alertes sont transposables ; le nombre absolu, non.", {
      x: 0.6, y: 5.75, w: 12.1, h: 0.7, fontSize: 11.5, italic: true, color: MUTED, fontFace: "Calibri", valign: "top" });
    footer(s, "9");
  }

  // ---------------------------------------------------------------
  // 9b. UN 3E PROTOTYPE : RESEAU / GRAPHE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Extension", "Un 3e prototype : detecter par la structure du reseau");

    s.addText([
      { text: "Structuring/smurfing et cash-intensif regardent le ", options: { color: INK } },
      { text: "comportement d'un compte dans le temps", options: { bold: true, color: NAVY } },
      { text: ". Neuf typologies de SAML-D decrivent autre chose : la ", options: { color: INK } },
      { text: "position d'un compte dans le graphe des transactions", options: { bold: true, color: NAVY } },
      { text: " - qui paie qui, en cycle, en eventail, en grappe dense.", options: { color: INK } },
    ], { x: 0.6, y: 1.75, w: 11.9, h: 1.3, fontSize: 15.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.3 });

    const typologies = ["Cycle", "Fan-In", "Fan-Out", "Bipartite", "Stacked\nBipartite", "Gather-\nScatter", "Scatter-\nGather", "Layered\nFan-In", "Layered\nFan-Out"];
    const colW = 1.28, gap = 0.14, startX = 0.6, y = 3.3;
    typologies.forEach((t, i) => {
      const x = startX + i * (colW + gap);
      s.addShape("roundRect", { x, y, w: colW, h: 1.1, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addText(t, { x, y, w: colW, h: 1.1, fontSize: 11, bold: true, color: NAVY, fontFace: "Calibri", align: "center", valign: "middle" });
    });

    s.addShape("roundRect", { x: 0.6, y: 4.75, w: 11.9, h: 1.85, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    iconCircle(s, ICONS + "cpu.png", 0.9, 5.0, 0.7, WHITE);
    s.addText([
      { text: "Methode : ", options: { bold: true, color: NAVY } },
      { text: "graphe dirige (networkx) construit sur les relations emetteur -> beneficiaire, puis features structurelles par compte : degre, PageRank, composantes fortement connexes (cycles), reciprocite locale. Meme architecture globale (regles + XGBoost + split temporel + diagnostic) que les 2 prototypes precedents.", options: { color: INK } },
    ], { x: 1.85, y: 5.0, w: 10.4, h: 1.5, fontSize: 13.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    footer(s, "9b");
  }

  // ---------------------------------------------------------------
  // 9c. RESULTAT RESEAU + COMPARAISON DES 3 PROTOTYPES
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Resultats", "Le meilleur des 3 prototypes");

    s.addImage({ path: CHARTS + "chart_trois_prototypes.png", x: 0.5, y: 1.6, w: 6.1, h: 3.5 });
    s.addImage({ path: CHARTS + "chart_reseau_typologie.png", x: 6.8, y: 1.5, w: 5.9, h: 3.83 });

    s.addShape("roundRect", { x: 0.6, y: 5.35, w: 11.9, h: 1.35, rectRadius: 0.08, fill: { color: NAVY }, line: { type: "none" } });
    s.addText([
      { text: `${(metricsReseau.precision * 100).toFixed(0)}% precision / ${(metricsReseau.recall * 100).toFixed(0)}% rappel, ${metricsReseau.n_alerts_model} alertes`, options: { bold: true, color: ORANGE } },
      { text: " - le rappel est homogene entre les 9 typologies (45-66%), pas d'ecart marque comme structuring vs smurfing.", options: { color: WHITE } },
    ], { x: 0.9, y: 5.55, w: 11.3, h: 1.0, fontSize: 14.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });
    footer(s, "9c");
  }

  // ---------------------------------------------------------------
  // 9d. LA FUITE DETECTEE ET CORRIGEE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Rigueur methodologique", "Un resultat trop parfait pour etre honnete");

    s.addImage({ path: CHARTS + "chart_reseau_leak_fix.png", x: 0.6, y: 1.6, w: 6.7, h: 4.3 });

    s.addText([
      { text: "Premiere version : 100% precision, 0 faux positif. ", options: { bold: true, color: NAVY } },
      { text: "Trop parfait pour etre credible.", options: { italic: true, color: ORANGE } },
    ], { x: 7.6, y: 1.85, w: 4.9, h: 0.9, fontSize: 15, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });

    s.addText([
      { text: "Cause trouvee : ", options: { bold: true, color: NAVY } },
      { text: "le graphe etait construit sur tout le fichier d'un coup - les features de test contenaient des informations sur les transactions... de test elles-memes.", options: { color: INK } },
    ], { x: 7.6, y: 2.85, w: 4.9, h: 1.3, fontSize: 13, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });

    s.addShape("roundRect", { x: 7.6, y: 4.35, w: 4.9, h: 1.7, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
    s.addText([
      { text: "Correction : ", options: { bold: true, color: NAVY } },
      { text: "graphe reconstruit uniquement sur les transactions avant la coupure temporelle. Le rappel a chute de 98% a 54% - la preuve que la correction etait necessaire, pas cosmetique.", options: { color: INK } },
    ], { x: 7.85, y: 4.55, w: 4.4, h: 1.35, fontSize: 12.5, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    footer(s, "9d");
  }

  // ---------------------------------------------------------------
  // 10. LIMITES & RESERVES
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Honnetete scientifique", "Limites assumees du prototype");

    const limits = [
      ["Donnees synthetiques", "SAML-D genere les typologies par regles mathematiques - pas encore valide sur des donnees reelles ou PaySim."],
      ["Hyperparametres non tunes", "Seul le seuil de decision a ete optimise (courbe precision-rappel). n_estimators, max_depth restent les valeurs par defaut."],
      ["Smurfing sous-detecte", "32,9% de rappel contre 58,8% pour le structuring - piste d'amelioration identifiee (feature engineering cote beneficiaire)."],
      ["Explications LLM limitees", "Quota gratuit Gemini (~20 requetes/jour) - cache mis en place, mais couverture partielle sur le prototype actuel."],
    ];
    const colW = 5.85, gap = 0.4, rowH = 2.35;
    limits.forEach((l, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 0.6 + col * (colW + gap), y = 1.8 + row * (rowH + 0.25);
      s.addShape("roundRect", { x, y, w: colW, h: rowH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      iconCircle(s, ICONS + "alertcircle.png", x + 0.3, y + 0.3, 0.55, WHITE);
      s.addText(l[0], { x: x + 1.05, y: y + 0.28, w: colW - 1.3, h: 0.5, fontSize: 15, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(l[1], { x: x + 0.35, y: y + 1.0, w: colW - 0.7, h: rowH - 1.15, fontSize: 12.5, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
    footer(s, "10");
  }

  // ---------------------------------------------------------------
  // 11. PROCHAINES ETAPES
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Roadmap", "Ce qui est fait, ce qui reste");

    const done = [
      "Etat des lieux & scoring de faisabilite",
      "Prototype structuring/smurfing (XGBoost)",
      "Benchmark LazyPredict (~25 algorithmes)",
      "Validation out-of-time + diagnostics",
      "Dashboard + explications LLM",
    ];
    const todo = [
      "Validation croisee sur PaySim",
      "Prototype cash-intensif",
      "Tuning hyperparametres XGBoost",
      "Dashboard unifie multi-typologies",
      "Redaction rapport & soutenance",
    ];
    s.addText("FAIT", { x: 0.7, y: 1.75, w: 5.7, h: 0.4, fontSize: 15, bold: true, color: NAVY, fontFace: "Calibri" });
    done.forEach((t, i) => {
      const y = 2.25 + i * 0.62;
      s.addImage({ path: ICONS + "checkcircle.png", x: 0.7, y: y + 0.02, w: 0.3, h: 0.3 });
      s.addText(t, { x: 1.15, y, w: 5.2, h: 0.5, fontSize: 13.5, color: INK, fontFace: "Calibri", valign: "top" });
    });

    s.addText("A VENIR", { x: 6.9, y: 1.75, w: 5.7, h: 0.4, fontSize: 15, bold: true, color: ORANGE, fontFace: "Calibri" });
    todo.forEach((t, i) => {
      const y = 2.25 + i * 0.62;
      s.addImage({ path: ICONS + "clock.png", x: 6.9, y: y + 0.02, w: 0.3, h: 0.3 });
      s.addText(t, { x: 7.35, y, w: 5.2, h: 0.5, fontSize: 13.5, color: INK, fontFace: "Calibri", valign: "top" });
    });
    footer(s, "11");
  }

  // ---------------------------------------------------------------
  // 11b. CHEMIN D'INTEGRATION BANCAIRE
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Et apres ?", "Du prototype a l'integration bancaire");

    s.addText([
      { text: "Ce qu'on a construit n'est pas encore integre nulle part ", options: { color: INK } },
      { text: "- mais l'architecture retenue (une API qui score des transactions) ", options: { bold: true, color: NAVY } },
      { text: "est deja la bonne forme pour la suite.", options: { color: INK } },
    ], { x: 0.6, y: 1.75, w: 11.9, h: 0.8, fontSize: 15, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.3 });

    const stages = [
      ["0", "Prouver la methode", "Sur donnees synthetiques (SAML-D)", true],
      ["1", "Packager en API propre", "Conteneurisee, documentee", false],
      ["2", "POV avec une banque", "Echantillon reel limite, sous NDA", false],
      ["3", "Recalibrer sur donnees reelles", "Seuils et modele ajustes", false],
      ["4", "Deployer chez la banque", "Integre au workflow conformite", false],
    ];
    const cardW = 2.22, gap = 0.16, startX = 0.6, y = 2.85;
    stages.forEach((st, i) => {
      const x = startX + i * (cardW + gap);
      const done = st[3];
      s.addShape("roundRect", {
        x, y, w: cardW, h: 2.5, rectRadius: 0.08,
        fill: { color: done ? NAVY : CARD }, line: { type: "none" },
      });
      s.addText(st[0], { x: x + 0.2, y: y + 0.2, w: cardW - 0.4, h: 0.55, fontSize: 24, bold: true, color: done ? ORANGE : NAVY, fontFace: "Cambria" });
      s.addText(st[1], { x: x + 0.2, y: y + 0.85, w: cardW - 0.4, h: 0.7, fontSize: 12.5, bold: true, color: done ? WHITE : NAVY, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.15 });
      s.addText(st[2], { x: x + 0.2, y: y + 1.55, w: cardW - 0.4, h: 0.8, fontSize: 10.5, color: done ? ICE : MUTED, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
      s.addText(done ? "FAIT" : "A FAIRE", { x: x + 0.2, y: y + 2.15, w: cardW - 0.4, h: 0.3, fontSize: 9, bold: true, color: done ? ORANGE : MUTED, fontFace: "Calibri", charSpacing: 1 });
    });

    s.addText("On est entre l'etape 0 et 1 : la methode est prouvee, l'API a deja la bonne forme - la suite depend d'un vrai partenariat bancaire, hors perimetre du stage.", {
      x: 0.6, y: 5.55, w: 11.9, h: 0.6, fontSize: 12.5, italic: true, color: MUTED, fontFace: "Calibri", valign: "top",
    });
    footer(s, "11b");
  }

  // ---------------------------------------------------------------
  // 11c. CE QUI CHANGE CONCRETEMENT
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    titleBlock(s, "Et apres ?", "Ce qui change entre le prototype et la production");

    const points = [
      ["Qui appelle l'API", "Aujourd'hui : upload manuel dans un navigateur. En production : le systeme bancaire central, automatiquement."],
      ["Ou ca tourne", "Aujourd'hui : un serveur de developpement local. En production : sur l'infrastructure de la banque elle-meme (secret bancaire, residence des donnees)."],
      ["Mapping des colonnes", "Aujourd'hui : detection automatique. En production : configuration etablie une fois avec chaque banque, pas devinee."],
      ["Le modele", "Aujourd'hui : entraine sur SAML-D. En production : recalibre sur un echantillon reel limite et anonymise de la banque."],
      ["La sortie", "Aujourd'hui : un dashboard qu'on regarde. En production : integre au workflow de conformite (assignation, piste d'audit, declaration de soupcon)."],
    ];
    let y = 1.85;
    points.forEach((p) => {
      s.addShape("roundRect", { x: 0.6, y, w: 11.9, h: 0.92, rectRadius: 0.06, fill: { color: CARD }, line: { type: "none" } });
      s.addText(p[0], { x: 0.85, y, w: 2.6, h: 0.92, fontSize: 13, bold: true, color: NAVY, fontFace: "Calibri", valign: "middle" });
      s.addText(p[1], { x: 3.6, y, w: 8.65, h: 0.92, fontSize: 11.5, color: INK, fontFace: "Calibri", valign: "middle", lineSpacingMultiple: 1.15 });
      y += 1.02;
    });
    footer(s, "11c");
  }

  // ---------------------------------------------------------------
  // 12. CONCLUSION
  // ---------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: NAVY };
    iconCircle(s, ICONS + "briefcase.png", 0.9, 0.8, 0.9, "2A3B7D");
    s.addText("Trois prototypes qui prouvent le motif, et le trajet vers l'exploitable", {
      x: 0.6, y: 2.5, w: 12, h: 1.3, fontSize: 32, bold: true, color: WHITE, fontFace: "Cambria", valign: "top", margin: 0, lineSpacingMultiple: 1.15,
    });
    s.addText("Structuring/Smurfing, cash-intensif et reseau/graphe valides et compares, robustesse verifiee dans le temps, valeur metier chiffree, une fuite de donnees detectee et corrigee - et les limites assumees plutot que masquees.", {
      x: 0.6, y: 3.9, w: 10.8, h: 1.2, fontSize: 15, color: ICE, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.3,
    });
    s.addText("Merci - Questions", { x: 0.6, y: 6.3, w: 8, h: 0.6, fontSize: 20, bold: true, color: ORANGE, fontFace: "Cambria" });
  }

  await pres.writeFile({ fileName: "../soutenance_AML.pptx" });
  console.log("Deck written: soutenance_AML.pptx");
})();
