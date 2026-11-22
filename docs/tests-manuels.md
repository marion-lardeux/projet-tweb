# Tests manuels questions 5 partie 3 

Serveur lancé avec `rm -f data/chat.db && npm run server`.
Lancement des tests avec `npm test`

## 1. Comptes

| N° | Commande | Attendu | Observé |
|----|----------|---------|---------|
| 1 | `node src/client/client.js --name alice --password mot-de-passe-fictif --register` | « Account created », le client se ferme | OK |
| 2 | même commande une seconde fois | `Authentication failed (name-taken)` | OK |
| 3 | `--name "a b" … --register` | `invalid-name` | OK |
| 4 | `--name bob --password court --register` | `invalid-password` | OK |
| 5 | création de `bob` avec un mot de passe valide | « Account created » | OK |

## 2. Connexions

| N° | Commande | Attendu | Observé |
|----|----------|---------|---------|
| 6 | connexion d'alice sans `--register` | « Connected », « Welcome alice », alice dans « Global Users » | OK |
| 7 | mauvais mot de passe | `auth-failed`, le client quitte | OK |
| 8 | compte inexistant (`--name zoe`) | `auth-failed`, même code qu'au test 7 | OK |
| 9 | alice déjà connectée, relance alice dans un autre terminal | `already-connected` | OK |

## 3. Messagerie à deux clients (non-régression des parties 1 et 2)

| N° | Action | Attendu | Observé |
|----|--------|---------|---------|
| M1 | bob se connecte | alice voit « bob has joined the chat » | OK |
| M2 | alice : `s;bob;salut` | bob reçoit le message privé | OK |
| M3 | alice : `b;coucou` | alice et bob le reçoivent | OK |
| M4 | alice : `ls;` | `Connected users : alice, bob` | OK |
| M5 | alice : `cg;wob`, `invite;wob;bob` ; bob : `j;wob` | groupe créé, invitation reçue, bob rejoint | OK |
| M6 | bob : `bg;wob;hello` | alice et bob reçoivent le message de groupe | OK |
| M7 | alice : `messages;wob` | l'historique contient « hello » | OK |

## 4. Déconnexion

| N° | Action | Attendu | Observé |
|----|--------|---------|---------|
| 10 | alice : Ctrl+C | bob voit « alice has left the chat », liste mise à jour | OK |
| 11 | alice se reconnecte | connexion acceptée (session précédente effacée) | OK |

## 5. Sans le vrai client (`nc`)

| N° | Commande | Attendu | Observé |
|----|----------|---------|---------|
| 12 | `echo '{"action":"client-list-clients"}' \| nc -w 2 127.0.0.1 8080` | `Authentication required` | OK |
| 13 | `echo '{"action":"client-hello","sender":"alice"}' \| nc -w 2 127.0.0.1 8080` | `Authentication required` | OK |
| 14 | `auth` d'alice puis `client-send` avec `"sender":"bob"` | chez bob : `alice -> bob`, jamais `bob` | OK |
| 15 | `echo 'ceci n est pas du json' \| nc -w 2 127.0.0.1 8080` | `Invalid JSON message` | OK |

## 6. Mots de passe : traces et base

| N° | Commande | Attendu | Observé |
|----|----------|---------|---------|
| 16 | `DEBUG=action npm run server 2>&1 \| tee /tmp/server.log`, puis `grep -c "mot-de-passe-fictif" /tmp/server.log` | `0` occurrence ; lignes `auth from anonymous` présentes | OK |
| 17 | `sqlite3 data/chat.db "SELECT name, password_hash FROM users;"` | hachages `$2b$12$…`, aucun mot de passe lisible | OK |
