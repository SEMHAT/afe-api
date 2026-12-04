# Afé API

API Node.js (Express + PostgreSQL) de l'app **Afé** : annonces immobilières vérifiées au Togo.

- Chercheurs : recherche (WhatsApp obligatoire), fiches, réservations
- Propriétaires : compte avec ID `AF-000123`, publication avec photos, vidéos et preuves privées, messagerie
- Administrateurs : validation, réservations, tableau de bord, analyse des recherches

## Lancer en local

```bash
npm install
cp .env.example .env      # puis renseigner DATABASE_URL
npm run migrate
npm run seed               # annonces d'exemple (supprimables : DELETE /api/admin/demo)
npm run create-admin -- admin@afe.tg motdepasse "Équipe Afé"
npm start
npm test                   # tests de bout en bout (base afe_test)
```

## Déploiement

`render.yaml` décrit le service web et la base PostgreSQL pour Render.
