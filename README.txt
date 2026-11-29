Poule TD6 — pseudo et classements

Lancement :
  node server.js

Le serveur écoute sur le port 3000 (ou sur la valeur de PORT). Gardez server.js,
tower-defense.html et le dossier data/ ensemble. Les pseudos et scores sont
conservés dans data/data.json avec écriture atomique.

Pour jouer sur le réseau local, partagez l'adresse IP locale du PC qui exécute
le serveur, par exemple http://192.168.1.20:3000. Les autres appareils doivent
être sur un réseau qui autorise cette connexion et le pare-feu doit laisser
passer le port. Pour partager au-delà du réseau local, utilisez un tunnel
sécurisé configuré par vous (par exemple un tunnel HTTP temporaire).

L'identité est attachée à l'adresse IP vue par le serveur. Un proxy/tunnel doit
transmettre x-forwarded-for pour conserver l'adresse du client; ne faites pas
confiance à cet en-tête provenant d'Internet sans proxy de confiance. Plusieurs
personnes partageant la même IP (NAT) partagent donc la même identité. Le HTML
seul, ouvert directement depuis un fichier, ne peut pas lire l'adresse IP : il
utilise alors un pseudo et un classement locaux dans le stockage du navigateur.
