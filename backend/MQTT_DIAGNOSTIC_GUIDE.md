# Guide de Diagnostic MQTT

## Message d'avertissement reçu

Si vous voyez ce message dans vos logs :
```
MQTT: Système non trouvé pour le topic controller: topic_PT-AUXERRE-LOISIWALLET15
```

Cela signifie qu'un dispositif MQTT envoie des messages, mais qu'il n'est pas configuré dans votre base de données.

## Diagnostic automatique

Au démarrage de l'application, vous verrez maintenant un résumé complet de tous les systèmes configurés :

```
========================================
MQTT Topics Configuration Summary
========================================

[Système 1/2] PT-SYSTEM-001 (ID: 1)
  Device Topic: topic_PT-SYSTEM-001-DEVICE
  Terminal ID: tmr_abc123
  Controllers: 2
    [Controller 1] ID: 1
      Topic: topic_PT-SYSTEM-001-CTRL1
      Lockers: 6
    [Controller 2] ID: 2
      Topic: topic_PT-SYSTEM-001-CTRL2
      Lockers: 6

========================================
All configured controller topics:
topic_PT-SYSTEM-001-CTRL1, topic_PT-SYSTEM-001-CTRL2
All configured device topics:
topic_PT-SYSTEM-001-DEVICE
========================================
```

## Comment résoudre le problème

### Option 1 : Le système existe mais n'est pas chargé

**Vérification** :
1. Redémarrez l'application
2. Vérifiez les logs au démarrage
3. Cherchez le message : `SystemService: Loaded X systems from database`

**Si le nombre de systèmes chargés est 0 ou inférieur à ce qui est attendu** :
- Vérifiez la connexion à la base de données
- Vérifiez que les données existent dans la table `system`

### Option 2 : Le topic est mal configuré dans la base de données

**Vérification** :
1. Connectez-vous à votre base de données MySQL
2. Exécutez cette requête :

```sql
-- Trouver tous les systèmes et leurs topics
SELECT
    s.id AS system_id,
    s.code AS system_code,
    s.deviceTopic,
    c.id AS controller_id,
    c.controllerTopic
FROM system s
LEFT JOIN controller c ON c.systemId = s.id
ORDER BY s.id, c.id;
```

3. Cherchez le topic problématique : `topic_PT-AUXERRE-LOISIWALLET15`

**Si le topic n'existe pas** :
- Il faut l'ajouter dans la base de données
- OU configurer le dispositif pour utiliser un topic existant

**Si le topic existe avec une faute de frappe** :
```sql
-- Corriger le topic d'un contrôleur
UPDATE controller
SET controllerTopic = 'topic_PT-AUXERRE-LOISIWALLET15'
WHERE id = <controller_id>;
```

### Option 3 : Le dispositif envoie sur le mauvais topic

**Vérification** :
1. Comparez le topic reçu avec les topics configurés (voir le résumé au démarrage)
2. Si le topic du dispositif ne correspond pas, vous devez :
   - Soit reconfigurer le dispositif pour utiliser le bon topic
   - Soit mettre à jour la base de données avec le nouveau topic

### Option 4 : Le système a été supprimé mais le dispositif est toujours actif

**Symptôme** : Le topic existait avant mais n'est plus dans la configuration

**Solution** :
- Soit réactiver le système dans la base de données
- Soit désactiver/déconnecter le dispositif MQTT

## Commandes utiles pour le diagnostic

### 1. Surveiller les messages MQTT en temps réel

Utilisez un client MQTT comme `mosquitto_sub` :

```bash
# Écouter tous les topics
mosquitto_sub -h 34.155.2.61 -p 1883 -t '#' -v

# Écouter uniquement les topics topic_*
mosquitto_sub -h 34.155.2.61 -p 1883 -t 'topic_#' -v
```

### 2. Vérifier les systèmes dans la base de données

```sql
-- Compter les systèmes
SELECT COUNT(*) as total_systems FROM system;

-- Compter les contrôleurs
SELECT COUNT(*) as total_controllers FROM controller;

-- Voir tous les topics configurés
SELECT
    s.code,
    s.deviceTopic,
    c.controllerTopic
FROM system s
LEFT JOIN controller c ON c.systemId = s.id;
```

### 3. Trouver les topics orphelins

```sql
-- Topics de contrôleurs sans système parent
SELECT *
FROM controller c
LEFT JOIN system s ON c.systemId = s.id
WHERE s.id IS NULL;
```

## Prévention

Pour éviter ces avertissements à l'avenir :

1. **Toujours vérifier la configuration après ajout/modification** :
   - Redémarrez l'application
   - Vérifiez le résumé MQTT au démarrage
   - Testez le dispositif

2. **Synchroniser les topics** :
   - Documentez les topics utilisés par chaque dispositif
   - Utilisez une convention de nommage cohérente
   - Exemple : `topic_<SITE>-<LOCATION>-<DEVICE_ID>`

3. **Avant de supprimer un système** :
   - Vérifiez qu'aucun dispositif n'envoie encore sur ce topic
   - Déconnectez physiquement le dispositif
   - Ou reconfigurez-le pour un autre topic

## Logs à surveiller

Au démarrage :
- ✅ `SystemService: Loaded X systems from database`
- ✅ `Initializing MQTT connection for X systems...`
- ✅ `MQTT Topics Configuration Summary`
- ✅ `Mqtt client Connected`
- ✅ `Subscribing to topics of X systems...`

Pendant le fonctionnement :
- ⚠️ `MQTT: Système non trouvé pour le topic controller: <topic>` → Problème de configuration
- ⚠️ `MQTT: Contrôleur non trouvé dans le système <code>` → Problème de configuration
- ❌ `Message handling error` → Bug dans le code (devrait être rare maintenant)

## Besoin d'aide ?

Si le problème persiste :

1. Collectez ces informations :
   - Les logs complets au démarrage
   - Le résumé MQTT Topics Configuration
   - Le topic problématique
   - Le résultat de la requête SQL ci-dessus

2. Vérifiez :
   - La connexion au broker MQTT (34.155.2.61:1883)
   - Les données dans la base de données
   - La configuration du dispositif physique
