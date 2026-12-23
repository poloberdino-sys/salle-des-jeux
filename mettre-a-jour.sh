#!/bin/sh
# Installe ou met à jour la Salle des Jeux, puis (re)lance le serveur en arrière-plan.
# - Première fois : clone le dépôt dans le dossier DOSSIER.
# - Les fois suivantes : récupère la dernière version, arrête le serveur, le relance.
# Le serveur continue de tourner quand tu fermes le terminal. Le port reste le même (serveur/port.txt)
# et les données (serveur/donnees.sqlite) ne sont jamais touchées par la mise à jour.
#
# Usage : sh mettre-a-jour.sh           (installe dans ~/salle-des-jeux)
#         DOSSIER=/chemin sh mettre-a-jour.sh
#         sh mettre-a-jour.sh arreter   (arrête seulement le serveur)
set -e
REPO="${REPO:-https://github.com/poloberdino-sys/salle-des-jeux.git}"
BRANCHE="${BRANCHE:-main}"
DOSSIER="${DOSSIER:-$HOME/salle-des-jeux}"

command -v git >/dev/null 2>&1 || { echo "git n'est pas installé (sudo apt install git)."; exit 1; }

arreter() {
  PID_FICHIER="$DOSSIER/serveur/serveur.pid"
  if [ -f "$PID_FICHIER" ]; then
    PID=$(cat "$PID_FICHIER")
    if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
      echo "Arrêt du serveur (processus $PID)…"
      kill "$PID"
      i=0
      while kill -0 "$PID" 2>/dev/null && [ $i -lt 50 ]; do sleep 0.2; i=$((i + 1)); done
      kill -0 "$PID" 2>/dev/null && kill -9 "$PID" 2>/dev/null || true
    fi
    rm -f "$PID_FICHIER"
  fi
}

if [ "$1" = "arreter" ]; then arreter; echo "Serveur arrêté."; exit 0; fi

# 1. Récupérer le code
if [ ! -d "$DOSSIER/.git" ]; then
  echo "Installation dans $DOSSIER…"
  git clone --branch "$BRANCHE" "$REPO" "$DOSSIER"
else
  echo "Recherche d'une nouvelle version…"
  git -C "$DOSSIER" fetch origin "$BRANCHE"
  AVANT=$(git -C "$DOSSIER" rev-parse HEAD)
  if ! git -C "$DOSSIER" merge --ff-only "origin/$BRANCHE" >/dev/null 2>&1; then
    echo "Impossible de mettre à jour : des fichiers ont été modifiés à la main dans $DOSSIER."
    echo "Liste : git -C \"$DOSSIER\" status   (pour annuler tes modifications : git -C \"$DOSSIER\" checkout -- .)"
    exit 1
  fi
  APRES=$(git -C "$DOSSIER" rev-parse HEAD)
  if [ "$AVANT" = "$APRES" ]; then echo "Déjà à jour."; else echo "Mise à jour faite : $(git -C "$DOSSIER" log --oneline -1)"; fi
fi

# 2. Arrêter l'ancien serveur, puis 3. relancer en arrière-plan
arreter
cd "$DOSSIER"
JOURNAL="serveur/journal.log"
nohup sh lancer.sh > "$JOURNAL" 2>&1 &
echo $! > serveur/serveur.pid
sleep 2
if kill -0 "$(cat serveur/serveur.pid)" 2>/dev/null; then
  PORT=$(cat serveur/port.txt 2>/dev/null)
  echo "Le serveur tourne en arrière-plan : http://localhost:$PORT"
  echo "Tu peux fermer ce terminal. Pour voir ce qu'il se passe : tail -f \"$DOSSIER/$JOURNAL\""
  echo "Pour l'arrêter : sh \"$0\" arreter"
else
  rm -f serveur/serveur.pid
  echo "Le serveur n'a pas démarré. Voici la fin du journal :"
  tail -n 20 "$JOURNAL"
  exit 1
fi
