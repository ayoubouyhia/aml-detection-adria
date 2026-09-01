const { Paragraph, TextRun, AlignmentType } = require("docx");
const H = require("./build_rapport.js");
const { body, specialTitle, h2Bare, h3, bullets, pageBreak, figure, simpleTable, TNR,
        metricsCash, metricsReseau } = H;

const conclusionGenerale = [
  pageBreak(),
  specialTitle("Conclusion Générale et Perspectives"),

  h2Bare("Bilan du stage"),
  body("Ce stage de deux mois chez Adria Business & Technology avait pour objectif de démontrer la faisabilité d'une détection du blanchiment de capitaux par apprentissage automatique, dans un contexte où l'entreprise ne dispose d'aucune donnée bancaire réelle. Trois prototypes independants ont été construits et valides sur le jeu de données synthétique SAML-D : un premier cible sur le structuring et le smurfing, un second sur les typologies cash-intensif calibrees sur des seuils réglementaires marocains réels, et un troisième fondé sur l'analyse du graphe des transactions."),
  body("La question de la faisabilité technique n'est plus ouverte pour ces trois typologies : chacune atteint, après validation par split temporel hors échantillon, une précision supérieure a 73% avec un rappel exploitable, pour un volume d'alertes ramene a un ordre de grandeur traitable par un analyste - une réduction d'environ 1 500 fois par rapport à un moteur de règles seul sur le prototype structuring/smurfing."),
  body("Un fil conducteur traverse l'ensemble de ce travail : deux erreurs méthodologiques réelles ont été détectées et corrigees en cours de stage (un plancher de rappel inadapté produisant un seuil de décision dégradé sur le prototype cash-intensif, et une fuite de données temporelle sur le prototype réseau), plutôt que masquees ou decouvertes tardivement. Cette rigueur, documentee explicitement dans ce rapport, constitue une preuve de méthode au moins aussi importante que les scores de performance obtenus."),

  h2Bare("Limites assumees"),
  body("Plusieurs limites de ce travail sont assumees explicitement plutôt que dissimulees :"),
  ...bullets([
    "Données exclusivement synthetiques : SAML-D demontre que les motifs cibles sont apprenables par un modèle, mais ne prouve pas que les résultats tiendront sur des données réelles, plus bruitees et comportant des comportements atypiques legitimes.",
    "Absence de validation sur données réelles : deux jeux de données réels candidats ont été evalues en cours de stage, tous deux écartés pour des raisons structurelles précises plutôt que par manque d'effort. PaySim (transactions de mobile money réelles anonymisees) : 99,7% des comptes frauduleux n'apparaissent qu'une seule fois dans le fichier, rendant inapplicable toute approche fondee sur l'historique comportemental d'un compte - incompatible avec les prototypes 1 et 2. Elliptic (transactions Bitcoin réelles, labellisées licite/illicite par des enquetes réelles) : son graphe modélise les transactions elles-mêmes comme noeuds (arcs = flux de fonds entre transactions), alors que le prototype 3 modélise les comptes comme noeuds (arcs = transactions entre comptes) - une divergence de modèle de graphe qui aurait exige de reconstruire entièrement la logique de construction du graphe plutôt que d'appliquer le pipeline existant. Ces deux decouvertes, documentees plutôt que contournees, constituent en elles-mêmes un résultat : la méthode de détection - et jusqu'à la structure du graphe - doit s'adapter aux données réelles disponibles, pas l'inverse ; aucun jeu de données public généraliste n'est interchangeable avec la typologie ciblee.",
    "Recherche d'hyperparametres non concluante sur deux prototypes sur trois : une recherche automatisée (RandomizedSearchCV, cf. section 3.1.5) a bien été exécutée pour les prototypes structuring/smurfing et réseau, mais dans les deux cas le modèle aux hyperparametres par défaut a égale ou dépasse le modèle optimise sur le test hors échantillon - un filet de sécurité retient alors automatiquement le défaut plutôt que de dégrader silencieusement la performance. Le prototype cash-intensif n'a pas été rejoue avec cette recherche depuis le dernier entraînement retenu.",
    "Rappel hétérogène selon la typologie : malgré l'enrichissement du feature engineering cote bénéficiaire (section 4.1.6), le smurfing (60,4% de rappel) reste moins bien détecte que le structuring (79,0%) au sein du même prototype - un écart resserre (25,9 points au départ, contre 18,6 points aujourd'hui) mais pas éliminé, documenté plutôt que masqué par le chiffre de rappel agrégé.",
    "Périmètre du système AML : ce stage couvre le coeur analytique d'un système de détection (règles et modèle de classification), mais ni l'analyse de réseau à l'échelle d'un véritable graphe relationnel client, ni l'intégration KYC (profil de risque client), ni le criblage de listes de sanctions/PEP, ni la boucle de rétroaction à partir des enquetes réelles, ni le monitoring continu en production - autant de briques nécessaires a un système AML complet, hors périmètre technique et temporel d'un stage de deux mois.",
    "Comportement de compte, pas de client : les prototypes structuring/smurfing et cash-intensif modélisent un comportement réellement dynamique (deviation_vs_historique compare chaque transaction a la moyenne et l'écart-type propres au compte, cf. Chapitre 3), mais SAML-D ne comporte aucune notion de client au sens KYC - seulement des numeros de compte. Un blanchisseur réel repartissant son activité entre plusieurs comptes liés a la même personne ne serait rattrape que si le prototype réseau révèle indirectement cette structure, pas parce que le système reconnaitrait qu'il s'agit du même client. De la même manière, en l'absence de profil KYC declare (métier, revenu attendu), un compte ne peut être compare qu'a sa propre histoire passee, jamais a ce qui serait attendu pour son profil ; un compte nouvellement ouvert n'a par construction aucun historique de référence (problème classique de démarrage a froid).",
  ]),

  h2Bare("Competences developpees durant le stage"),
  body("Au-delà des résultats techniques présentés au Chapitre 4, ce stage a été l'occasion de développer des competences précises, qu'il convient de nommer explicitement plutôt que de les laisser implicites dans les seuls livrables."),
  ...bullets([
    "Rigueur méthodologique en apprentissage automatique : mise en pratique du split temporel hors échantillon plutôt qu'aléatoire, du tuning de seuil de décision sur courbe précision-rappel, et du diagnostic de calibration - des reflexes qui depassent ce projet et s'appliquent a tout problème de classification sur données sequentielles.",
    "Détection et correction d'erreurs méthodologiques réelles : la fuite de données temporelle du prototype réseau (section 4.3.2) et le plancher de rappel inadapté du prototype cash-intensif (section 4.2.2) n'ont pas été détectées par hasard, mais par un réflexe systématique de mise en doute d'un résultat trop bon pour être vrai avant de le présenter comme un succès - une compétence de rigueur scientifique directement transférable a tout projet de data science.",
    "Recherche et vérification de sources réglementaires primaires : plutôt que d'inventer ou d'approximer des seuils, ce stage a exige de rechercher, lire et citer correctement des sources réglementaires marocaines réelles (Code Général des Impots, publications Bank Al-Maghrib, rapport MENAFATF) - une compétence de documentation rigoureuse peu pratiquee dans un cursus purement technique.",
    "Conception d'une architecture logicielle partagee : la factorisation des fonctions communes aux trois prototypes (section 3.2.1) plutôt que leur duplication, et la conception d'une API de scoring réutilisable sans reentrainement, relevent d'une démarche de génie logiciel au-delà du seul script de machine learning.",
    "Communication technique vers un public non expert : la traduction de metriques de performance en charge opérationnelle exploitable par un analyste de conformité (section 4.4), et la restitution d'alertes en langage naturel plutôt qu'en score brut, ont exige de constamment se mettre à la place d'un lecteur métier, pas seulement d'un pair technique.",
    "Autonomie sur un projet sans encadrement technique quotidien : Adria n'ayant pas d'équipe data science en interne, une part significative des choix méthodologiques (choix du jeu de données, calibration des règles, architecture du dashboard) a du être assumee de manière autonome, avec le souci de documenter chaque décision pour la rendre auditable a posteriori plutôt que de la laisser reposer sur un jugement non explicite.",
  ]),

  h2Bare("Chemin vers l'intégration bancaire"),
  body("L'architecture retenue pour le dashboard et l'API de scoring - un service qui recoit des transactions et renvoie un score - prefigure la forme que prendrait une intégration bancaire réelle, sans qu'aucune intégration effective n'ait été realisee durant ce stage. Le chemin identifié vers une telle intégration suit le cycle habituel des éditeurs de solutions AML : preuve de la méthode sur données synthetiques ou benchmark (étape realisee durant ce stage), packaging de l'API en service conteneurisé et documenté, accord de \"Proof of Value\" avec une banque portant sur un échantillon réel limite et anonymise, recalibrage du modèle sur cet échantillon, puis déploiement sur l'infrastructure de la banque elle-même (pour des raisons de secret bancaire et de résidence des données), intégré a son workflow de conformité."),
  ...simpleTable("CG", "Étapes vers l'intégration bancaire",
    ["Étape", "Description", "Statut"],
    [
      ["0", "Prouver la méthode sur données synthetiques", "Realise"],
      ["1", "Packager l'API en service conteneurisé et documenté", "A faire"],
      ["2", "Proof of Value avec une banque (échantillon réel limite, sous accord de confidentialité)", "A faire"],
      ["3", "Recalibrer le modèle sur les données réelles obtenues", "A faire"],
      ["4", "Déployer sur l'infrastructure de la banque, intégré au workflow de conformité", "A faire"],
    ], [900, 5700, 2400]),

  h2Bare("Perspectives"),
  body("Plusieurs prolongements de ce travail sont identifies pour la suite du projet chez Adria :"),
  ...bullets([
    "Rechercher un jeu de données réel adapté à une validation comportementale (comptes avec historique multi-transactionnel) et/ou a une modélisation compte-a-compte du graphe, PaySim et Elliptic s'étant reveles inadaptes pour ces usages précis pour des raisons structurelles distinctes.",
    "Rejouer la recherche d'hyperparametres XGBoost (section 3.1.5) sur le prototype cash-intensif, seul des trois a ne pas encore avoir été confronte a cette comparaison tuning contre défaut.",
    "Poursuivre l'enrichissement du feature engineering du prototype smurfing : l'ajout de variables cote bénéficiaire (section 4.1.6) a resserre l'écart avec le structuring sans l'éliminer (60,4% de rappel contre 79,0%), ce qui reste le point faible relatif de l'ensemble des travaux realises.",
    "Étendre la feuille de route aux Phases 2 (PEP/notaires) et 3 (sociétés ecrans/immobilier) - une vérification menée en fin de stage confirme que les registres marocains pertinents existent réellement (Registre des Beneficiaires Effectifs de l'OMPIC pour l'actionnariat, ANCFCC pour le foncier), mais qu'aucun des deux n'expose d'API publique en masse : l'accès se fait au cas par cas via portail web, ou via l'espace notarial \"Tawtik\" pour l'ANCFCC. Ces phases exigeraient donc soit un partenariat institutionnel formel donnant accès à des extractions groupees, soit une refonte de l'approche vers un module de criblage au cas par cas plutôt qu'un modèle entraîne sur un jeu de données labellise comme les trois prototypes actuels.",
    "Étudier un passage partiel au traitement en flux (streaming) pour le criblage de listes de sanctions/PEP en temps réel, complémentaire - et non substituable - au traitement par lots des trois prototypes comportementaux actuels (cf. section 3.3.1), qui resteront batch de par la nature même de leurs signaux.",
  ]),
  body("Ce stage a ainsi pose les fondations méthodologiques et techniques d'une offre de détection du blanchiment de capitaux chez Adria Business & Technology, avec une exigence de rigueur et de transparence sur les limites qui, esperons-le, servira de standard pour la suite du projet."),
];

const references = [
  pageBreak(),
  specialTitle("Références"),
  body("[1] Lopez-Rojas, E., Elmir, A., Axelsson, S., \"PaySim: A financial mobile money simulator for fraud détection\", 28th European Modeling and Simulation Symposium, 2016."),
  body("[1b] Weber, M. et al., \"Anti-Money Laundering in Bitcoin: Experimenting with Graph Convolutional Networks for Financial Forensics\", Elliptic Data Set, 2019 - jeu de données evalue et écarté pour le prototype réseau (cf. Chapitre 4)."),
  body("[1c] Blanuša, J., Cravero Baraja, M., Anghel, A., von Niederhäusern, L., Altman, E., Pozidis, H., Atasu, K., \"Graph Feature Preprocessor: Réal-time Subgraph-based Feature Extraction for Financial Crime Détection\", ACM International Conférence on AI in Finance (ICAIF), 2024 - arXiv:2402.08593."),
  body("[2] Financial Action Task Force (FATF/GAFI), \"Report on Money Laundering Typologies 2000-2001\", disponible sur fincen.gov, consulte durant le stage."),
  body("[3] Haut-Commissariat au Plan (HCP), \"Enquete Nationale sur les Unites de Production opérant dans l'Informel 2023/2024\", hcp.ma, consulte durant le stage."),
  body("[4] Code Général des Impots du Royaume du Maroc, articles 11-II, 106 et 193 (paiements en especes), consulte via fiscamaroc.com durant le stage."),
  body("[5] Autorité Nationale du Renseignement Financier (ANRF), rapports annuels d'activité, finances.gov.ma, consultes durant le stage."),
  body("[6] Documentation officielle XGBoost, xgboost.readthedocs.io, consultee durant le stage."),
  body("[7] Documentation officielle NetworkX, networkx.org, consultee durant le stage."),
  body("[8] Documentation officielle scikit-learn, scikit-learn.org, consultee durant le stage."),
  body("[9] Kaggle, \"SAML-D: A synthetic dataset for anti-money laundering\", jeu de données utilisé pour l'ensemble des prototypes de ce stage."),
];

const annexes = [
  pageBreak(),
  specialTitle("Annexes"),
  h3("A.1", "Liste des scripts developpes"),
  body("detect_structuring.py - Pipeline complet du prototype Structuring/Smurfing."),
  body("detect_cash_intensif.py - Pipeline complet du prototype Cash-intensif."),
  body("detect_reseau.py - Pipeline complet du prototype Analyse de réseau."),
  body("business_value.py - Traduction des metriques en charge opérationnelle estimee."),
  body("score_transaction.py - Scoring à la demande d'un compte spécifique sans reentrainement."),
  body("generate_dashboard.py - Génération du dashboard HTML unifie."),
  body("app.py - Serveur Flask exposant l'API de scoring et le dashboard."),
  h3("A.2", "Détail des variables (features) par prototype"),
  body("Prototype Structuring/Smurfing (14 variables) : nombre de transactions sous le seuil (7 jours), montant cumule (7 et 30 jours), ratio montant/seuil, contreparties distinctes (7 jours), écart-type des montants (7 jours), délai moyen entre transactions, ratio cash/virement (30 jours), déviation vs historique du compte, nombre d'emetteurs distincts vers un même bénéficiaire (7 jours) ; cote bénéficiaire (ajoutees pour renforcer le rappel Smurfing, cf. section 4.1.6) : montant cumule reçu (7 jours), nombre de transactions recues (7 jours), écart-type des montants recus (7 jours), délai moyen entre receptions (7 jours)."),
  body("Prototype Cash-intensif (10 variables) : nombre de retraits en especes (7 jours), montant cash cumule (24h et 30 jours), ratio cash/total (30 jours), nombre d'opérations cash (30 jours), montant cash moyen (30 jours), écart-type des montants cash (7 jours), nombre de dépassements du seuil de facture (30 jours), contreparties cash distinctes (30 jours), déviation vs historique du compte."),
  body("Prototype Analyse de réseau (10 variables) : degré entrant et sortant, ratio entrant/(entrant+sortant), PageRank, taille de la composante fortement connexe, appartenance à un cycle, réciprocité locale, nombre de transactions recues et envoyees (total), degré entrant du bénéficiaire."),

  h3("A.3", "Catalogue complet des règles métier"),
  ...simpleTable("CG", "Règles métier de référence par prototype (R1-R12, RM1-RM2)",
    ["Règle", "Prototype", "Déclenchement", "Base"],
    [
      ["R1", "Structuring/Smurfing", "Au moins 3 transactions sous le seuil en 7 jours", "Générique"],
      ["R2", "Structuring/Smurfing", "Montant cumule dépassant le seuil sur 24h", "Générique"],
      ["R3", "Structuring/Smurfing", "Signature hawala : dépôt cash puis virement sortant proche sous 48h", "Générique"],
      ["R4", "Structuring/Smurfing", "Au moins 3 emetteurs distincts vers 1 bénéficiaire en 7 jours", "Générique"],
      ["RM1", "Structuring/Smurfing", "R3 restreinte aux transactions liées au Maroc (localisation/devise)", "BAM mars 2024"],
      ["R5", "Cash-intensif", "Cumul cash > 5 000 DH sur 24h", "CGI Art. 11-II/106"],
      ["R6", "Cash-intensif", "Cumul cash > 50 000 DH sur 30 jours", "CGI Art. 11-II/106"],
      ["R7", "Cash-intensif", "Facture réglée en cash >= 20 000 DH", "CGI Art. 193"],
      ["R8", "Cash-intensif", "Au moins 3 retraits cash en 7 jours", "Calibre empiriquement"],
      ["R9", "Réseau/Graphe", "Compte appartenant a un cycle de transactions", "MENAFATF Cas n22"],
      ["R10", "Réseau/Graphe", "Degré entrant du bénéficiaire >= 10", "MENAFATF Cas n22"],
      ["R11", "Réseau/Graphe", "Réciprocité locale non nulle", "Générique"],
      ["R12", "Réseau/Graphe", "Ratio entrant/sortant extrême (<=0,15 ou >=0,85)", "Générique"],
      ["RM2", "Réseau/Graphe", "R9/R10/R12 restreintes aux comptes liés au Maroc", "BAM mars 2024"],
    ], [900, 2400, 4200, 1800]),
  body("Ce catalogue consolide, déjà detaille prototype par prototype au Chapitre 4, offre une vue d'ensemble unique destinée a un lecteur souhaitant vérifier rapidement l'ancrage réglementaire ou empirique de chaque règle sans parcourir l'intégralité du chapitre."),

  h3("A.4", "Definitions des indicateurs de performance"),
  body("Les indicateurs suivants, utilisés tout au long de ce rapport, sont definis ici une seule fois plutôt que repetes a chaque occurrence :"),
  ...bullets([
    "Précision : parmi les comptes que le modèle signale comme suspects, la proportion qui le sont réellement. Une précision faible signifie un volume élevé de faux positifs, directement lié a la charge de travail imposee a l'analyste (cf. section 4.4).",
    "Rappel (recall) : parmi les comptes réellement suspects, la proportion effectivement signalée par le modèle. Un rappel faible signifie que des cas réels de blanchiment passent inapercus.",
    "F1-score : moyenne harmonique de la précision et du rappel, utilisée comme critère unique pour choisir le seuil de décision optimal (section 2.3.3), car elle penalise un score dégradé sur l'un des deux au profit de l'autre.",
    "Taux de faux positifs (FPR) : parmi les comptes réellement normaux, la proportion signalée a tort comme suspecte - complémentaire de la précision, plus parlant pour mesurer le coût d'un moteur de règles peu sélectif (section 4.4).",
    "Score de Brier : mesure de calibration entre 0 (parfaitement calibre) et 0,25 (équivalent a une pièce de monnaie) - un score bas signifie que les probabilites predites refletent une fréquence réelle, pas seulement un bon classement (cf. diagnostic de calibration, section 2.3.4).",
    "ROC AUC : aire sous la courbe caractéristique de fonctionnement du récepteur, mesure la capacité du modèle a distinguer les deux classes indépendamment d'un seuil de décision particulier - le critère retenu pour le benchmark LazyPredict (section 3.1.2).",
  ]),
];

module.exports = { conclusionGenerale, references, annexes };
