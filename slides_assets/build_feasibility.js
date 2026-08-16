const pptxgen = require("pptxgenjs");

const NAVY = "1E2761";
const ICE = "CADCFC";
const ORANGE = "EB6834";
const WHITE = "FFFFFF";
const INK = "0B0B0B";
const MUTED = "52514E";
const CARD = "F4F6FB";
const GREEN = "0CA30C";
const MUTEDRED = "B0413E";

const ICONS = "./";

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "Adria Business & Technology - Stage AML";
  pres.title = "Faisabilite du projet AML - etat des lieux";

  // -----------------------------------------------------------------
  // 1. TITRE
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: NAVY };
    s.addText("POINT TUTEUR", {
      x: 0.6, y: 2.5, w: 12, h: 0.4, fontSize: 13, bold: true, color: ORANGE, fontFace: "Calibri", charSpacing: 2,
    });
    s.addText("Faisabilite du projet AML", {
      x: 0.6, y: 2.9, w: 12, h: 1.0, fontSize: 40, bold: true, color: WHITE, fontFace: "Cambria", margin: 0,
    });
    s.addText("Ce qu'on sait, typologie par typologie - structuring/smurfing, cash-intensif, reseau/graphe, calibration marocaine", {
      x: 0.6, y: 3.85, w: 11, h: 0.6, fontSize: 16, color: ICE, fontFace: "Calibri",
    });
  }

  // -----------------------------------------------------------------
  // 2. TROIS NIVEAUX DE CONFIANCE
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    s.addText("BILAN", {
      x: 0.6, y: 0.42, w: 11, h: 0.3, fontSize: 12, bold: true, color: ORANGE, fontFace: "Calibri", charSpacing: 2,
    });
    s.addText("Trois niveaux de confiance, pas un verdict unique", {
      x: 0.6, y: 0.72, w: 12.1, h: 0.7, fontSize: 27, bold: true, color: NAVY, fontFace: "Cambria", margin: 0,
    });

    const cols = [
      {
        icon: "checkcircle_green", color: GREEN, label: "PROUVE",
        points: [
          ["Structuring/Smurfing detectable et exploitable", "74,8% precision / 50,1% rappel, valide par split temporel out-of-time. ~1 500x moins d'alertes qu'un moteur de regles seul."],
          ["Reseau/graphe : la meilleure precision des trois prototypes", "98,9% precision / 54,1% rappel, 657 alertes - une fuite de donnees initiale (100% precision suspecte) a ete detectee et corrigee, signe de rigueur plutot que de faiblesse."],
          ["Ancrage reglementaire marocain verifie, pas suppose", "CGI Art. 11-II/106/193 (cash-intensif) ; Cas n°22 MENAFATF - affaire reelle instruite par la cellule de renseignement financier marocaine (structuring et reseau) ; priorites BAM (regles RM1/RM2)."],
        ],
      },
      {
        icon: "alerttriangle_orange", color: ORANGE, label: "NUANCE",
        points: [
          ["La faisabilite n'est pas uniforme", "Structuring bien detecte (58,8% rappel), Smurfing plus faible (32,9%) - meme au sein d'une typologie \"prouvee\"."],
          ["Cash-intensif et reseau : precision solide, rappel plus modere", "Cash-intensif 73,8%/35,3% (344 alertes) ; reseau 98,9%/54,1%, homogene entre les 9 typologies (46-66%) - motifs plus diffus qu'un seuil net."],
        ],
      },
      {
        icon: "helpcircle_red", color: MUTEDRED, label: "PAS ENCORE VALIDE",
        points: [
          ["Tout repose sur des donnees synthetiques", "SAML-D prouve que le motif est apprenable, pas qu'il tiendra sur du bruit reel (comportements atypiques legitimes, erreurs de saisie)."],
          ["PaySim : typologie incompatible, pas encore de donnees reelles exploitables", "99,7% des comptes frauduleux PaySim sont a usage unique (aucun historique) - notre approche comportementale ne s'applique pas. Confirme que la methode doit s'adapter a la structure de la fraude, pas l'inverse."],
        ],
      },
    ];

    const colW = 3.95, gap = 0.15, startX = 0.55, y = 1.55, colH = 5.55;
    cols.forEach((col, i) => {
      const x = startX + i * (colW + gap);
      s.addShape("roundRect", { x, y, w: colW, h: colH, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });

      s.addImage({ path: ICONS + col.icon + ".png", x: x + 0.3, y: y + 0.25, w: 0.5, h: 0.5 });
      s.addText(col.label, {
        x: x + 0.9, y: y + 0.25, w: colW - 1.15, h: 0.5, fontSize: 14, bold: true, color: col.color,
        fontFace: "Calibri", valign: "middle",
      });

      let cy = y + 0.95;
      const perPoint = (colH - 0.95) / col.points.length;
      col.points.forEach((p) => {
        s.addText(p[0], { x: x + 0.28, y: cy, w: colW - 0.56, h: 0.42, fontSize: 12, bold: true, color: NAVY, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.05 });
        s.addText(p[1], { x: x + 0.28, y: cy + 0.42, w: colW - 0.56, h: perPoint - 0.5, fontSize: 10, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.15 });
        cy += perPoint;
      });
    });
    s.addText("Adria Business & Technology - Detection AML", {
      x: 7.3, y: 7.28, w: 5.5, h: 0.3, fontSize: 9, color: MUTED, fontFace: "Calibri", align: "right",
    });
  }

  // -----------------------------------------------------------------
  // 3. CONSTAT TRANSVERSAL / RECOMMANDATION
  // -----------------------------------------------------------------
  {
    const s = pres.addSlide();
    s.background = { color: WHITE };
    s.addText("RECOMMANDATION", {
      x: 0.6, y: 0.42, w: 11, h: 0.3, fontSize: 12, bold: true, color: ORANGE, fontFace: "Calibri", charSpacing: 2,
    });
    s.addText("Le prochain jalon utile : la profondeur, pas la largeur", {
      x: 0.6, y: 0.72, w: 12.1, h: 0.8, fontSize: 27, bold: true, color: NAVY, fontFace: "Cambria", margin: 0,
    });

    s.addShape("roundRect", { x: 0.6, y: 2.0, w: 12.1, h: 2.0, rectRadius: 0.08, fill: { color: NAVY }, line: { type: "none" } });
    s.addText([
      { text: "La question de faisabilite technique n'est plus ouverte pour structuring/smurfing, ni pour cash-intensif, ni pour reseau/graphe (3 prototypes valides par split temporel out-of-time). ", options: { bold: true, color: WHITE } },
      { text: "Elle reste ouverte pour la robustesse face a des donnees reelles - PaySim s'est avere le mauvais vehicule pour y repondre - et pour la calibration exacte du seuil structuring, la loi marocaine 43-05 etant a declaration de soupcon plutot qu'a seuil publie.", options: { color: ICE } },
    ], { x: 0.95, y: 2.3, w: 11.5, h: 1.4, fontSize: 15, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.25 });

    const steps = [
      ["1", "Ameliorer le cash-intensif", "Feature engineering plus riche sur les motifs de frequence/cumul"],
      ["2", "Chercher des donnees reelles adaptees", "PaySim ecarte (comptes frauduleux a usage unique, typologie incompatible) - trouver un jeu de donnees comportemental reel"],
      ["3", "Elargir a la Phase 2", "PEP/notaires - seulement une fois 1 et 2 acquis"],
    ];
    const cardW = 3.85, gap = 0.3, startX = 0.7, y = 4.4;
    steps.forEach((st, i) => {
      const x = startX + i * (cardW + gap);
      s.addShape("roundRect", { x, y, w: cardW, h: 2.2, rectRadius: 0.08, fill: { color: CARD }, line: { type: "none" } });
      s.addText(st[0], { x: x + 0.25, y: y + 0.2, w: 0.8, h: 0.6, fontSize: 26, bold: true, color: ORANGE, fontFace: "Cambria" });
      s.addText(st[1], { x: x + 0.25, y: y + 0.85, w: cardW - 0.5, h: 0.5, fontSize: 15, bold: true, color: NAVY, fontFace: "Calibri" });
      s.addText(st[2], { x: x + 0.25, y: y + 1.35, w: cardW - 0.5, h: 0.75, fontSize: 12, color: INK, fontFace: "Calibri", valign: "top", lineSpacingMultiple: 1.2 });
    });
  }

  await pres.writeFile({ fileName: "../faisabilite_tuteur.pptx" });
  console.log("Deck written: faisabilite_tuteur.pptx");
})();
