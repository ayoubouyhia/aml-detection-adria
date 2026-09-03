const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, PageBreak,
  Header, Footer, TableOfContents, NumberFormat, PageNumber, SectionType,
} = require("docx");

const H = require("./build_rapport.js");
const { specialTitle, TNR, figureLog, tableLog } = H;
const pb = () => new Paragraph({ children: [new PageBreak()] });
const front = require("./main.js");
// IMPORTANT : requerir les chapitres AVANT de construire les listes de figures/tableaux,
// pour que figureLog/tableLog soient completement peuples (effet de bord a l'appel des
// helpers figure()/simpleTable() lors de l'execution de ces modules).
const { chapitre1, chapitre2 } = require("./chapters.js");
const { chapitre3, chapitre4 } = require("./chapters2.js");
const { conclusionGenerale, references, annexes } = require("./conclusion.js");

function footerCentered(fmt, start) {
  return new Footer({
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: TNR, size: 20 })],
    })],
  });
}

// ---------------------------------------------------------------------------
// Liste des figures / Liste des tableaux (generees a partir des logs peuples
// par les chapitres deja requis ci-dessus)
// ---------------------------------------------------------------------------
const listeFigures = [
  specialTitle("Liste des figures"),
  ...figureLog.map(f => new Paragraph({
    children: [new TextRun({ text: `Figure ${f.num} :   ${f.caption}`, font: TNR, size: 24 })],
    spacing: { after: 150, line: 300 },
  })),
];

const listeTableaux = [
  specialTitle("Liste des tableaux"),
  ...tableLog.map(t => new Paragraph({
    children: [new TextRun({ text: `Tableau ${t.num} :   ${t.caption}`, font: TNR, size: 24 })],
    spacing: { after: 150, line: 300 },
  })),
];

const tableDesMatieres = [
  specialTitle("Table des matieres"),
  new TableOfContents("Table des matieres", {
    hyperlink: true,
    headingStyleRange: "1-3",
  }),
];

const introGenerale = [
  specialTitle("Introduction Générale"),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "L'activité d'une banque repose en grande partie sur la confiance et sur le respect d'un cadre réglementaire de plus en plus exigeant, dont la lutte contre le blanchiment de capitaux constitue une composante centrale. C'est dans ce contexte qu'Adria Business & Technology, entreprise marocaine positionnée sur le conseil et l'intégration de solutions pour le secteur bancaire, souhaite développer une offre de détection du blanchiment de capitaux adaptée aux typologies marocaines.",
      font: TNR, size: 24,
    })],
  }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "Ce projet présente une particularité structurante : Adria ne dispose d'aucune donnée bancaire réelle, ni d'accès au core banking de ses clients potentiels. C'est dans ce cadre que s'inscrit le présent stage de fin d'année, dont l'objectif est de démontrer la faisabilité technique d'une détection par apprentissage automatique, en construisant et validant la méthodologie sur des jeux de données synthétiques labellisées, avant d'envisager une validation sur données réelles lors d'un futur partenariat bancaire.",
      font: TNR, size: 24,
    })],
  }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "Le présent rapport s'articule autour de quatre chapitres. Le premier présente l'organisme d'accueil et le contexte du projet. Le second détaille le cadrage technique et la méthodologie commune retenue. Le troisième décrit l'architecture technique mise en place. Le quatrième présente en détail la réalisation et les résultats des trois prototypes construits durant le stage - structuring/smurfing, cash-intensif et analyse de réseau - ainsi que leur traduction en valeur métier. Le rapport se conclut par un bilan honnête des limites de ce travail et par le chemin identifié vers une intégration bancaire réelle.",
      font: TNR, size: 24,
    })],
  }),
];

// ===========================================================================
// ASSEMBLAGE DU DOCUMENT (3 sections : page de garde, front matter romain, corps decimal)
// ===========================================================================
const doc = new Document({
  creator: H.ETUDIANT,
  title: "Rapport de stage - Detection AML par apprentissage automatique",
  styles: {
    default: {
      document: { run: { font: TNR, size: 24 }, paragraph: { spacing: { line: 360 } } },
      heading1: { run: { font: TNR, size: 36, bold: true, color: "041C40" }, paragraph: { spacing: { before: 400, after: 300 } } },
      heading2: { run: { font: TNR, size: 28, bold: true, color: "041C40" }, paragraph: { spacing: { before: 300, after: 200 } } },
      heading3: { run: { font: TNR, size: 26, bold: true, color: "000000" }, paragraph: { spacing: { before: 200, after: 150 } } },
    },
  },
  sections: [
    {
      properties: { type: SectionType.NEXT_PAGE, page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      children: front.pageDeGarde,
    },
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 }, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } },
      },
      footers: { default: footerCentered() },
      children: [
        ...front.dedicace, pb(),
        ...front.remerciements, pb(),
        ...front.resume, pb(),
        ...front.abstract, pb(),
        ...front.glossaire, pb(),
        ...listeFigures, pb(),
        ...listeTableaux, pb(),
        ...tableDesMatieres,
      ],
    },
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 }, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      footers: { default: footerCentered() },
      children: [
        ...introGenerale, pb(),
        ...chapitre1, pb(),
        ...chapitre2, pb(),
        ...chapitre3, pb(),
        ...chapitre4,
        ...conclusionGenerale,
        ...references,
        ...annexes,
      ],
    },
  ],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync("../rapport_stage.docx", buffer);
  console.log("Rapport genere : rapport_stage.docx");
  console.log(`${figureLog.length} figures, ${tableLog.length} tableaux references.`);
});
