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
  specialTitle("Introduction Generale"),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "L'activite d'une banque repose en grande partie sur la confiance et sur le respect d'un cadre reglementaire de plus en plus exigeant, dont la lutte contre le blanchiment de capitaux constitue une composante centrale. C'est dans ce contexte qu'Adria Business & Technology, entreprise marocaine positionnee sur le conseil et l'integration de solutions pour le secteur bancaire, souhaite developper une offre de detection du blanchiment de capitaux adaptee aux typologies marocaines.",
      font: TNR, size: 24,
    })],
  }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "Ce projet presente une particularite structurante : Adria ne dispose d'aucune donnee bancaire reelle, ni d'acces au core banking de ses clients potentiels. C'est dans ce cadre que s'inscrit le present stage de fin d'annee, dont l'objectif est de demontrer la faisabilite technique d'une detection par apprentissage automatique, en construisant et validant la methodologie sur des jeux de donnees synthetiques labellises, avant d'envisager une validation sur donnees reelles lors d'un futur partenariat bancaire.",
      font: TNR, size: 24,
    })],
  }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 360, after: 200 },
    children: [new TextRun({
      text: "Le present rapport s'articule autour de quatre chapitres. Le premier presente l'organisme d'accueil et le contexte du projet. Le second detaille le cadrage technique et la methodologie commune retenue. Le troisieme decrit l'architecture technique mise en place. Le quatrieme presente en detail la realisation et les resultats des trois prototypes construits durant le stage - structuring/smurfing, cash-intensif et analyse de reseau - ainsi que leur traduction en valeur metier. Le rapport se conclut par un bilan honnete des limites de ce travail et par le chemin identifie vers une integration bancaire reelle.",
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
