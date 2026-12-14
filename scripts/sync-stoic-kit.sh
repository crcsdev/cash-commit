#!/bin/sh
# Atualiza a copia do stoic-kit que mora neste repo (packages/stoic-kit)
# a partir da fonte da verdade: ../STOIC/packages/stoic-kit.
#
# Por que a copia existe: o deploy (GitHub Actions) roda "npm ci" so com
# este repo, e o repo STOIC e privado — "file:../STOIC/..." nao existe
# la. Com a copia dentro do repo, CI, EAS e qualquer clone buildam
# sozinhos. Depois de mexer no kit no repo STOIC, rode:
#
#   npm run sync:stoic-kit
#
# e commite a copia junto. Nao edite packages/stoic-kit na mao: a
# proxima sincronizacao apaga a edicao.
set -eu
cd "$(dirname "$0")/.."
SRC="../STOIC/packages/stoic-kit"
if [ ! -d "$SRC/src" ]; then
  echo "Nao achei $SRC — clone o repo STOIC como pasta vizinha primeiro." >&2
  exit 1
fi
rm -rf packages/stoic-kit
mkdir -p packages
cp -R "$SRC" packages/stoic-kit
rm -rf packages/stoic-kit/node_modules
echo "stoic-kit sincronizado de $SRC para packages/stoic-kit."
echo "Rode npm install se o package.json do kit mudou, e commite a copia."
