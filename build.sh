#!/bin/sh
# Fabrique index.html (la page publiée) à partir de src/jeux.html.
set -e
cd "$(dirname "$0")"
{
  printf '<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
  printf '<style>[hidden]{display:none!important}</style>\n</head>\n<body>\n'
  cat src/jeux.html
  printf '<script src="config.js"></script>\n<script src="online.js"></script>\n</body>\n</html>\n'
} > index.html
echo "index.html mis à jour"
