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

## v2 — données réelles

- **Espace équipe** : application web servie sur `/equipe` (sources dans `web/`, version construite dans `public/equipe`, `cd web && npm i && npm run build`).
- **Recherche vocale** : `POST /api/voice/parse` transforme une phrase en français en filtres.
- **Alertes WhatsApp** : `POST /api/alerts` ; les biens correspondants sont préparés toutes les heures dans la file WhatsApp de l'équipe.
- **Disponibilité** : rappel au propriétaire après 14 jours, annonce masquée après 21 jours sans confirmation.
- **Visites terrain** : planification, photos géolocalisées, badge « Visité ».
- **Paiements FedaPay** (Mixx by Yas, Moov) : variable `FEDAPAY_SECRET_KEY` (sk_sandbox_… ou sk_live_…), webhook `https://afe.eledji.com/api/payments/webhook`.
- **Fiche partageable** : `/b/:id`.
