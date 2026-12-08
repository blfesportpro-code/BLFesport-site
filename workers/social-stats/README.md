# BLFesport — Worker statistiques sociales

Ce Worker expose `GET /stats` pour alimenter la page `medias.html`. Il ne contient aucun secret dans le dépôt.

## Réseaux pris en charge dans cette première version

- Twitch : nombre de followers de `blfesport`, via Twitch Helix.
- YouTube : nombre d'abonnés de `@BLFesport`, via YouTube Data API.

TikTok et Instagram restent à connecter séparément.

## 1. Créer le Worker et le KV

1. Dans Cloudflare, crée un Worker nommé `blfesport-social-stats`.
2. Crée un namespace Workers KV, par exemple `BLFESPORT_SOCIAL_STATS`.
3. Dans les paramètres du Worker, ajoute un binding KV nommé exactement `SOCIAL_KV` vers ce namespace.
4. Copie le contenu de `src/index.js` dans le code du Worker.

## 2. Variables et secrets

Ajoute ces variables (texte non secret) :

| Nom | Valeur |
|---|---|
| `ALLOWED_ORIGIN` | `https://blfesportpro-code.github.io` |
| `TWITCH_LOGIN` | `blfesport` |
| `YOUTUBE_CHANNEL_HANDLE` | `BLFesport` |
| `TWITCH_REDIRECT_URI` | `https://TON-WORKER.workers.dev/auth/callback` |

Ajoute ces secrets (ne les mets jamais dans GitHub ni dans le code) :

- `TWITCH_CLIENT_ID`
- `TWITCH_CLIENT_SECRET`
- `YOUTUBE_API_KEY`
- `SETUP_KEY` : une clé temporaire longue et difficile à deviner, uniquement pour lancer la première autorisation Twitch.

Le Client ID Twitch peut être configuré comme variable, mais le garder en secret ici simplifie la configuration.

## 3. Déclarer l'URL de retour Twitch

Dans la console développeur Twitch, ajoute exactement la valeur de `TWITCH_REDIRECT_URI` dans les OAuth Redirect URLs de l'application. Le type d'application doit permettre le flux OAuth utilisateur.

## 4. Autoriser Twitch une seule fois

Ouvre cette adresse dans ton navigateur, en remplaçant le domaine du Worker et la clé temporaire :

`https://TON-WORKER.workers.dev/auth/start?key=TA_CLE_TEMPORAIRE`

Connecte le compte Twitch **blfesport** et accepte l'autorisation demandée. Le Worker enregistre les jetons dans KV et renouvelle automatiquement le jeton d'accès. Le lien de démarrage est désactivé après cette première autorisation. Supprime ensuite le secret `SETUP_KEY` des paramètres du Worker.

Important : Twitch exige un jeton utilisateur avec le scope `moderator:read:followers`; le compte autorisé doit être le diffuseur ou un modérateur de la chaîne. Un jeton applicatif seul ne suffit pas pour cette autorisation. Voir la documentation Twitch citée dans le guide.

## 5. Tester puis relier le site

Teste :

- `https://TON-WORKER.workers.dev/health`
- `https://TON-WORKER.workers.dev/stats`

La réponse de `/stats` doit contenir `stats.twitch.followers` et `stats.youtube.followers`.

Quand le Worker fonctionne, renseigne son URL `/stats` dans la constante `STATS_ENDPOINT` du fichier `js/social-goals.js`, puis publie cette modification. Le site actualise ensuite les chiffres toutes les cinq minutes.

## Sécurité

- Ne publie jamais les secrets, jetons OAuth ou clés API dans le dépôt.
- Le Worker autorise les requêtes navigateur provenant du domaine GitHub Pages du site.
- Le cache KV limite les appels aux API.
- Les erreurs d'un réseau sont signalées séparément : l'autre compteur peut continuer à fonctionner.
