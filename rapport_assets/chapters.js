const { Paragraph, TextRun, AlignmentType } = require("docx");
const H = require("./build_rapport.js");
const { body, bodyRuns, h1, h2, h3, bullets, pageBreak, chapterTitlePage, figure, simpleTable,
        metrics, metricsCash, metricsReseau, business, TNR } = H;

// ===========================================================================
// CHAPITRE 1 : PRESENTATION DE L'ORGANISME D'ACCUEIL ET DU PROJET
// ===========================================================================
const chapitre1 = [
  ...chapterTitlePage(1, "Presentation de l'organisme d'accueil et du projet",
    "Ce chapitre presente Adria Business & Technology, le contexte reglementaire et commercial dans lequel s'inscrit ce stage, ainsi que la methode de conduite de projet retenue."),

  h1(1, "Presentation de l'organisme d'accueil et du projet"),
  body("Introduction", { children: [new TextRun({ text: "Introduction", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre situe le cadre du stage : l'entreprise d'accueil, le contexte metier et reglementaire du projet, et la maniere dont le projet a ete conduit."),

  h2("1.1", "Presentation d'Adria Business & Technology"),
  body("Adria Business & Technology est une entreprise marocaine positionnee sur le conseil et l'integration de solutions technologiques pour le secteur bancaire et financier. Son positionnement repose sur une connaissance approfondie du contexte reglementaire marocain et sur des relations commerciales etablies avec des etablissements bancaires, plutot que sur un avantage purement technique ou sur la possession prealable de donnees transactionnelles."),
  body("Ce positionnement a une consequence directe sur la maniere dont ce stage a ete mene : Adria ne dispose ni de donnees bancaires reelles, ni de schema de donnees, ni de connecteurs vers le core banking de ses clients potentiels - un point verifie explicitement en debut de stage plutot que suppose. L'entreprise souhaite neanmoins developper une offre de detection du blanchiment de capitaux (Anti-Money Laundering, AML) adaptee aux typologies marocaines, pour se positionner sur ce segment aupres de ses clients bancaires."),

  h2("1.2", "Contexte du projet"),
  h3("1.2.1", "La lutte contre le blanchiment de capitaux au Maroc"),
  body("La lutte contre le blanchiment de capitaux et le financement du terrorisme (LBC/FT) constitue un enjeu reglementaire croissant pour les etablissements financiers marocains. L'Autorite Nationale du Renseignement Financier (ANRF) publie regulierement des rapports faisant etat d'une diversification des typologies detectees et d'une intensification des efforts de conformite. Les banques marocaines doivent aujourd'hui disposer de dispositifs de surveillance transactionnelle capables de detecter des schemas de blanchiment de plus en plus sophistiques, tout en maitrisant le volume d'alertes genere pour rester exploitable par des equipes de conformite aux ressources limitees."),
  h3("1.2.2", "Le constat qui oriente l'approche du stage"),
  body("Le constat de depart - l'absence de donnees reelles et de connecteurs chez Adria - oriente directement la methodologie retenue pour ce stage. Plutot que de suivre le cheminement classique Data Engineering -> Business Intelligence -> cas d'usage IA (qui suppose une donnee deja organisee), l'approche retenue est inversee : Machine Learning d'abord, pour valider que les motifs de blanchiment cibles sont effectivement detectables ; Business Intelligence ensuite, pour rendre les resultats exploitables via un tableau de bord ; intelligence artificielle generative enfin, pour expliquer chaque alerte a l'analyste. Cette sequence permet de prouver la faisabilite technique avant d'investir dans une infrastructure de donnees qui n'existe pas encore chez Adria."),
  body("Consequence assumee de cette sequence : ce stage ne comporte volontairement aucun veritable travail de data engineering (au sens infrastructure de donnees), et il faut le nommer explicitement plutot que le laisser dans l'implicite. Construire un pipeline d'ingestion, un entrepot de donnees ou une orchestration planifiee suppose une source de donnees reelle a organiser - en construire un pour des donnees qui n'existent pas encore chez Adria aurait ete un investissement premature, deconnecte de tout besoin reel verifiable. Ce que ce stage utilise a la place est un mapping de colonnes par correspondance de noms candidats (cf. Chapitre 3, section 3.2), suffisant pour un prototype mais nettement plus fragile qu'un vrai mapping de schema vers un export core banking reel. De la meme maniere, il n'existe aujourd'hui aucune validation systematique de la qualite des donnees, aucune orchestration automatisee des trois pipelines (executes manuellement), aucun entrepot de donnees (les scripts operent directement sur des fichiers CSV plats), et aucune tracabilite de version des donnees ou des variables calculees. Ces briques constituent le chantier naturel qui suivrait un partenariat bancaire reel (cf. Conclusion, Chemin vers l'integration bancaire) - les construire avant d'avoir une donnee reelle a organiser aurait ete prematuré, pas rigoureux."),
  h3("1.2.3", "Roadmap du projet"),
  body("Le projet s'inscrit dans une feuille de route en trois phases, etablie a partir d'un scoring de faisabilite realise en debut de stage :"),
  ...bullets([
    "Phase 1 - Structuring/Smurfing et typologies cash-intensif : phase couverte par ce stage, objet du present rapport.",
    "Phase 2 - Personnes Politiquement Exposees (PEP) et notaires : necessite des sources de donnees complementaires (listes PEP, actes notaries).",
    "Phase 3 - Societes ecrans et immobilier : necessite l'acces a des registres externes marocains (OMPIC pour le registre du commerce, ANCFCC pour le foncier).",
  ]),
  body("Ce rapport couvre exclusivement la Phase 1, qui a elle-meme ete etendue en cours de stage d'un prototype unique (structuring/smurfing) a trois prototypes complementaires, comme detaille au Chapitre 4."),

  h2("1.3", "Conduite du projet"),
  h3("1.3.1", "Donnees utilisees"),
  body("En l'absence de donnees bancaires marocaines reelles - une limite verifiee comme valable pour l'ensemble du secteur, pas specifique a Adria, aucune institution ne publiant de donnees transactionnelles nominatives pour des raisons de secret bancaire - le stage s'appuie sur SAML-D, un jeu de donnees synthetique de 9,5 millions de transactions dont les typologies de blanchiment sont explicitement labellisees. Cette caracteristique est essentielle : elle permet d'entrainer un modele supervise et de mesurer precisement sa performance par typologie, ce qui ne serait pas possible avec un jeu de donnees a label binaire simple. Le jeu de donnees PaySim (transactions de mobile money) a egalement ete explore en cours de stage dans la perspective d'une validation croisee ; les raisons de son abandon pour cet usage sont detaillees au Chapitre 4."),
  h3("1.3.2", "Methode de conduite du projet"),
  body("Le projet a ete conduit de maniere iterative : chaque prototype a fait l'objet d'un cycle complet construction -> validation -> diagnostic honnete des limites, avant d'passer au prototype suivant. Cette rigueur a permis de detecter et corriger deux erreurs methodologiques reelles en cours de route (detaillees au Chapitre 4) plutot que de les decouvrir tardivement ou de ne pas les detecter du tout - un point que ce rapport documente explicitement plutot que de le passer sous silence."),
  h3("1.3.3", "Planification"),
  body("Le stage, d'une duree de deux mois, s'est articule autour des etapes suivantes : etat des lieux et cadrage (semaines 1-2), construction et validation du premier prototype structuring/smurfing (semaines 3-4), extension aux prototypes cash-intensif et reseau/graphe (semaines 5-6), consolidation (dashboard unifie, API de scoring, supports de restitution) et redaction du present rapport (semaines 7-8)."),

  body("Conclusion", { children: [new TextRun({ text: "Conclusion", font: TNR, size: 26, bold: true })] }),
  body("Ce premier chapitre a pose le cadre du stage : une entreprise sans acces a des donnees reelles, positionnee commercialement plutot que techniquement, et une methodologie adaptee a cette contrainte. Le chapitre suivant detaille le cadrage technique et la methodologie generale retenue pour repondre a cette contrainte."),
];

// ===========================================================================
// CHAPITRE 2 : CADRAGE ET METHODOLOGIE
// ===========================================================================
const chapitre2 = [
  ...chapterTitlePage(2, "Cadrage et methodologie",
    "Ce chapitre presente le cadrage technique du projet : le jeu de donnees utilise, les typologies ciblees, et la methodologie generale appliquee a l'ensemble des prototypes."),

  h1(2, "Cadrage et methodologie"),
  body("Introduction", { children: [new TextRun({ text: "Introduction", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre detaille les donnees mobilisees et la methodologie commune aux trois prototypes developpes durant le stage, avant que le Chapitre 4 ne presente les resultats specifiques a chacun."),

  h2("2.1", "Etat de l'art : approches de detection AML"),
  body("Trois familles d'approches coexistent dans la detection du blanchiment de capitaux, et ce stage s'inscrit deliberement dans leur articulation plutot que dans le remplacement de l'une par l'autre."),
  h3("2.1.1", "Les moteurs de regles"),
  body("Historiquement, la premiere generation de systemes AML repose sur des regles metier explicites (seuil de montant, frequence, cumul) - une approche encore largement utilisee car directement auditable par un regulateur et sans boite noire. Sa limite structurelle est bien documentee dans la litterature professionnelle du secteur (rapports typologiques FATF/GAFI) et confirmee empiriquement dans ce stage : un moteur de regles seul genere un volume d'alertes largement disproportionne par rapport au nombre de cas reels, noyant l'analyste sous les faux positifs (cf. section 4.4, ~1 500 fois plus d'alertes qu'avec un modele ML sur le prototype 1)."),
  h3("2.1.2", "L'apprentissage automatique supervise"),
  body("La deuxieme generation, a laquelle appartiennent les trois prototypes de ce stage, applique une classification supervisee (le plus souvent des forets aleatoires ou du gradient boosting, comme XGBoost ici) sur des variables comportementales calculees par compte. Cette approche suppose l'existence d'exemples labellises en nombre suffisant - une contrainte forte en conditions reelles ou les cas confirmes de blanchiment sont rares et les enquetes longues, ce qui explique pourquoi SAML-D, avec son label explicite par typologie, a ete retenu comme terrain d'apprentissage pour ce stage plutot qu'un jeu de donnees bancaire reel inaccessible a Adria."),
  h3("2.1.3", "L'analyse de reseau"),
  body("La troisieme famille, plus recente dans son adoption operationnelle, s'interesse a la structure relationnelle entre comptes plutot qu'au comportement individuel d'un compte isole - cycles de transactions, concentration de flux (fan-in/fan-out), grappes denses. C'est l'approche du prototype 3 de ce stage (NetworkX, cf. Chapitre 3). Elle est complementaire, non substituable, aux deux precedentes : un compte isolement anodin peut ne devenir suspect qu'en tant que noeud d'un motif de graphe plus large - un angle mort structurel des deux premieres approches."),
  body("Ce stage ne tranche pas entre ces trois familles mais les orchestre : chaque prototype combine un moteur de regles (traduisant une reference reglementaire explicite, verifiable par un auditeur) et un modele ML (capturant des combinaisons de signaux qu'une regle simple ne peut exprimer), le tout organise en trois detecteurs specialises plutot qu'un classificateur unique fusionne - un choix architectural justifie empiriquement au Chapitre 4."),

  h2("2.2", "Le jeu de donnees SAML-D"),
  body("SAML-D est un jeu de donnees synthetique de 9 504 852 transactions, comportant les colonnes suivantes : horodatage (Time, Date), compte emetteur et beneficiaire (Sender_account, Receiver_account), montant (Amount), devises de paiement et de reception, localisation des banques emettrice et receptrice, type de paiement (virement, especes, carte, cheque...), et deux colonnes de label : Is_laundering (indicateur binaire) et Laundering_type (typologie precise parmi dix-sept categories)."),
  body("Cette granularite de label est le principal atout de ce jeu de donnees pour un stage de faisabilite : elle permet de mesurer un rappel par typologie plutot qu'un seul chiffre agrege, et de diagnostiquer precisement pourquoi un motif est plus ou moins bien detecte."),
  ...simpleTable(2, "Repartition des principales typologies suspectes dans SAML-D",
    ["Typologie", "Nombre de cas", "Prototype cible"],
    [
      ["Structuring", "1 870", "Prototype 1"],
      ["Smurfing", "932", "Prototype 1"],
      ["Cash_Withdrawal", "1 334", "Prototype 2"],
      ["Deposit-Send", "945", "Prototype 2"],
      ["Cycle, Fan_In, Fan_Out, Bipartite, etc. (9 typologies)", "3 749 (cumule)", "Prototype 3"],
    ], [4200, 2400, 2400]),

  h2("2.3", "Methodologie commune aux trois prototypes"),
  h3("2.3.1", "Architecture generale"),
  body("Chaque prototype suit la meme architecture en sept etapes, afin de garantir une comparabilite des resultats entre prototypes : chargement des donnees et detection automatique des colonnes, feature engineering, application de regles metier de reference, construction du jeu d'entrainement, entrainement et evaluation du modele, analyse d'erreurs, et export pour restitution. Le detail technique de cette architecture est presente au Chapitre 3."),
  h3("2.3.2", "Validation par split temporel out-of-time"),
  body("Point methodologique central de ce stage : la validation de chaque modele repose sur un split temporel (out-of-time) plutot que sur un split aleatoire. Un split aleatoire peut donner des resultats artificiellement optimistes si le modele \"voit\" des motifs temporellement proches entre l'ensemble d'entrainement et l'ensemble de test. Le split temporel elimine ce risque en entrainant le modele exclusivement sur les transactions anterieures a une date de coupure, et en le testant uniquement sur des transactions posterieures, jamais vues a l'entrainement - une condition proche de ce que vivrait un modele reellement deploye."),
  body("Pour le prototype 1 (structuring/smurfing), cette methode a ete comparee explicitement a un split aleatoire : l'ecart de performance mesure (0,2 a 0,6 point de precision et de rappel) est du bruit statistique, ce qui constitue une preuve de robustesse plutot qu'une simple hypothese - le modele a appris un motif reel, pas les particularites d'une periode."),
  h3("2.3.3", "Tuning du seuil de decision"),
  body("Un modele de classification comme XGBoost produit un score continu entre 0 et 1 par transaction. Le seuil par defaut de 0,5 n'est pas necessairement le point de fonctionnement optimal : pour chaque prototype, ce seuil est optimise sur la courbe precision-rappel, en maximisant le F1-score sous une contrainte de rappel minimal adaptee a la difficulte du prototype (detaillee au Chapitre 4)."),
  h3("2.3.4", "Diagnostic de calibration"),
  body("Pour chaque prototype, un diagnostic de calibration verifie si le modele produit des scores extremes (proches de 0 ou de 1) ou des scores intermediaires refletant une incertitude graduee. Un exces de scores extremes, mesure via la part de predictions hors de l'intervalle [0,01 ; 0,99] et via le score de Brier, peut signaler soit un motif reellement tres separable (plausible sur des donnees synthetiques generees par regles), soit un risque de sur-apprentissage qui ne generaliserait pas a des donnees reelles bruitees. Ce phenomene a ete observe concretement en fin de stage lors de tests manuels du scorer : les scores produits se regroupent presque tous pres de 0 ou de 1, une consequence attendue de la separabilite quasi parfaite des typologies generees algorithmiquement dans SAML-D (aucun cas ambigu, contrairement a de vraies donnees bancaires bruitees) plutot qu'un signe de defaillance du modele."),

  h2("2.4", "Calibration reglementaire marocaine"),
  body("Pour le prototype cash-intensif, une recherche a ete menee afin de calibrer les regles metier sur des references reglementaires marocaines reelles plutot que sur des hypotheses. Cette recherche a d'abord ecarte une piste non fondee : le Haut-Commissariat au Plan (HCP) publie des statistiques sur la contribution de chaque secteur a l'economie informelle (47% des unites de production informelles relevent du commerce, par exemple), mais ne publie aucune statistique de ratio de paiement en especes attendu par secteur - un ratio sectoriel invente aurait ete methodologiquement infonde."),
  body("La recherche a en revanche identifie des seuils reglementaires directement exploitables dans le Code General des Impots (CGI) marocain : l'article 11-II limite la deductibilite des charges payees en especes a 5 000 DH par jour et 50 000 DH par mois et par fournisseur ; l'article 106 applique une logique similaire pour la TVA ; l'article 193 sanctionne d'une amende de 6% toute facture de 20 000 DH ou plus reglee en especes. Ces trois seuils, verifies aupres de sources fiscales marocaines citables, ont servi a calibrer les regles metier du prototype cash-intensif, comme detaille au Chapitre 4."),

  body("Conclusion", { children: [new TextRun({ text: "Conclusion", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre a presente le jeu de donnees et la methodologie commune aux trois prototypes du stage. Le chapitre suivant detaille l'implementation technique de cette methodologie."),
];

module.exports = { chapitre1, chapitre2 };
