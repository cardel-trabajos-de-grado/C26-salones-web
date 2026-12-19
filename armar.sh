#!/usr/bin/env bash
# Copia MiniZinc para el navegador junto a la página.
set -euo pipefail
cd "$(dirname "$0")"
npm ci --silent
mkdir -p sitio/minizinc
cp node_modules/minizinc/dist/{minizinc.mjs,minizinc-worker.js,minizinc.wasm,minizinc.data} sitio/minizinc/
