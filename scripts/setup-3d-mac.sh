#!/usr/bin/env bash
# Instala lo necesario para generar tours 3D en un Mac con Apple Silicon:
#   - ffmpeg  (sacar fotogramas del vídeo)
#   - COLMAP  (calcular desde dónde se hizo cada imagen)
#   - Brush   (crear el Gaussian Splatting con la GPU del Mac)
# Uso: npm run setup:3d
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN_DIR="$ROOT/tools/bin"
BRUSH_URL="https://github.com/ArthurBrussee/brush/releases/latest/download/brush-app-aarch64-apple-darwin.tar.xz"

say() { printf '\n\033[1;34m▸ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✖ %s\033[0m\n' "$1" >&2; exit 1; }

[[ "$(uname -s)" == "Darwin" ]] || fail "Este script es para macOS."
[[ "$(uname -m)" == "arm64" ]] || echo "Aviso: no es un Mac con Apple Silicon; Brush irá mucho más lento."

if ! command -v brew >/dev/null 2>&1; then
  fail "Falta Homebrew. Instálalo desde https://brew.sh y vuelve a ejecutar: npm run setup:3d"
fi

say "Instalando ffmpeg y COLMAP con Homebrew (puede tardar unos minutos)…"
brew install ffmpeg colmap

say "Descargando Brush…"
mkdir -p "$BIN_DIR"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if curl -fL --progress-bar "$BRUSH_URL" -o "$TMP/brush.tar.xz"; then
  tar -xJf "$TMP/brush.tar.xz" -C "$TMP"
  BRUSH_FOUND="$(find "$TMP" -type f -name brush -perm -u+x | head -n 1)"
  [[ -n "$BRUSH_FOUND" ]] || fail "El paquete de Brush no trae el ejecutable esperado."
  cp "$BRUSH_FOUND" "$BIN_DIR/brush"
  chmod +x "$BIN_DIR/brush"
  xattr -dr com.apple.quarantine "$BIN_DIR/brush" 2>/dev/null || true
else
  cat >&2 <<MSG

No se pudo descargar Brush automáticamente. Hazlo a mano:
  1. Abre https://github.com/ArthurBrussee/brush/releases
  2. Descarga el archivo para macOS (aarch64-apple-darwin) y descomprímelo.
  3. Copia el ejecutable «brush» a: $BIN_DIR/brush
MSG
  exit 1
fi

say "Comprobando…"
ffmpeg -version | head -n 1
colmap help >/dev/null 2>&1 && echo "COLMAP OK" || fail "COLMAP no responde"
"$BIN_DIR/brush" --version 2>/dev/null || "$BIN_DIR/brush" --help >/dev/null 2>&1 || fail "Brush no arranca"
echo "Brush OK"

say "Listo. Reinicia el servidor (npm run dev) y ya puedes generar tours 3D."
