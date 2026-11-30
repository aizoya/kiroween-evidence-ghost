#!/usr/bin/env bash
#
# fetch-ocr-assets.sh
#
# Puts the files that OCR needs into public/, so the app runs with no network
# and no CDN after it loads.
#
# NETWORK: this script fetches exactly three URLs, all on github.com:
#
#   https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata   4113088 bytes
#   https://github.com/tesseract-ocr/tessdata_fast/raw/main/ukr.traineddata   3825102 bytes
#   https://github.com/tesseract-ocr/tessdata_fast/raw/main/spa.traineddata   2294433 bytes
#
# GitHub answers these raw links with a redirect to
# https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/... . The script
# follows at most 2 redirects over https and aborts, deleting the download, if
# the final URL is not under the tesseract-ocr/tessdata_fast repository.
#
# It does not call the npm registry. The tesseract.js worker and core come from
# node_modules (installed earlier with `npm ci`, which checks the integrity
# hashes in package-lock.json). The script re-checks them against SHA-256
# values pinned below and never touches the network for them.
#
# VERIFICATION, fail closed:
#   - each download must have the exact expected size
#   - each download must match its pinned SHA-256
#   - while a SHA-256 below is still PENDING, the script prints the computed
#     value, installs NOTHING, and exits with code 2 so a person can review it
#     and pin it (replace PENDING with the printed value), then run it again.
#
# Nothing is written to public/ unless every check passes.
#
# Usage:  scripts/fetch-ocr-assets.sh
# Exit:   0 installed, 1 a check failed, 2 downloads ok but hashes not pinned yet

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CACHE=".ocr-cache"          # git-ignored download area
BASE_URL="https://github.com/tesseract-ocr/tessdata_fast/raw/main"
ALLOWED_FINAL_PREFIX_1="https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/"
ALLOWED_FINAL_PREFIX_2="https://github.com/tesseract-ocr/tessdata_fast/"
LANGS="eng ukr spa"

# --- expected values -------------------------------------------------------

expected_size() {
  case "$1" in
    eng) echo 4113088 ;;
    ukr) echo 3825102 ;;
    spa) echo 2294433 ;;
  esac
}

# Pin these after reviewing the values this script prints. PENDING = not pinned.
expected_sha256() {
  case "$1" in
    eng) echo 7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2 ;;
    ukr) echo d59e53e2bded32f4445f124b4b00240fcac7e8044c003ab822ccb94f0b3db59b ;;
    spa) echo 6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464 ;;
  esac
}

# Local files copied from node_modules (tesseract.js 7.0.0, tesseract.js-core 7.0.0).
# "source|destination|bytes|sha256"
NPM_FILES="
node_modules/tesseract.js/dist/worker.min.js|public/tesseract/worker.min.js|111307|576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d
node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt|public/tesseract/worker.min.js.LICENSE.txt|466|45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac
node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js|public/tesseract/tesseract-core-lstm.wasm.js|3896484|eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680
node_modules/tesseract.js-core/LICENSE|public/tesseract/LICENSE-tesseract.js-core.txt|11358|c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08
"

# --- helpers ---------------------------------------------------------------

fail() { echo "FAIL: $*" >&2; exit 1; }

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  else
    sha256sum "$1" | cut -d' ' -f1
  fi
}

size_of() { wc -c < "$1" | tr -d ' '; }

# --- 1. local npm files: check before anything else -------------------------

echo "== Checking local npm files (no network) =="
for entry in $NPM_FILES; do
  src="${entry%%|*}"; rest="${entry#*|}"
  rest="${rest#*|}"; want_size="${rest%%|*}"; want_sha="${rest#*|}"
  [ -f "$src" ] || fail "$src is missing. Run 'npm ci' first."
  [ "$(size_of "$src")" = "$want_size" ] || fail "$src has size $(size_of "$src"), expected $want_size"
  [ "$(sha256_of "$src")" = "$want_sha" ] || fail "$src does not match its pinned SHA-256"
  echo "ok  $src"
done

# --- 2. downloads, verified in the cache ------------------------------------

mkdir -p "$CACHE"
pending=0

echo "== Downloading tessdata_fast files (github.com only) =="
for lang in $LANGS; do
  url="$BASE_URL/$lang.traineddata"
  out="$CACHE/$lang.traineddata"
  want_size="$(expected_size "$lang")"
  want_sha="$(expected_sha256 "$lang")"

  have=no
  if [ -f "$out" ] && [ "$(size_of "$out")" = "$want_size" ]; then
    if [ "$want_sha" = "PENDING" ] || [ "$(sha256_of "$out")" = "$want_sha" ]; then have=yes; fi
  fi

  if [ "$have" = no ]; then
    tmp="$out.part"
    rm -f "$tmp"
    final_url="$(curl --fail --silent --show-error --location \
      --proto '=https' --proto-redir '=https' --max-redirs 2 --max-time 180 \
      --output "$tmp" --write-out '%{url_effective}' "$url")" || { rm -f "$tmp"; fail "download failed: $url"; }
    case "$final_url" in
      "$ALLOWED_FINAL_PREFIX_1"*|"$ALLOWED_FINAL_PREFIX_2"*) ;;
      *) rm -f "$tmp"; fail "unexpected redirect target: $final_url" ;;
    esac
    mv "$tmp" "$out"
    echo "fetched $url"
    echo "     via $final_url"
  else
    echo "cached  $out"
  fi

  got_size="$(size_of "$out")"
  [ "$got_size" = "$want_size" ] || { rm -f "$out"; fail "$lang.traineddata has $got_size bytes, expected $want_size"; }

  got_sha="$(sha256_of "$out")"
  if [ "$want_sha" = "PENDING" ]; then
    echo "     size ok ($got_size bytes); SHA-256 $got_sha  (NOT PINNED)"
    pending=1
  elif [ "$got_sha" = "$want_sha" ]; then
    echo "     size ok ($got_size bytes); SHA-256 ok"
  else
    rm -f "$out"
    fail "$lang.traineddata SHA-256 is $got_sha, expected $want_sha"
  fi
done

if [ "$pending" = 1 ]; then
  echo
  echo "Downloads are in $CACHE and match the expected sizes. Their SHA-256 values are not"
  echo "pinned yet, so NOTHING was installed into public/. Review the values above, replace"
  echo "PENDING in expected_sha256() with them, and run this script again."
  exit 2
fi

# --- 3. install (only reached when every check passed) ----------------------

echo "== Installing into public/ =="
mkdir -p public/tessdata public/tesseract
for lang in $LANGS; do
  gzip -9 -n -c "$CACHE/$lang.traineddata" > "public/tessdata/$lang.traineddata.gz"
  echo "public/tessdata/$lang.traineddata.gz  $(size_of "public/tessdata/$lang.traineddata.gz") bytes"
done
for entry in $NPM_FILES; do
  src="${entry%%|*}"; rest="${entry#*|}"; dst="${rest%%|*}"
  cp "$src" "$dst"
  echo "$dst  $(size_of "$dst") bytes"
done
echo "Done."
