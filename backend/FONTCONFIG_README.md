# Fontconfig Configuration pour Canvas

## Pourquoi ce fichier existe

Depuis `canvas` version 2.10+, la bibliothèque nécessite une configuration explicite de Fontconfig dans certains environnements. Sans cette configuration, vous obtiendrez l'erreur :

```
Fontconfig error: Cannot load default config file
```

## Que fait cette configuration

Le fichier `fonts.conf` fournit une configuration minimale qui :

1. **Localise les polices système** sur Windows et Linux
2. **Configure le rendu** (anti-aliasing, hinting, etc.)
3. **Définit des alias** pour les polices courantes (Arial → DejaVu Sans, etc.)
4. **Spécifie des répertoires de cache** pour les métadonnées de polices

## Comment ça marche

1. Au démarrage de l'application (`main.ts`), les variables d'environnement suivantes sont configurées :
   - `FONTCONFIG_PATH` : chemin vers le répertoire contenant fonts.conf
   - `FONTCONFIG_FILE` : chemin complet vers fonts.conf

2. La bibliothèque `canvas` lit automatiquement ces variables et utilise notre configuration

3. Fonctionne en développement ET en production grâce à la détection automatique du chemin

## Plateformes supportées

- ✅ **Windows** : utilise `C:\Windows\Fonts`
- ✅ **Linux** : utilise `/usr/share/fonts`, `/usr/local/share/fonts`, etc.

## Désactiver cette configuration

Si vous préférez utiliser la configuration Fontconfig système par défaut, commentez les lignes dans `main.ts` :

```typescript
// process.env.FONTCONFIG_PATH = ...
// process.env.FONTCONFIG_FILE = ...
```

## Problèmes connus

### L'erreur apparaît toujours sur Linux

Si l'erreur persiste sur Linux, assurez-vous que les polices sont installées :

```bash
# Debian/Ubuntu
sudo apt-get install fontconfig fonts-liberation fonts-dejavu

# Red Hat/CentOS
sudo yum install fontconfig dejavu-sans-fonts liberation-fonts
```

### L'erreur apparaît toujours sur Windows

Vérifiez que :
1. Le répertoire `C:\Windows\Fonts` existe
2. Votre utilisateur a les permissions de lecture sur ce répertoire

### Le texte ne s'affiche pas correctement

Modifiez les alias de polices dans `fonts.conf` selon vos besoins. Par exemple, pour utiliser une police spécifique :

```xml
<alias>
  <family>Arial</family>
  <prefer>
    <family>Ma Police Préférée</family>
  </prefer>
</alias>
```

## Historique

- **Janvier 2026** : Configuration ajoutée pour résoudre l'erreur Fontconfig sur Windows et Linux
- **Raison** : Changement de comportement dans les versions récentes de `canvas` (2.10+)
