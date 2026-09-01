const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  PageBreak, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, PageNumber, Header, Footer, TableOfContents, NumberFormat,
  VerticalAlign, TabStopType, TabStopPosition, LevelFormat,
} = require("docx");

const CHARTS = "../charts/";
const TNR = "Times New Roman";

// ---------------------------------------------------------------------------
// Donnees (chargees depuis les fichiers reels du projet - pas de chiffres inventes)
// ---------------------------------------------------------------------------
const metrics = JSON.parse(fs.readFileSync("../metrics.json", "utf-8"));
const metricsCash = JSON.parse(fs.readFileSync("../metrics_cash_intensif.json", "utf-8"));
const metricsReseau = JSON.parse(fs.readFileSync("../metrics_reseau.json", "utf-8"));
const business = JSON.parse(fs.readFileSync("../business_value.json", "utf-8"));

const ETUDIANT = "OUYHIA AYOUB";
const ENCADRANT_ADRIA = "M. Taha BEN-ABBOU";

// ---------------------------------------------------------------------------
// Compteurs figures/tableaux (pour Liste des figures / Liste des tableaux)
// ---------------------------------------------------------------------------
const figureLog = [];
const tableLog = [];
let figCounter = {};
let tabCounter = {};

function nextFigNum(chapitre) {
  figCounter[chapitre] = (figCounter[chapitre] || 0) + 1;
  return `${chapitre}.${figCounter[chapitre]}`;
}
function nextTabNum(chapitre) {
  tabCounter[chapitre] = (tabCounter[chapitre] || 0) + 1;
  return `${chapitre}.${tabCounter[chapitre]}`;
}

// ---------------------------------------------------------------------------
// Helpers de mise en forme (respectent le template EMSI)
// ---------------------------------------------------------------------------

function body(text, opts = {}) {
  return new Paragraph({
    children: Array.isArray(text) ? text : [new TextRun({ text, font: TNR, size: 24 })],
    spacing: { line: 360, after: 200 },
    alignment: AlignmentType.JUSTIFIED,
    ...opts,
  });
}

function bodyRuns(parts) {
  // parts: [{text, bold, italic}]
  return new Paragraph({
    children: parts.map(p => new TextRun({ text: p.text, font: TNR, size: 24, bold: !!p.bold, italics: !!p.italic })),
    spacing: { line: 360, after: 200 },
    alignment: AlignmentType.JUSTIFIED,
  });
}

function specialTitle(text) {
  // Titres de sections speciales : gras centre 24 (=Times New Roman taille 24pt -> size 48 en half-points)
  return new Paragraph({
    children: [new TextRun({ text, font: TNR, size: 48, bold: true })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 400 },
  });
}

function italicCentered(text) {
  return new Paragraph({
    children: [new TextRun({ text, font: TNR, size: 32, italics: true })],
    alignment: AlignmentType.CENTER,
    spacing: { after: 200, line: 360 },
  });
}

function h1(chapNum, text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text: `Chapitre ${chapNum} : ${text}`, font: TNR, size: 36, bold: true })],
    spacing: { before: 400, after: 400 },
  });
}

function h2Bare(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text, font: TNR, size: 28, bold: true })],
    spacing: { before: 300, after: 200 },
  });
}

function h2(num, text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text: `${num}  ${text}`, font: TNR, size: 28, bold: true })],
    spacing: { before: 300, after: 200 },
  });
}

function h3(num, text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    children: [new TextRun({ text: `${num} ${text}`, font: TNR, size: 26, bold: true })],
    spacing: { before: 200, after: 150 },
  });
}

function bullets(items) {
  return items.map(t => new Paragraph({
    children: [new TextRun({ text: t, font: TNR, size: 24 })],
    bullet: { level: 0 },
    spacing: { after: 100, line: 300 },
  }));
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

function chapterTitlePage(chapNum, titre, objectif) {
  return [
    new Paragraph({ children: [], spacing: { before: 2000 } }),
    new Paragraph({
      children: [new TextRun({ text: `Chapitre ${chapNum} : `, font: TNR, size: 32 }),
                 new TextRun({ text: titre, font: TNR, size: 32, bold: true })],
      spacing: { after: 600 },
    }),
    new Paragraph({
      children: [new TextRun({ text: "Introduction", font: TNR, size: 26 })],
      spacing: { after: 300 },
    }),
    new Table({
      width: { size: 9000, type: WidthType.DXA },
      borders: {
        top: { style: BorderStyle.DASHED, size: 4, color: "888888" },
        bottom: { style: BorderStyle.DASHED, size: 4, color: "888888" },
        left: { style: BorderStyle.DASHED, size: 4, color: "888888" },
        right: { style: BorderStyle.DASHED, size: 4, color: "888888" },
      },
      rows: [new TableRow({ children: [new TableCell({
        width: { size: 9000, type: WidthType.DXA },
        margins: { top: 200, bottom: 200, left: 200, right: 200 },
        children: [new Paragraph({
          children: [new TextRun({ text: objectif, font: TNR, size: 24, italics: true })],
          spacing: { line: 360 }, alignment: AlignmentType.JUSTIFIED,
        })],
      })] })],
    }),
    pageBreak(),
  ];
}

function figure(chapNum, filename, caption, widthPx = 480, ratio = 1.62) {
  const num = nextFigNum(chapNum);
  const imgPath = CHARTS + filename;
  const imgBuffer = fs.readFileSync(imgPath);
  // ratio par defaut 1.62 : dimensions reelles des graphiques matplotlib (~2000x1250).
  // Les captures d'ecran du dashboard ont des proportions differentes - passer le ratio
  // reel (largeur/hauteur de l'image source) au lieu de forcer 1.62 evite de les etirer.
  const heightPx = Math.round(widthPx / ratio);
  figureLog.push({ num, caption });
  return [
    new Paragraph({
      children: [new ImageRun({ type: "png", data: imgBuffer, transformation: { width: widthPx, height: heightPx } })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 100 },
    }),
    new Paragraph({
      children: [new TextRun({ text: `Figure ${num}. ${caption}`, font: TNR, size: 22, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
    }),
  ];
}

function simpleTable(chapNum, caption, headerRow, rows, colWidths) {
  const num = nextTabNum(chapNum);
  tableLog.push({ num, caption });
  const totalWidth = 9000;
  const widths = colWidths || headerRow.map(() => Math.floor(totalWidth / headerRow.length));

  const mkCell = (text, bold, shade) => new TableCell({
    width: { size: widths[0], type: WidthType.DXA },
    shading: shade ? { type: ShadingType.CLEAR, fill: "041C40", color: "auto" } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 100, bottom: 100, left: 120, right: 120 },
    children: [new Paragraph({
      children: [new TextRun({ text: String(text), font: TNR, size: 22, bold, color: shade ? "FFFFFF" : "000000" })],
      alignment: AlignmentType.CENTER,
    })],
  });

  const header = new TableRow({
    tableHeader: true,
    children: headerRow.map((h, i) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      shading: { type: ShadingType.CLEAR, fill: "041C40", color: "auto" },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 100, bottom: 100, left: 120, right: 120 },
      children: [new Paragraph({
        children: [new TextRun({ text: String(h), font: TNR, size: 22, bold: true, color: "FFFFFF" })],
        alignment: AlignmentType.CENTER,
      })],
    })),
  });

  const bodyRows = rows.map(r => new TableRow({
    children: r.map((c, i) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      children: [new Paragraph({
        children: [new TextRun({ text: String(c), font: TNR, size: 22 })],
        alignment: AlignmentType.CENTER,
      })],
    })),
  }));

  return [
    new Paragraph({
      children: [new TextRun({ text: `Tableau ${num}. ${caption}`, font: TNR, size: 22, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 150 },
    }),
    new Table({ width: { size: totalWidth, type: WidthType.DXA }, columnWidths: widths, rows: [header, ...bodyRows] }),
    new Paragraph({ spacing: { after: 300 }, children: [] }),
  ];
}

module.exports = {
  body, bodyRuns, specialTitle, italicCentered, h1, h2, h2Bare, h3, bullets, pageBreak,
  chapterTitlePage, figure, simpleTable, figureLog, tableLog,
  metrics, metricsCash, metricsReseau, business, ETUDIANT, ENCADRANT_ADRIA, TNR,
};
