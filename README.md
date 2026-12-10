# Training Tracker

Application web simple pour suivre ses entrainements de musculation.

## Fonctionnalités

- **Programmes**: créer des programmes multi-jours (exercices, groupe musculaire, séries, plage de répétitions, RIR optionnel), avec calcul du volume hebdomadaire par groupe musculaire.
- **Séances**: enregistrer des séances (nom optionnel, exercices, séries, répétitions, poids), avec édition ciblée par exercice et référence à la dernière performance.
- **Progression**: courbes configurables (poids, reps, poids×reps, volume) par séance ou par semaine, plusieurs exercices sur un même graphique, filtres par groupe musculaire et par plage de dates.
- **Records personnels**: poids maximal soulevé par couple répétitions/poids, avec indicateur de progression, filtrables par exercice et groupe musculaire.

Toutes les données sont stockées localement dans le navigateur (`localStorage`) — aucun backend n'est nécessaire.

## Développement

```bash
npm install
npm run dev
```

## Tests

```bash
npm test
```

Tests unitaires (Vitest) de la logique métier dans `src/lib` : records, progression, 1RM estimé,
volume, groupes musculaires, programmes, stockage. Ils s'exécutent dans le fuseau horaire de Paris
pour détecter les décalages de dates. `npm run test:watch` les relance à chaque modification.

## Build

```bash
npm run build
```
