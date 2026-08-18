const { Paragraph, TextRun, AlignmentType } = require("docx");
const H = require("./build_rapport.js");
const { body, specialTitle, h2Bare, h3, bullets, pageBreak, figure, simpleTable, TNR,
        metricsCash, metricsReseau } = H;

const conclusionGenerale = [
  pageBreak(),
  specialTitle("Conclusion Generale et Perspectives"),

  h2Bare("Bilan du stage"),
  body("Ce stage de deux mois chez Adria Business & Technology avait pour objectif de demontrer la faisabilite d'une detection du blanchiment de capitaux par apprentissage automatique, dans un contexte ou l'entreprise ne dispose d'aucune donnee bancaire reelle. Trois prototypes independants ont ete construits et valides sur le jeu de donnees synthetique SAML-D : un premier cible sur le structuring et le smurfing, un second sur les typologies cash-intensif calibrees sur des seuils reglementaires marocains reels, et un troisieme fonde sur l'analyse du graphe des transactions."),
  body("La question de la faisabilite technique n'est plus ouverte pour ces trois typologies : chacune atteint, apres validation par split temporel hors echantillon, une precision superieure a 73% avec un rappel exploitable, pour un volume d'alertes ramene a un ordre de grandeur traitable par un analyste - une reduction d'environ 1 500 fois par rapport a un moteur de regles seul sur le prototype structuring/smurfing."),
  body("Un fil conducteur traverse l'ensemble de ce travail : deux erreurs methodologiques reelles ont ete detectees et corrigees en cours de stage (un plancher de rappel inadapte produisant un seuil de decision degrade sur le prototype cash-intensif, et une fuite de donnees temporelle sur le prototype reseau), plutot que masquees ou decouvertes tardivement. Cette rigueur, documentee explicitement dans ce rapport, constitue une preuve de methode au moins aussi importante que les scores de performance obtenus."),

  h2Bare("Limites assumees"),
  body("Plusieurs limites de ce travail sont assumees explicitement plutot que dissimulees :"),
  ...bullets([
    "Donnees exclusivement synthetiques : SAML-D demontre que les motifs cibles sont apprenables par un modele, mais ne prouve pas que les resultats tiendront sur des donnees reelles, plus bruitees et comportant des comportements atypiques legitimes.",
    "Absence de validation sur donnees reelles : deux jeux de donnees reels candidats ont ete evalues en cours de stage, tous deux ecartes pour des raisons structurelles precises plutot que par manque d'effort. PaySim (transactions de mobile money reelles anonymisees) : 99,7% des comptes frauduleux n'apparaissent qu'une seule fois dans le fichier, rendant inapplicable toute approche fondee sur l'historique comportemental d'un compte - incompatible avec les prototypes 1 et 2. Elliptic (transactions Bitcoin reelles, labellisees licite/illicite par des enquetes reelles) : son graphe modelise les transactions elles-memes comme noeuds (arcs = flux de fonds entre transactions), alors que le prototype 3 modelise les comptes comme noeuds (arcs = transactions entre comptes) - une divergence de modele de graphe qui aurait exige de reconstruire entierement la logique de construction du graphe plutot que d'appliquer le pipeline existant. Ces deux decouvertes, documentees plutot que contournees, constituent en elles-memes un resultat : la methode de detection - et jusqu'a la structure du graphe - doit s'adapter aux donnees reelles disponibles, pas l'inverse ; aucun jeu de donnees public generaliste n'est interchangeable avec la typologie ciblee.",
    "Hyperparametres du modele non optimises : seul le seuil de decision a ete optimise pour chaque prototype ; les hyperparametres intrinseques d'XGBoost (nombre d'arbres, profondeur) sont restes aux valeurs par defaut.",
    "Rappel heterogene selon la typologie : le smurfing (32,9% de rappel) est nettement moins bien detecte que le structuring (58,8%) au sein du meme prototype, une limite expliquee par le desequilibre des variables du modele plutot que masquee par un chiffre agrege.",
    "Perimetre du systeme AML : ce stage couvre le coeur analytique d'un systeme de detection (regles et modele de classification), mais ni l'analyse de reseau a l'echelle d'un veritable graphe relationnel client, ni l'integration KYC (profil de risque client), ni le criblage de listes de sanctions/PEP, ni la boucle de retroaction a partir des enquetes reelles, ni le monitoring continu en production - autant de briques necessaires a un systeme AML complet, hors perimetre technique et temporel d'un stage de deux mois.",
    "Comportement de compte, pas de client : les prototypes structuring/smurfing et cash-intensif modelisent un comportement reellement dynamique (deviation_vs_historique compare chaque transaction a la moyenne et l'ecart-type propres au compte, cf. Chapitre 3), mais SAML-D ne comporte aucune notion de client au sens KYC - seulement des numeros de compte. Un blanchisseur reel repartissant son activite entre plusieurs comptes lies a la meme personne ne serait rattrape que si le prototype reseau revele indirectement cette structure, pas parce que le systeme reconnaitrait qu'il s'agit du meme client. De la meme maniere, en l'absence de profil KYC declare (metier, revenu attendu), un compte ne peut etre compare qu'a sa propre histoire passee, jamais a ce qui serait attendu pour son profil ; un compte nouvellement ouvert n'a par construction aucun historique de reference (probleme classique de demarrage a froid).",
  ]),

  h2Bare("Chemin vers l'integration bancaire"),
  body("L'architecture retenue pour le dashboard et l'API de scoring - un service qui recoit des transactions et renvoie un score - prefigure la forme que prendrait une integration bancaire reelle, sans qu'aucune integration effective n'ait ete realisee durant ce stage. Le chemin identifie vers une telle integration suit le cycle habituel des editeurs de solutions AML : preuve de la methode sur donnees synthetiques ou benchmark (etape realisee durant ce stage), packaging de l'API en service conteneurise et documente, accord de \"Proof of Value\" avec une banque portant sur un echantillon reel limite et anonymise, recalibrage du modele sur cet echantillon, puis deploiement sur l'infrastructure de la banque elle-meme (pour des raisons de secret bancaire et de residence des donnees), integre a son workflow de conformite."),
  ...simpleTable("CG", "Etapes vers l'integration bancaire",
    ["Etape", "Description", "Statut"],
    [
      ["0", "Prouver la methode sur donnees synthetiques", "Realise"],
      ["1", "Packager l'API en service conteneurise et documente", "A faire"],
      ["2", "Proof of Value avec une banque (echantillon reel limite, sous accord de confidentialite)", "A faire"],
      ["3", "Recalibrer le modele sur les donnees reelles obtenues", "A faire"],
      ["4", "Deployer sur l'infrastructure de la banque, integre au workflow de conformite", "A faire"],
    ], [900, 5700, 2400]),

  h2Bare("Perspectives"),
  body("Plusieurs prolongements de ce travail sont identifies pour la suite du projet chez Adria :"),
  ...bullets([
    "Rechercher un jeu de donnees reel adapte a une validation comportementale (comptes avec historique multi-transactionnel) et/ou a une modelisation compte-a-compte du graphe, PaySim et Elliptic s'etant reveles inadaptes pour ces usages precis pour des raisons structurelles distinctes.",
    "Optimiser les hyperparametres d'XGBoost pour chacun des trois prototypes, une piste d'amelioration identifiee mais non exploree durant ce stage.",
    "Enrichir le feature engineering du prototype smurfing, dont le rappel reste le point faible de l'ensemble des travaux realises.",
    "Etendre la feuille de route aux Phases 2 (PEP/notaires) et 3 (societes ecrans/immobilier) - une verification menee en fin de stage confirme que les registres marocains pertinents existent reellement (Registre des Beneficiaires Effectifs de l'OMPIC pour l'actionnariat, ANCFCC pour le foncier), mais qu'aucun des deux n'expose d'API publique en masse : l'acces se fait au cas par cas via portail web, ou via l'espace notarial \"Tawtik\" pour l'ANCFCC. Ces phases exigeraient donc soit un partenariat institutionnel formel donnant acces a des extractions groupees, soit une refonte de l'approche vers un module de criblage au cas par cas plutot qu'un modele entraine sur un jeu de donnees labellise comme les trois prototypes actuels.",
    "Etudier un passage partiel au traitement en flux (streaming) pour le criblage de listes de sanctions/PEP en temps reel, complementaire - et non substituable - au traitement par lots des trois prototypes comportementaux actuels (cf. section 3.3.1), qui resteront batch de par la nature meme de leurs signaux.",
  ]),
  body("Ce stage a ainsi pose les fondations methodologiques et techniques d'une offre de detection du blanchiment de capitaux chez Adria Business & Technology, avec une exigence de rigueur et de transparence sur les limites qui, esperons-le, servira de standard pour la suite du projet."),
];

const references = [
  pageBreak(),
  specialTitle("References"),
  body("[1] Lopez-Rojas, E., Elmir, A., Axelsson, S., \"PaySim: A financial mobile money simulator for fraud detection\", 28th European Modeling and Simulation Symposium, 2016."),
  body("[1b] Weber, M. et al., \"Anti-Money Laundering in Bitcoin: Experimenting with Graph Convolutional Networks for Financial Forensics\", Elliptic Data Set, 2019 - jeu de donnees evalue et ecarte pour le prototype reseau (cf. Chapitre 4)."),
  body("[1c] Blanuša, J., Cravero Baraja, M., Anghel, A., von Niederhäusern, L., Altman, E., Pozidis, H., Atasu, K., \"Graph Feature Preprocessor: Real-time Subgraph-based Feature Extraction for Financial Crime Detection\", ACM International Conference on AI in Finance (ICAIF), 2024 - arXiv:2402.08593."),
  body("[2] Financial Action Task Force (FATF/GAFI), \"Report on Money Laundering Typologies 2000-2001\", disponible sur fincen.gov, consulte durant le stage."),
  body("[3] Haut-Commissariat au Plan (HCP), \"Enquete Nationale sur les Unites de Production operant dans l'Informel 2023/2024\", hcp.ma, consulte durant le stage."),
  body("[4] Code General des Impots du Royaume du Maroc, articles 11-II, 106 et 193 (paiements en especes), consulte via fiscamaroc.com durant le stage."),
  body("[5] Autorite Nationale du Renseignement Financier (ANRF), rapports annuels d'activite, finances.gov.ma, consultes durant le stage."),
  body("[6] Documentation officielle XGBoost, xgboost.readthedocs.io, consultee durant le stage."),
  body("[7] Documentation officielle NetworkX, networkx.org, consultee durant le stage."),
  body("[8] Documentation officielle scikit-learn, scikit-learn.org, consultee durant le stage."),
  body("[9] Kaggle, \"SAML-D: A synthetic dataset for anti-money laundering\", jeu de donnees utilise pour l'ensemble des prototypes de ce stage."),
];

const annexes = [
  pageBreak(),
  specialTitle("Annexes"),
  h3("A.1", "Liste des scripts developpes"),
  body("detect_structuring.py - Pipeline complet du prototype Structuring/Smurfing."),
  body("detect_cash_intensif.py - Pipeline complet du prototype Cash-intensif."),
  body("detect_reseau.py - Pipeline complet du prototype Analyse de reseau."),
  body("business_value.py - Traduction des metriques en charge operationnelle estimee."),
  body("score_transaction.py - Scoring a la demande d'un compte specifique sans reentrainement."),
  body("generate_dashboard.py - Generation du dashboard HTML unifie."),
  body("app.py - Serveur Flask exposant l'API de scoring et le dashboard."),
  h3("A.2", "Detail des variables (features) par prototype"),
  body("Prototype Structuring/Smurfing (14 variables) : nombre de transactions sous le seuil (7 jours), montant cumule (7 et 30 jours), ratio montant/seuil, contreparties distinctes (7 jours), ecart-type des montants (7 jours), delai moyen entre transactions, ratio cash/virement (30 jours), deviation vs historique du compte, nombre d'emetteurs distincts vers un meme beneficiaire (7 jours) ; cote beneficiaire (ajoutees pour renforcer le rappel Smurfing, cf. section 4.1.6) : montant cumule recu (7 jours), nombre de transactions recues (7 jours), ecart-type des montants recus (7 jours), delai moyen entre receptions (7 jours)."),
  body("Prototype Cash-intensif (10 variables) : nombre de retraits en especes (7 jours), montant cash cumule (24h et 30 jours), ratio cash/total (30 jours), nombre d'operations cash (30 jours), montant cash moyen (30 jours), ecart-type des montants cash (7 jours), nombre de depassements du seuil de facture (30 jours), contreparties cash distinctes (30 jours), deviation vs historique du compte."),
  body("Prototype Analyse de reseau (10 variables) : degre entrant et sortant, ratio entrant/(entrant+sortant), PageRank, taille de la composante fortement connexe, appartenance a un cycle, reciprocite locale, nombre de transactions recues et envoyees (total), degre entrant du beneficiaire."),
];

module.exports = { conclusionGenerale, references, annexes };
