---
name: aml-pipeline
description: Contexte du projet de stage AML (Adria Business & Technology) - detection de blanchiment (structuring/smurfing) sur donnees SAML-D. Se declenche sur toute question liee a detect_structuring.py, generate_dashboard.py, benchmark_lazypredict.py, SAML-D, structuring, smurfing, ou au pipeline de detection AML de ce projet.
---

# Projet AML - Stage Adria Business & Technology

## Contexte metier (a ne jamais reperdre de vue)

* Stage de 2 mois, soutenance a la fin. Objectif : prouver que le ML detecte des typologies de blanchiment marocaines ET que le resultat est exploitable par une banque marocaine (pas juste un score academique).
* Adria n'a ni donnees, ni schema, ni connecteurs existants vers le core banking de ses clients (verifie explicitement - ne jamais supposer le contraire). L'avantage d'Adria est commercial/sectoriel (relation client existante, connaissance du contexte reglementaire marocain), pas technique.
* Approche du prototype : ML d'abord (valider que le motif est detectable), BI ensuite (dashboard), LLM en dernier (expliquer a l'analyste) - pas Data Engineering -> BI -> cas d'usage IA, car il n'y a pas de donnee existante a organiser au depart.
* Roadmap en 3 phases (scoring de faisabilite deja fait) : Phase 1 = structuring/smurfing
   * cash-intensif (en cours, ce prototype). Phase 2 = PEP/notaires. Phase 3 = societes ecrans/immobilier (necessitent des registres externes, OMPIC/ANCFCC).
* Donnees : SAML-D (synthetique, typologies labellisees) pour ce prototype ; PaySim (vraies donnees mobile money africain anonymisees) prevu ensuite pour se rapprocher du contexte marocain. Aucune vraie donnee bancaire marocaine n'est accessible publiquement (vrai pour tous les pays, pas une lacune specifique au Maroc).

## Fichiers du projet et ce qu'ils font

* `detect_structuring.py` : pipeline complet. Charge SAML-D -> detecte les colonnes automatiquement -> feature engineering -> regles R1-R4 -> entraine XGBoost (+ RF en reference optionnelle) -> analyse d'erreurs -> exporte metrics.json + alerts.json.
* `generate_dashboard.py` : lit metrics.json/alerts.json, appelle l'API Claude (ANTHROPIC_API_KEY) pour expliquer chaque alerte en francais, genere dashboard.html (autonome, KPIs + graphique + alertes expliquees).
* `benchmark_lazypredict.py` : reutilise le pipeline de detect_structuring.py, compare ~25 algorithmes via LazyPredict sur un echantillon (tous les positifs + 20k negatifs echantillonnes, sinon des heures sur 9,5M lignes). A confirme XGBoost > Random Forest (meilleur ROC AUC, ~20x plus rapide).

## Donnees SAML-D : mapping reel confirme

Colonnes reelles (9,5M lignes) : Time, Date, Sender_account, Receiver_account, Amount, Payment_currency, Received_currency, Sender_bank_location, Receiver_bank_location, Payment_type, Is_laundering, Laundering_type.

17 typologies suspectes presentes. Cible retenue : `TARGET_TYPOLOGIES = ["Structuring", "Smurfing"]` (1870 + 932 = 2802 cas). Detection auto des colonnes via `CANDIDATES` dict + `find_col()` dans detect_structuring.py - toujours verifier le mapping affiche au demarrage plutot que de supposer les noms de colonnes.

Piege deja rencontre et corrige : sur SAML-D, la typologie Structuring passe par Cross-border/Credit card/Cheque/ACH - jamais par du cash (verifie empiriquement). Une regle qui filtre sur `is_cash` ne se declenchera jamais sur ce dataset. R1/R2 utilisent donc `_near_threshold_any` (sans filtre cash), pas `_near_threshold_cash`.

## Features (10) et regles metier (R1-R4)

Features : nb_trans_sous_seuil_7j, montant_cumule_7j/30j, ratio_montant_vs_seuil, nb_contreparties_distinctes_7j, ecart_type_montants_7j, delai_moyen_entre_trans_7j, ratio_cash_vs_virement_30j, deviation_vs_historique, nb_emetteurs_distincts_vers_beneficiaire_7j (cote beneficiaire, specifique au smurfing - necessite un 2eme groupby par receiver, pas seulement par sender).

* R1 fractionnement : >=3 trans sous seuil (80-99%) en 7j
* R2 cumul 24h : montant cumule (tout type) > seuil sur 24h
* R3 hawala : depot cash suivi <=48h d'un virement SORTANT (non-cash) proche du montant
* R4 smurfing : >=3 emetteurs distincts, montants proches du seuil, vers 1 beneficiaire en 7j

## Pieges de performance deja rencontres

* Feature engineering sur 9,5M lignes : ~30-40 min en pratique (mesure le 2026-07-27 : 38 min), DEUX passes (par emetteur puis par beneficiaire) - l'estimation initiale de 10-20 min etait trop optimiste, a corriger si citee. Normal, pas un bug. Utilise tqdm pour la barre de progression.
* Random Forest est ~20x plus lent que XGBoost sur ce volume (confirme par LazyPredict). XGBoost s'entraine et exporte EN PREMIER ; RF est une reference optionnelle apres, dans un bloc try/except KeyboardInterrupt pour ne rien casser si interrompu.
* LazyPredict sur les donnees completes = des heures. Toujours echantillonner (tous les positifs + echantillon de negatifs, `N_NEGATIFS_ECHANTILLON`), jamais lancer sur 9,5M lignes brutes.
* Generer un mock de test : grouper les dates des cas positifs dans une fenetre courte (ex. 7 jours), sinon les regles a fenetre glissante ne se declenchent jamais (deja arrive avec des dates aleatoires trop dispersees).

## Etat d'avancement (a mettre a jour au fil du stage)

Fait : etat des lieux, benchmark qualitatif, scoring de faisabilite, cahier des charges, prototype structuring/smurfing (XGBoost), benchmark LazyPredict, dashboard + LLM. Reste : validation croisee PaySim, prototype cash-intensif, dashboard unifie, redaction du rapport de stage, soutenance.
