const { Paragraph, TextRun, AlignmentType } = require("docx");
const H = require("./build_rapport.js");
const { body, bodyRuns, h1, h2, h3, bullets, pageBreak, chapterTitlePage, figure, simpleTable,
        metrics, metricsCash, metricsReseau, business, TNR } = H;

// ===========================================================================
// CHAPITRE 1 : PRESENTATION DE L'ORGANISME D'ACCUEIL ET DU PROJET
// ===========================================================================
const chapitre1 = [
  ...chapterTitlePage(1, "Présentation de l'organisme d'accueil et du projet",
    "Ce chapitre présente Adria Business & Technology, le contexte réglementaire et commercial dans lequel s'inscrit ce stage, ainsi que la méthode de conduite de projet retenue."),

  h1(1, "Présentation de l'organisme d'accueil et du projet"),
  body("Introduction", { children: [new TextRun({ text: "Introduction", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre situe le cadre du stage : l'entreprise d'accueil, le contexte métier et réglementaire du projet, et la manière dont le projet a été conduit."),

  h2("1.1", "Présentation d'Adria Business & Technology"),
  body("Adria Business & Technology est une entreprise marocaine positionnee sur le conseil et l'intégration de solutions technologiques pour le secteur bancaire et financier. Son positionnement repose sur une connaissance approfondie du contexte réglementaire marocain et sur des relations commerciales établies avec des etablissements bancaires, plutôt que sur un avantage purement technique ou sur la possession préalable de données transactionnelles."),
  body("Ce positionnement a une conséquence directe sur la manière dont ce stage a été mené : Adria ne dispose ni de données bancaires réelles, ni de schéma de données, ni de connecteurs vers le core banking de ses clients potentiels - un point vérifié explicitement en début de stage plutôt que suppose. L'entreprise souhaite néanmoins développer une offre de détection du blanchiment de capitaux (Anti-Money Laundering, AML) adaptee aux typologies marocaines, pour se positionner sur ce segment auprès de ses clients bancaires."),

  h2("1.2", "Contexte du projet"),
  h3("1.2.1", "La lutte contre le blanchiment de capitaux au Maroc"),
  body("La lutte contre le blanchiment de capitaux et le financement du terrorisme (LBC/FT) constitue un enjeu réglementaire croissant pour les etablissements financiers marocains. L'Autorité Nationale du Renseignement Financier (ANRF) publie régulièrement des rapports faisant état d'une diversification des typologies détectées et d'une intensification des efforts de conformité. Les banques marocaines doivent aujourd'hui disposer de dispositifs de surveillance transactionnelle capables de détecter des schemas de blanchiment de plus en plus sophistiques, tout en maitrisant le volume d'alertes généré pour rester exploitable par des équipes de conformité aux ressources limitées."),
  h3("1.2.2", "Le constat qui oriente l'approche du stage"),
  body("Le constat de départ - l'absence de données réelles et de connecteurs chez Adria - oriente directement la méthodologie retenue pour ce stage. Plutôt que de suivre le cheminement classique Data Engineering -> Business Intelligence -> cas d'usage IA (qui suppose une donnée déjà organisee), l'approche retenue est inversee : Machine Learning d'abord, pour valider que les motifs de blanchiment cibles sont effectivement détectables ; Business Intelligence ensuite, pour rendre les résultats exploitables via un tableau de bord ; intelligence artificielle generative enfin, pour expliquer chaque alerte a l'analyste. Cette séquence permet de prouver la faisabilité technique avant d'investir dans une infrastructure de données qui n'existe pas encore chez Adria."),
  body("Conséquence assumee de cette séquence : ce stage ne comporte volontairement aucun véritable travail de data engineering (au sens infrastructure de données), et il faut le nommer explicitement plutôt que le laisser dans l'implicite. Construire un pipeline d'ingestion, un entrepôt de données ou une orchestration planifiée suppose une source de données réelle à organiser - en construire un pour des données qui n'existent pas encore chez Adria aurait été un investissement prématuré, déconnecté de tout besoin réel vérifiable. Ce que ce stage utilisé à la place est un mapping de colonnes par correspondance de noms candidats (cf. Chapitre 3, section 3.2), suffisant pour un prototype mais nettement plus fragile qu'un vrai mapping de schéma vers un export core banking réel. De la même manière, il n'existe aujourd'hui aucune validation systématique de la qualité des données, aucune orchestration automatisée des trois pipelines (exécutés manuellement), aucun entrepôt de données (les scripts opèrent directement sur des fichiers CSV plats), et aucune traçabilité de version des données ou des variables calculees. Ces briques constituent le chantier naturel qui suivrait un partenariat bancaire réel (cf. Conclusion, Chemin vers l'intégration bancaire) - les construire avant d'avoir une donnée réelle à organiser aurait été prematuré, pas rigoureux."),
  h3("1.2.3", "Roadmap du projet"),
  body("Le projet s'inscrit dans une feuille de route en trois phases, établie a partir d'un scoring de faisabilité realise en début de stage :"),
  ...bullets([
    "Phase 1 - Structuring/Smurfing et typologies cash-intensif : phase couverte par ce stage, objet du présent rapport.",
    "Phase 2 - Personnes Politiquement Exposees (PEP) et notaires : nécessite des sources de données complémentaires (listes PEP, actes notaries).",
    "Phase 3 - Sociétés ecrans et immobilier : nécessite l'accès à des registres externes marocains (OMPIC pour le registre du commerce, ANCFCC pour le foncier).",
  ]),
  body("Ce rapport couvre exclusivement la Phase 1, qui a elle-même été étendue en cours de stage d'un prototype unique (structuring/smurfing) a trois prototypes complémentaires, comme detaille au Chapitre 4."),

  h2("1.3", "Conduite du projet"),
  h3("1.3.1", "Données utilisées"),
  body("En l'absence de données bancaires marocaines réelles - une limite vérifiée comme valable pour l'ensemble du secteur, pas spécifique a Adria, aucune institution ne publiant de données transactionnelles nominatives pour des raisons de secret bancaire - le stage s'appuie sur SAML-D, un jeu de données synthétique de 9,5 millions de transactions dont les typologies de blanchiment sont explicitement labellisées. Cette caractéristique est essentielle : elle permet d'entraîner un modèle supervise et de mesurer précisément sa performance par typologie, ce qui ne serait pas possible avec un jeu de données a label binaire simple. Le jeu de données PaySim (transactions de mobile money) a également été explore en cours de stage dans la perspective d'une validation croisee ; les raisons de son abandon pour cet usage sont detaillees au Chapitre 4."),
  h3("1.3.2", "Méthode de conduite du projet"),
  body("Le projet a été conduit de manière iterative : chaque prototype a fait l'objet d'un cycle complet construction -> validation -> diagnostic honnête des limites, avant d'passer au prototype suivant. Cette rigueur a permis de détecter et corriger deux erreurs méthodologiques réelles en cours de route (detaillees au Chapitre 4) plutôt que de les découvrir tardivement ou de ne pas les détecter du tout - un point que ce rapport documente explicitement plutôt que de le passer sous silence."),
  h3("1.3.3", "Planification"),
  body("Le stage, d'une durée de deux mois, s'est articule autour des étapes suivantes : état des lieux et cadrage (semaines 1-2), construction et validation du premier prototype structuring/smurfing (semaines 3-4), extension aux prototypes cash-intensif et réseau/graphe (semaines 5-6), consolidation (dashboard unifie, API de scoring, supports de restitution) et rédaction du présent rapport (semaines 7-8)."),

  h2("1.4", "Panorama des solutions existantes"),
  body("Avant de concevoir l'architecture présentée au Chapitre 3, un panorama rapide des solutions AML déjà présentés sur le marche a été utile pour situer le positionnement de ce prototype, plutôt que de partir d'une feuille blanche sans référence au contexte concurrentiel. Le marche de la détection AML pour le secteur bancaire est dominé par un petit nombre d'éditeurs generalistes bien établis - SAS Anti-Money Laundering, NICE Actimize et Oracle Financial Crime and Compliance Management (FCCM) figurent parmi les références les plus citees dans la littérature professionnelle du secteur - dont l'offre combine typiquement un moteur de règles configurable, un module de scoring statistique ou de machine learning, et une couche de gestion de cas (case management) pour le suivi des alertes par les équipes de conformité."),
  body("Ce type de solution présente deux caracteristiques structurantes pour la réflexion menée durant ce stage. D'une part, ces plateformes sont conçues pour être parametrees sur les données et la réglementation locale du client final, pas livrees avec un modèle pre-entraîne universel - une confirmation indirecte que l'approche retenue ici (calibrer les règles métier sur des seuils réglementaires marocains réels, cf. section 2.4, plutôt que sur des seuils génériques importes) va dans le sens des pratiques du marche. D'autre part, leur coût de licence et d'intégration est généralement dimensionne pour de grandes banques internationales, ce qui laisse un espace réel pour une offre plus légère, positionnee spécifiquement sur le contexte marocain, plutôt qu'une concurrence frontale sur les mêmes fonctionnalites."),
  body("Ce panorama confirme aussi, en creux, un choix architectural déjà justifie au Chapitre 3 (section 3.3.1) : les éditeurs generalistes eux-mêmes separent typiquement un criblage de sanctions/PEP en temps réel d'une détection comportementale en cycles batch périodiques - la même séparation retenue pour ce prototype n'est donc pas une simplification liée au périmètre réduit d'un stage, mais un choix architectural cohérent avec la pratique établie du secteur."),

  body("Conclusion", { children: [new TextRun({ text: "Conclusion", font: TNR, size: 26, bold: true })] }),
  body("Ce premier chapitre a pose le cadre du stage : une entreprise sans accès à des données réelles, positionnee commercialement plutôt que techniquement, et une méthodologie adaptee a cette contrainte. Le chapitre suivant detaille le cadrage technique et la méthodologie générale retenue pour répondre a cette contrainte."),
];

// ===========================================================================
// CHAPITRE 2 : CADRAGE ET METHODOLOGIE
// ===========================================================================
const chapitre2 = [
  ...chapterTitlePage(2, "Cadrage et méthodologie",
    "Ce chapitre présente le cadrage technique du projet : le jeu de données utilisé, les typologies ciblees, et la méthodologie générale appliquee à l'ensemble des prototypes."),

  h1(2, "Cadrage et méthodologie"),
  body("Introduction", { children: [new TextRun({ text: "Introduction", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre detaille les données mobilisees et la méthodologie commune aux trois prototypes developpes durant le stage, avant que le Chapitre 4 ne présente les résultats spécifiques a chacun."),

  h2("2.1", "État de l'art : approches de détection AML"),
  body("Trois familles d'approches coexistent dans la détection du blanchiment de capitaux, et ce stage s'inscrit délibérément dans leur articulation plutôt que dans le remplacement de l'une par l'autre."),
  h3("2.1.1", "Les moteurs de règles"),
  body("Historiquement, la première génération de systèmes AML repose sur des règles métier explicites (seuil de montant, fréquence, cumul) - une approche encore largement utilisée car directement auditable par un régulateur et sans boîte noire. Sa limite structurelle est bien documentee dans la littérature professionnelle du secteur (rapports typologiques FATF/GAFI) et confirmee empiriquement dans ce stage : un moteur de règles seul généré un volume d'alertes largement disproportionne par rapport au nombre de cas réels, noyant l'analyste sous les faux positifs (cf. section 4.4, ~1 500 fois plus d'alertes qu'avec un modèle ML sur le prototype 1)."),
  h3("2.1.2", "L'apprentissage automatique supervise"),
  body("La deuxième génération, a laquelle appartiennent les trois prototypes de ce stage, applique une classification supervisee (le plus souvent des forets aleatoires ou du gradient boosting, comme XGBoost ici) sur des variables comportementales calculees par compte. Cette approche suppose l'existence d'exemples labellises en nombre suffisant - une contrainte forte en conditions réelles ou les cas confirmes de blanchiment sont rares et les enquetes longues, ce qui explique pourquoi SAML-D, avec son label explicite par typologie, a été retenu comme terrain d'apprentissage pour ce stage plutôt qu'un jeu de données bancaire réel inaccessible a Adria."),
  h3("2.1.3", "L'analyse de réseau"),
  body("La troisième famille, plus récente dans son adoption opérationnelle, s'intéressé a la structure relationnelle entre comptes plutôt qu'au comportement individuel d'un compte isolé - cycles de transactions, concentration de flux (fan-in/fan-out), grappes denses. C'est l'approche du prototype 3 de ce stage (NetworkX, cf. Chapitre 3). Elle est complémentaire, non substituable, aux deux precedentes : un compte isolement anodin peut ne devenir suspect qu'en tant que noeud d'un motif de graphe plus large - un angle mort structurel des deux premieres approches."),
  body("Ce stage ne tranche pas entre ces trois familles mais les orchestre : chaque prototype combine un moteur de règles (traduisant une référence réglementaire explicite, vérifiable par un auditeur) et un modèle ML (capturant des combinaisons de signaux qu'une règle simple ne peut exprimer), le tout organise en trois détecteurs specialises plutôt qu'un classificateur unique fusionne - un choix architectural justifie empiriquement au Chapitre 4."),

  h2("2.2", "Le jeu de données SAML-D"),
  body("SAML-D est un jeu de données synthétique de 9 504 852 transactions, comportant les colonnes suivantes : horodatage (Time, Date), compte émetteur et bénéficiaire (Sender_account, Receiver_account), montant (Amount), devises de paiement et de réception, localisation des banques emettrice et receptrice, type de paiement (virement, especes, carte, chèque...), et deux colonnes de label : Is_laundering (indicateur binaire) et Laundering_type (typologie précise parmi dix-sept categories)."),
  body("Cette granularité de label est le principal atout de ce jeu de données pour un stage de faisabilité : elle permet de mesurer un rappel par typologie plutôt qu'un seul chiffre agrégé, et de diagnostiquer précisément pourquoi un motif est plus ou moins bien détecte."),
  ...simpleTable(2, "Répartition des principales typologies suspectes dans SAML-D",
    ["Typologie", "Nombre de cas", "Prototype cible"],
    [
      ["Structuring", "1 870", "Prototype 1"],
      ["Smurfing", "932", "Prototype 1"],
      ["Cash_Withdrawal", "1 334", "Prototype 2"],
      ["Deposit-Send", "945", "Prototype 2"],
      ["Cycle, Fan_In, Fan_Out, Bipartite, etc. (9 typologies)", "3 749 (cumule)", "Prototype 3"],
    ], [4200, 2400, 2400]),

  h2("2.3", "Méthodologie commune aux trois prototypes"),
  h3("2.3.1", "Architecture générale"),
  body("Chaque prototype suit la même architecture en sept étapes, afin de garantir une comparabilité des résultats entre prototypes : chargement des données et détection automatique des colonnes, feature engineering, application de règles métier de référence, construction du jeu d'entraînement, entraînement et évaluation du modèle, analyse d'erreurs, et export pour restitution. Le détail technique de cette architecture est présente au Chapitre 3."),
  h3("2.3.2", "Validation par split temporel out-of-time"),
  body("Point méthodologique central de ce stage : la validation de chaque modèle repose sur un split temporel (out-of-time) plutôt que sur un split aléatoire. Un split aléatoire peut donner des résultats artificiellement optimistes si le modèle \"voit\" des motifs temporellement proches entre l'ensemble d'entraînement et l'ensemble de test. Le split temporel éliminé ce risque en entraînant le modèle exclusivement sur les transactions anterieures a une date de coupure, et en le testant uniquement sur des transactions posterieures, jamais vues a l'entraînement - une condition proche de ce que vivrait un modèle réellement deploye."),
  body("Pour le prototype 1 (structuring/smurfing), cette méthode a été comparee explicitement a un split aléatoire : l'écart de performance mesure (0,2 a 0,6 point de précision et de rappel) est du bruit statistique, ce qui constitue une preuve de robustesse plutôt qu'une simple hypothèse - le modèle a appris un motif réel, pas les particularites d'une période."),
  h3("2.3.3", "Tuning du seuil de décision"),
  body("Un modèle de classification comme XGBoost produit un score continu entre 0 et 1 par transaction. Le seuil par défaut de 0,5 n'est pas nécessairement le point de fonctionnement optimal : pour chaque prototype, ce seuil est optimise sur la courbe précision-rappel, en maximisant le F1-score sous une contrainte de rappel minimal adaptee a la difficulté du prototype (detaillee au Chapitre 4)."),
  h3("2.3.4", "Diagnostic de calibration"),
  body("Pour chaque prototype, un diagnostic de calibration vérifié si le modèle produit des scores extrêmes (proches de 0 ou de 1) ou des scores intermédiaires refletant une incertitude graduee. Un excès de scores extrêmes, mesure via la part de predictions hors de l'intervalle [0,01 ; 0,99] et via le score de Brier, peut signaler soit un motif réellement très séparable (plausible sur des données synthetiques générées par règles), soit un risque de sur-apprentissage qui ne generaliserait pas a des données réelles bruitees. Ce phénomène a été observe concrètement en fin de stage lors de tests manuels du scorer : les scores produits se regroupent presque tous près de 0 ou de 1, une conséquence attendue de la séparabilité quasi parfaite des typologies générées algorithmiquement dans SAML-D (aucun cas ambigu, contrairement a de vraies données bancaires bruitees) plutôt qu'un signe de défaillance du modèle."),

  h2("2.4", "Calibration réglementaire marocaine"),
  body("Pour le prototype cash-intensif, une recherche a été menée afin de calibrer les règles métier sur des références réglementaires marocaines réelles plutôt que sur des hypothèses. Cette recherche a d'abord écarté une piste non fondee : le Haut-Commissariat au Plan (HCP) publie des statistiques sur la contribution de chaque secteur a l'économie informelle (47% des unites de production informelles relevent du commerce, par exemple), mais ne publie aucune statistique de ratio de paiement en especes attendu par secteur - un ratio sectoriel invente aurait été méthodologiquement infondé."),
  body("La recherche a en revanche identifié des seuils réglementaires directement exploitables dans le Code Général des Impots (CGI) marocain : l'article 11-II limite la déductibilité des charges payees en especes a 5 000 DH par jour et 50 000 DH par mois et par fournisseur ; l'article 106 applique une logique similaire pour la TVA ; l'article 193 sanctionne d'une amende de 6% toute facture de 20 000 DH ou plus réglée en especes. Ces trois seuils, vérifiés auprès de sources fiscales marocaines citables, ont servi a calibrer les règles métier du prototype cash-intensif, comme detaille au Chapitre 4."),

  h2("2.5", "Definitions detaillees des typologies ciblees"),
  body("Les résultats présentés au Chapitre 4 supposent une compréhension précise de ce que chaque typologie recouvre concrètement ; cette section les definit une a une avant d'en présenter la détection."),
  h3("2.5.1", "Structuring"),
  body("Le structuring (parfois appelé smurfing lorsqu'il implique plusieurs comptes, cf. ci-dessous) consiste à fractionner un montant qu'un acteur souhaite déplacer en plusieurs transactions individuellement inférieures à un seuil de détection ou de déclaration réglementaire, afin d'éviter le signalement automatique qu'aurait declenche une transaction unique de montant équivalent. Exemple illustratif : un acteur souhaitant déplacer 28 000 unites monetaires, avec un seuil de déclaration a 10 000, effectuera typiquement trois a quatre virements de 7 000 a 9 500 unites plutôt qu'un virement unique - chacun individuellement licite, mais dont le cumul et la proximité temporelle trahissent l'intention de contournement."),
  h3("2.5.2", "Smurfing"),
  body("Le smurfing est une variante distribuee du structuring : plutôt qu'un compte unique fractionnant ses propres transactions, plusieurs comptes emetteurs distincts (les « smurfs », ou hommes de paille) envoient chacun un montant sous le seuil vers un même compte bénéficiaire, qui centralise ainsi un montant cumule important sans qu'aucune transaction individuelle ne dépasse le seuil de détection. C'est cette structure - multiplicité d'emetteurs converge vers un bénéficiaire unique - que ciblent spécifiquement la règle R4 et les quatre variables cote bénéficiaire ajoutees en section 4.1.6."),
  h3("2.5.3", "Typologies cash-intensif"),
  body("Les typologies Cash_Withdrawal et Deposit-Send partagent un même trait distinctif : l'usage intensif d'especes plutôt que de moyens de paiement tracables (virement, carte). Cash_Withdrawal désigne des retraits en especes frequents et rapproches depuis un compte, une signature fréquemment associee a une volonté de sortir des fonds du système bancaire traçable. Deposit-Send désigne un dépôt en especes suivi, généralement a court terme, d'un envoi (virement) du montant déposant - une structure qui permet d'injecter des fonds d'origine non traçable (le dépôt cash) dans le système bancaire formel avant de les faire circuler."),
  h3("2.5.4", "Motifs de graphe (prototype réseau)"),
  body("Les neuf typologies ciblees par le prototype 3 decrivent des structures relationnelles plutôt que des comportements individuels : un Cycle désigne un ensemble de comptes qui se renvoient des fonds en boucle fermee (A vers B vers C vers A), une signature frequente de blanchiment visant a brouiller l'origine des fonds par des allers-retours apparents. Un Fan_In désigne la convergence de nombreux flux entrants vers un compte unique (proche du smurfing structurel, mais détecte ici par la topologie du graphe plutôt que par un comptage de transactions sous seuil) ; un Fan_Out en est le symétrique, un compte redistribuant ses fonds vers de nombreux beneficiaires. Les typologies Bipartite, Stacked Bipartite, Gather-Scatter, Scatter-Gather et Layered_Fan_In/Out combinent ces motifs de base en structures plus complexes, généralement conçues pour multiplier les intermédiaires entre l'origine et la destination finale des fonds."),

  body("Conclusion", { children: [new TextRun({ text: "Conclusion", font: TNR, size: 26, bold: true })] }),
  body("Ce chapitre a présente le jeu de données et la méthodologie commune aux trois prototypes du stage. Le chapitre suivant detaille l'implémentation technique de cette méthodologie."),
];

module.exports = { chapitre1, chapitre2 };
