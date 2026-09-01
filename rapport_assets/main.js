const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  PageBreak, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  Header, Footer, TableOfContents, NumberFormat, PageNumber, SectionType,
  HeightRule, VerticalAlign, ShadingType,
} = require("docx");

const H = require("./build_rapport.js");
const { body, bodyRuns, specialTitle, italicCentered, h1, h2, h3, bullets, pageBreak,
        chapterTitlePage, figure, simpleTable, figureLog, tableLog,
        metrics, metricsCash, metricsReseau, business, ETUDIANT, ENCADRANT_ADRIA, TNR } = H;

// Couleurs de marque : vert EMSI et orange Adria, extraites directement des logos reels.
const VERT_EMSI = "0B8E36";
const ORANGE_ADRIA = "F75E1F";
const NAVY = "041C40";

function bandeCouleur() {
  const cellNoBorder = { top: { style: BorderStyle.NONE, size: 0, color: "auto" }, bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
    left: { style: BorderStyle.NONE, size: 0, color: "auto" }, right: { style: BorderStyle.NONE, size: 0, color: "auto" } };
  return new Table({
    width: { size: 9000, type: WidthType.DXA },
    rows: [new TableRow({
      height: { value: 90, rule: HeightRule.EXACT },
      children: [
        new TableCell({ width: { size: 4500, type: WidthType.DXA }, borders: cellNoBorder,
          shading: { type: ShadingType.CLEAR, fill: VERT_EMSI, color: "auto" }, children: [new Paragraph({ children: [] })] }),
        new TableCell({ width: { size: 4500, type: WidthType.DXA }, borders: cellNoBorder,
          shading: { type: ShadingType.CLEAR, fill: ORANGE_ADRIA, color: "auto" }, children: [new Paragraph({ children: [] })] }),
      ],
    })],
  });
}

function logosCote() {
  const cellNoBorder = { top: { style: BorderStyle.NONE, size: 0, color: "auto" }, bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
    left: { style: BorderStyle.NONE, size: 0, color: "auto" }, right: { style: BorderStyle.NONE, size: 0, color: "auto" } };
  return new Table({
    width: { size: 9000, type: WidthType.DXA },
    rows: [new TableRow({
      children: [
        new TableCell({ width: { size: 4500, type: WidthType.DXA }, borders: cellNoBorder, verticalAlign: VerticalAlign.CENTER,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({
            type: "png", data: fs.readFileSync("../shared_assets/emsi_logo.png"), transformation: { width: 216, height: 47 },
          })] })] }),
        new TableCell({ width: { size: 4500, type: WidthType.DXA }, borders: cellNoBorder, verticalAlign: VerticalAlign.CENTER,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({
            type: "png", data: fs.readFileSync("../shared_assets/adria_logo.png"), transformation: { width: 175, height: 66 },
          })] })] }),
      ],
    })],
  });
}

// ===========================================================================
// PAGE DE GARDE (section 0 - pas de numero de page)
// ===========================================================================
const pageDeGarde = [
  new Paragraph({ spacing: { before: 300, after: 300 }, children: [] }),
  logosCote(),
  new Paragraph({ spacing: { before: 300, after: 500 }, children: [] }),
  bandeCouleur(),
  new Paragraph({ spacing: { before: 700, after: 200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "PROJET DE STAGE", font: TNR, size: 56, bold: true, color: NAVY })] }),
  new Paragraph({ spacing: { after: 800 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "Année 2025-2026", font: TNR, size: 32 })] }),
  new Paragraph({ spacing: { after: 300 }, alignment: AlignmentType.CENTER, children: [new TextRun({
    text: "Détection du blanchiment de capitaux par apprentissage automatique : prototypes structuring/smurfing, cash-intensif et analyse de réseau",
    font: TNR, size: 32, bold: true,
  })] }),
  new Paragraph({ spacing: { before: 400, after: 800 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "Ingénierie Informatique et Réseaux", font: TNR, size: 28, bold: true })] }),
  new Paragraph({ spacing: { before: 1200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "Réalisé par : ", font: TNR, size: 24 }), new TextRun({ text: ETUDIANT, font: TNR, size: 24, bold: true })] }),
  new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Encadré par : ", font: TNR, size: 24 }),
    new TextRun({ text: `${ENCADRANT_ADRIA} (Adria Business & Technology)`, font: TNR, size: 24, bold: true })] }),
  new Paragraph({ spacing: { before: 700, after: 300 }, alignment: AlignmentType.CENTER, children: [new TextRun({
    text: "Organisme d'accueil : Adria Business & Technology", font: TNR, size: 22, italics: true, color: ORANGE_ADRIA })] }),
  new Paragraph({ spacing: { before: 400 }, children: [] }),
  bandeCouleur(),
];

// ===========================================================================
// FRONT MATTER (section 1 - numerotation romaine)
// ===========================================================================
const dedicace = [
  specialTitle("Dédicace"),
  italicCentered("Je dedie ce travail a mes parents, pour leur soutien indéfectible tout au long de mon parcours,"),
  italicCentered("a mes proches, pour leurs encouragements constants,"),
  italicCentered("au corps professoral de l'EMSI, pour la formation et l'accompagnement recus durant ces années,"),
  italicCentered("et a toute personne qui prendra le temps de lire ce rapport."),
];

const remerciements = [
  specialTitle("Remerciements"),
  italicCentered("Je tiens a exprimer ma sincère gratitude envers toutes les personnes qui ont contribue, de près ou de loin, a la réussite de ce stage."),
  italicCentered(`Je remercie tout particulièrement ${ENCADRANT_ADRIA}, mon encadrant au sein d'Adria Business & Technology, pour sa disponibilité, ses conseils méthodologiques et son exigence constante sur la rigueur des résultats présentés tout au long de ce stage.`),
  italicCentered("Je remercie également l'ensemble du corps professoral de l'EMSI pour la formation solide qui m'a permis d'aborder ce projet avec les outils nécessaires."),
  italicCentered("Je remercie enfin toute l'équipe d'Adria Business & Technology pour son accueil et le cadre de travail stimulant qu'elle m'a offert."),
];

const resume = [
  specialTitle("Résumé"),
  body("Ce rapport présente le travail realise durant un stage de deux mois chez Adria Business & Technology, portant sur la faisabilité d'une détection du blanchiment de capitaux par apprentissage automatique, dans la perspective d'un futur produit destine aux banques marocaines."),
  body("Adria ne disposant d'aucune donnée bancaire réelle ni d'accès au core banking de ses clients potentiels, l'approche retenue consiste a construire et valider la méthodologie de détection sur des jeux de données synthetiques labellises (SAML-D), avant d'envisager une validation sur données réelles lors d'un futur partenariat bancaire."),
  body("Trois prototypes independants ont été construits et valides : un premier ciblant le structuring et le smurfing (fractionnement de virements), un second ciblant les typologies cash-intensif avec des seuils calibres sur le Code Général des Impots marocain, et un troisième fondé sur l'analyse du graphe des transactions (cycles, schemas en éventail, grappes denses). Chaque prototype combine un moteur de règles métier et un modèle XGBoost, valide par un split temporel hors échantillon et un diagnostic de calibration, avec un souci constant de transparence sur les limites méthodologiques rencontrees - dont une fuite de données détectée et corrigee sur le prototype réseau."),
  body("Les résultats montrent une réduction très significative du volume d'alertes par rapport à un moteur de règles seul, tout en conservant un rappel exploitable, ainsi qu'une traduction concrete de la valeur métier pour un analyste de conformité. Un dashboard unifie et une API de scoring ont été developpes pour illustrer l'exploitabilité opérationnelle des modèles. Le rapport conclut sur les limites assumees du prototype (données synthetiques, absence de validation sur données réelles) et sur le chemin concret vers une intégration bancaire."),
  new Paragraph({ spacing: { before: 300 }, children: [
    new TextRun({ text: "Mots clés : ", font: TNR, size: 24, bold: true }),
    new TextRun({ text: "blanchiment de capitaux, machine learning, XGBoost, détection de fraude, analyse de réseau, conformité bancaire, Maroc.", font: TNR, size: 24 }),
  ] }),
];

const abstract = [
  specialTitle("Abstract"),
  body("This report presents thé work carried out during a two-month internship at Adria Business & Technology, focused on thé feasibility of detecting money laundering using machine learning, with a view to a future product aimed at Moroccan banks."),
  body("Since Adria has no access to réal banking data or to its prospective clients' core banking systems, thé approach adopted consists of building and validating thé détection methodology on labeled synthetic datasets (SAML-D), before considering validation on réal data through a future banking partnership."),
  body("Three independent prototypes were built and validated: a first one targeting structuring and smurfing (payment fragmentation), a second targeting cash-intensive typologies with thresholds calibrated on thé Moroccan Général Tax Code, and a third based on transaction graph analysis (cycles, fan patterns, dense clusters). Each prototype combines a business-rule engine with an XGBoost model, validated through an out-of-time split and a calibration diagnostic, with constant attention to transparency about methodological limitations encountered - including a data leak that was detected and corrected on thé network prototype."),
  body("Results show a very significant réduction in alert volume compared to a rules-only engine, while keeping recall at an actionable level, along with a concrete translation of business value for a compliance analyst. A unified dashboard and a scoring API were developed to illustrate thé operational usability of thé models. Thé report concludes with thé prototype's acknowledged limitations (synthetic data, no validation on réal data) and thé concrete path toward banking intégration."),
  new Paragraph({ spacing: { before: 300 }, children: [
    new TextRun({ text: "Keywords : ", font: TNR, size: 24, bold: true }),
    new TextRun({ text: "money laundering, machine learning, XGBoost, fraud détection, network analysis, banking compliance, Morocco.", font: TNR, size: 24 }),
  ] }),
];

const glossaireData = [
  ["AML", "Anti-Money Laundering (lutte contre le blanchiment de capitaux)"],
  ["ANRF", "Autorité Nationale du Renseignement Financier"],
  ["BAM", "Bank Al-Maghrib"],
  ["CGI", "Code Général des Impots (Maroc)"],
  ["DH", "Dirham marocain"],
  ["FATF / GAFI", "Financial Action Task Force / Groupe d'Action Financiere"],
  ["FPR", "False Positive Raté (taux de faux positifs)"],
  ["HCP", "Haut-Commissariat au Plan"],
  ["KYC", "Know Your Customer"],
  ["LBC/FT", "Lutte contre le Blanchiment de Capitaux et le Financement du Terrorisme"],
  ["ML", "Machine Learning"],
  ["PEP", "Personne Politiquement Exposee"],
  ["POV", "Proof of Value"],
  ["SAR", "Suspicious Activity Report (déclaration de soupçon)"],
  ["XGBoost", "Extrême Gradient Boosting (algorithme d'apprentissage automatique)"],
];

const glossaire = [
  specialTitle("Glossaire"),
  new Table({
    width: { size: 9000, type: WidthType.DXA },
    columnWidths: [2200, 6800],
    rows: glossaireData.map(([acr, def]) => new TableRow({
      children: [
        new TableCell({ width: { size: 2200, type: WidthType.DXA }, margins: { top: 100, bottom: 100, left: 150, right: 150 },
          children: [new Paragraph({ children: [new TextRun({ text: acr, font: TNR, size: 22, bold: true })] })] }),
        new TableCell({ width: { size: 6800, type: WidthType.DXA }, margins: { top: 100, bottom: 100, left: 150, right: 150 },
          children: [new Paragraph({ children: [new TextRun({ text: def, font: TNR, size: 22 })] })] }),
      ],
    })),
  }),
];

module.exports = { pageDeGarde, dedicace, remerciements, resume, abstract, glossaire };
