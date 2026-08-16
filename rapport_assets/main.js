const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  PageBreak, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  Header, Footer, TableOfContents, NumberFormat, PageNumber, SectionType,
} = require("docx");

const H = require("./build_rapport.js");
const { body, bodyRuns, specialTitle, italicCentered, h1, h2, h3, bullets, pageBreak,
        chapterTitlePage, figure, simpleTable, figureLog, tableLog,
        metrics, metricsCash, metricsReseau, business, ETUDIANT, ENCADRANT_ADRIA, TNR } = H;

// ===========================================================================
// PAGE DE GARDE (section 0 - pas de numero de page)
// ===========================================================================
const pageDeGarde = [
  new Paragraph({ spacing: { before: 400 }, alignment: AlignmentType.CENTER, children: [new ImageRun({
    type: "png", data: fs.readFileSync("../shared_assets/emsi_logo.png"), transformation: { width: 288, height: 63 },
  })] }),
  new Paragraph({ spacing: { before: 800, after: 200 }, children: [new TextRun({ text: "PROJET DE STAGE", font: TNR, size: 56, bold: true })] }),
  new Paragraph({ spacing: { after: 800 }, children: [new TextRun({ text: "Annee 2025-2026", font: TNR, size: 32 })] }),
  new Paragraph({ spacing: { after: 300 }, children: [new TextRun({
    text: "Detection du blanchiment de capitaux par apprentissage automatique : prototypes structuring/smurfing, cash-intensif et analyse de reseau",
    font: TNR, size: 32, bold: true,
  })] }),
  new Paragraph({ spacing: { before: 400, after: 800 }, children: [new TextRun({ text: "Ingenierie Informatique et Reseaux", font: TNR, size: 28, bold: true })] }),
  new Paragraph({ spacing: { before: 1200 }, children: [new TextRun({ text: "Realise par : ", font: TNR, size: 24 }), new TextRun({ text: ETUDIANT, font: TNR, size: 24, bold: true })] }),
  new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: "Encadre par : ", font: TNR, size: 24 }), new TextRun({ text: `${ENCADRANT_ADRIA} (Adria Business & Technology)`, font: TNR, size: 24, bold: true })] }),
  new Paragraph({ spacing: { before: 800 }, children: [new TextRun({ text: "Organisme d'accueil : Adria Business & Technology", font: TNR, size: 22, italics: true })] }),
];

// ===========================================================================
// FRONT MATTER (section 1 - numerotation romaine)
// ===========================================================================
const dedicace = [
  specialTitle("Dedicace"),
  italicCentered("Je dedie ce travail a mes parents, pour leur soutien indefectible tout au long de mon parcours,"),
  italicCentered("a mes proches, pour leurs encouragements constants,"),
  italicCentered("au corps professoral de l'EMSI, pour la formation et l'accompagnement recus durant ces annees,"),
  italicCentered("et a toute personne qui prendra le temps de lire ce rapport."),
];

const remerciements = [
  specialTitle("Remerciements"),
  italicCentered("Je tiens a exprimer ma sincere gratitude envers toutes les personnes qui ont contribue, de pres ou de loin, a la reussite de ce stage."),
  italicCentered(`Je remercie tout particulierement ${ENCADRANT_ADRIA}, mon encadrant au sein d'Adria Business & Technology, pour sa disponibilite, ses conseils methodologiques et son exigence constante sur la rigueur des resultats presentes tout au long de ce stage.`),
  italicCentered("Je remercie egalement l'ensemble du corps professoral de l'EMSI pour la formation solide qui m'a permis d'aborder ce projet avec les outils necessaires."),
  italicCentered("Je remercie enfin toute l'equipe d'Adria Business & Technology pour son accueil et le cadre de travail stimulant qu'elle m'a offert."),
];

const resume = [
  specialTitle("Resume"),
  body("Ce rapport presente le travail realise durant un stage de deux mois chez Adria Business & Technology, portant sur la faisabilite d'une detection du blanchiment de capitaux par apprentissage automatique, dans la perspective d'un futur produit destine aux banques marocaines."),
  body("Adria ne disposant d'aucune donnee bancaire reelle ni d'acces au core banking de ses clients potentiels, l'approche retenue consiste a construire et valider la methodologie de detection sur des jeux de donnees synthetiques labellises (SAML-D), avant d'envisager une validation sur donnees reelles lors d'un futur partenariat bancaire."),
  body("Trois prototypes independants ont ete construits et valides : un premier ciblant le structuring et le smurfing (fractionnement de virements), un second ciblant les typologies cash-intensif avec des seuils calibres sur le Code General des Impots marocain, et un troisieme fonde sur l'analyse du graphe des transactions (cycles, schemas en eventail, grappes denses). Chaque prototype combine un moteur de regles metier et un modele XGBoost, valide par un split temporel hors echantillon et un diagnostic de calibration, avec un souci constant de transparence sur les limites methodologiques rencontrees - dont une fuite de donnees detectee et corrigee sur le prototype reseau."),
  body("Les resultats montrent une reduction tres significative du volume d'alertes par rapport a un moteur de regles seul, tout en conservant un rappel exploitable, ainsi qu'une traduction concrete de la valeur metier pour un analyste de conformite. Un dashboard unifie et une API de scoring ont ete developpes pour illustrer l'exploitabilite operationnelle des modeles. Le rapport conclut sur les limites assumees du prototype (donnees synthetiques, absence de validation sur donnees reelles) et sur le chemin concret vers une integration bancaire."),
  new Paragraph({ spacing: { before: 300 }, children: [
    new TextRun({ text: "Mots cles : ", font: TNR, size: 24, bold: true }),
    new TextRun({ text: "blanchiment de capitaux, machine learning, XGBoost, detection de fraude, analyse de reseau, conformite bancaire, Maroc.", font: TNR, size: 24 }),
  ] }),
];

const abstract = [
  specialTitle("Abstract"),
  body("This report presents the work carried out during a two-month internship at Adria Business & Technology, focused on the feasibility of detecting money laundering using machine learning, with a view to a future product aimed at Moroccan banks."),
  body("Since Adria has no access to real banking data or to its prospective clients' core banking systems, the approach adopted consists of building and validating the detection methodology on labeled synthetic datasets (SAML-D), before considering validation on real data through a future banking partnership."),
  body("Three independent prototypes were built and validated: a first one targeting structuring and smurfing (payment fragmentation), a second targeting cash-intensive typologies with thresholds calibrated on the Moroccan General Tax Code, and a third based on transaction graph analysis (cycles, fan patterns, dense clusters). Each prototype combines a business-rule engine with an XGBoost model, validated through an out-of-time split and a calibration diagnostic, with constant attention to transparency about methodological limitations encountered - including a data leak that was detected and corrected on the network prototype."),
  body("Results show a very significant reduction in alert volume compared to a rules-only engine, while keeping recall at an actionable level, along with a concrete translation of business value for a compliance analyst. A unified dashboard and a scoring API were developed to illustrate the operational usability of the models. The report concludes with the prototype's acknowledged limitations (synthetic data, no validation on real data) and the concrete path toward banking integration."),
  new Paragraph({ spacing: { before: 300 }, children: [
    new TextRun({ text: "Keywords : ", font: TNR, size: 24, bold: true }),
    new TextRun({ text: "money laundering, machine learning, XGBoost, fraud detection, network analysis, banking compliance, Morocco.", font: TNR, size: 24 }),
  ] }),
];

const glossaireData = [
  ["AML", "Anti-Money Laundering (lutte contre le blanchiment de capitaux)"],
  ["ANRF", "Autorite Nationale du Renseignement Financier"],
  ["BAM", "Bank Al-Maghrib"],
  ["CGI", "Code General des Impots (Maroc)"],
  ["DH", "Dirham marocain"],
  ["FATF / GAFI", "Financial Action Task Force / Groupe d'Action Financiere"],
  ["FPR", "False Positive Rate (taux de faux positifs)"],
  ["HCP", "Haut-Commissariat au Plan"],
  ["KYC", "Know Your Customer"],
  ["LBC/FT", "Lutte contre le Blanchiment de Capitaux et le Financement du Terrorisme"],
  ["ML", "Machine Learning"],
  ["PEP", "Personne Politiquement Exposee"],
  ["POV", "Proof of Value"],
  ["SAR", "Suspicious Activity Report (declaration de soupcon)"],
  ["XGBoost", "Extreme Gradient Boosting (algorithme d'apprentissage automatique)"],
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
