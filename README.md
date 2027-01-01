# Ebi

Le carnet d'un nano-aquarium à crevettes : cuve en 3D, suivi des tests, entretien et tampons.

Site statique, sans étape de construction : ouvrir `index.html` depuis un serveur web.

- `kit.js` : icônes, sons, textes, tampons
- `salon.js`, `scene.js` : décor, chats et aquarium (Three.js r128, licence MIT)
- `app.js` : carnet, conseils et écrans
- `web.js`, `sw.js` : météo ([Open-Meteo](https://open-meteo.com)), installation et mode hors connexion

- `thermometre/` : manuel, programme et page d'installation du thermomètre ESP32
- `cloud.js` : sauvegarde en ligne ([Supabase](https://supabase.com), bibliothèque `supabase-js` 2.121.0, licence MIT)

Sans compte, les données restent dans le navigateur. Avec un compte, chacun ne lit que les siennes, avec celles de la cuve qu'il partage : la base de données le vérifie.

Polices : Jersey 15, Dela Gothic One et Hind (licence SIL OFL, voir `fonts/`).
