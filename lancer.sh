#!/bin/sh
# Lance la Salle des Jeux (site + comptes + jeu en ligne) sur cette machine.
# La première fois, il cherche un port libre et le range dans serveur/port.txt :
# ensuite il reprend toujours le même. Pour en changer, supprime serveur/port.txt.
set -e
cd "$(dirname "$0")"
FICHIER_PORT="serveur/port.txt"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. Installe la version LTS depuis https://nodejs.org puis relance ce script."
  exit 1
fi
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'; then
  echo "Node.js $(node -v) est trop ancien : il faut la version 22.13 ou plus récente (https://nodejs.org)."
  exit 1
fi

# Répond « libre », « nous » (la Salle des Jeux tourne déjà sur ce port) ou « pris ».
etat_port() {
  node -e '
    const port = Number(process.argv[1]);
    const s = require("net").createServer();
    s.once("error", async () => {
      try { const r = await fetch("http://127.0.0.1:" + port + "/sante", { signal: AbortSignal.timeout(2000) }); const j = await r.json(); console.log(j && j.ok ? "nous" : "pris"); }
      catch (e) { console.log("pris"); }
    });
    s.once("listening", () => s.close(() => console.log("libre")));
    s.listen(port, "0.0.0.0");
  ' "$1"
}

if [ -f "$FICHIER_PORT" ]; then
  PORT=$(tr -dc '0-9' < "$FICHIER_PORT")
fi
if [ -z "$PORT" ]; then
  PORT=""
  for p in $(seq 8787 8999); do
    if [ "$(etat_port "$p")" = "libre" ]; then PORT=$p; break; fi
  done
  if [ -z "$PORT" ]; then echo "Aucun port libre entre 8787 et 8999."; exit 1; fi
  echo "$PORT" > "$FICHIER_PORT"
  echo "Port choisi : $PORT (rangé dans $FICHIER_PORT)"
fi

case "$(etat_port "$PORT")" in
  nous) echo "La Salle des Jeux tourne déjà sur le port $PORT : http://localhost:$PORT"; exit 0 ;;
  pris) echo "Le port $PORT est pris par un autre programme. Ferme-le, ou supprime $FICHIER_PORT pour que le script en choisisse un autre."; exit 1 ;;
esac

echo "Salle des Jeux sur http://localhost:$PORT"
echo "Dans le tunnel Cloudflare, le service doit être : http://localhost:$PORT"
echo "Pour arrêter : Ctrl+C"
PORT="$PORT" exec node --disable-warning=ExperimentalWarning serveur/serveur.js
