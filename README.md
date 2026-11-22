# Messagerie TCP - 

# Marion Lardeux et Aurore Le Manac'h

Messagerie TCP avec comptes persistants (SQLite, bcrypt) et canal chiffré (ECDH, AES-256-CBC, HMAC).

Installation : 
npm install

Lancer le serveur

Dans un terminal :
npm run server

Variables optionnelles : PORT (8080 par défaut) et DB_PATH (data/chat.db par défaut).

Lancer un client

Dans un autre terminal : 
Connexion directement avec un compte :
npm run client -- --name alice --password mot-de-passe-fictif --register

--register crée le compte avant de se connecter ; sans lui, le client authentifie un compte existant. Variables optionnelles : HOST et PORT (127.0.0.1:8080 par défaut).

Tests
npm test


