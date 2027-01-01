# Met en français la page de réglage de la bibliothèque WiFiManager 2.0.17
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
for a, b in [
    ('"en-US"', '"fr-FR"'), (">Configure WiFi<", ">Choisir mon Wi-Fi<"), (">SSID</label>", ">Nom du Wi-Fi</label>"), (">Password</label>", ">Mot de passe du Wi-Fi</label>"),
    ("Show Password", "Voir le mot de passe"), (">Save</button>", ">Enregistrer</button>"), (">Refresh</button>", ">Chercher encore</button>"), (">Back</button>", ">Retour</button>"),
    ("Saving Credentials<br/>Trying to connect ESP to network.<br />If it fails reconnect to AP to try again", "C'est enregistr&eacute;.<br/>La carte se connecte : reviens dans Ebi.<br/>Si rien n'arrive, rejoins Ebi-Thermo et recommence."),
    ("<strong>Connected</strong> to", "<strong>Connect&eacute;e</strong> &agrave;"), ("with IP", "adresse"), ("<strong>Not connected</strong> to", "<strong>Pas connect&eacute;e</strong> &agrave;"),
    ("Authentication failure", "Mot de passe refus&eacute;"), ("AP not found", "Wi-Fi introuvable"), ("Could not connect", "Connexion impossible"), ("No AP set", "Pas encore de Wi-Fi"),
    ('"Credentials saved"', '"Enregistr&eacute;"'), ('"Config ESP"', '"Choisir le Wi-Fi"'), ("No networks found. Refresh to scan again.", "Aucun Wi-Fi trouv&eacute;. Touche Chercher encore."),
]:
    assert a in s, a
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8').write(s)
