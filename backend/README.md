# Pooltime — backend

API REST, pilotage des meubles par MQTT et paiements Stripe Terminal. NestJS 10, TypeORM, MySQL.

La documentation du projet se trouve à la racine du dépôt : [`../README.md`](../README.md)
(installation, commandes, variables d'environnement, modèle de données).

Guides spécifiques à ce projet :

- [`MQTT_DIAGNOSTIC_GUIDE.md`](MQTT_DIAGNOSTIC_GUIDE.md) — diagnostic des topics et des dispositifs
- [`FONTCONFIG_README.md`](FONTCONFIG_README.md) — configuration Fontconfig requise par `canvas`

```bash
npm install
npm run dev      # http://localhost:4242, Swagger sur /api
```
