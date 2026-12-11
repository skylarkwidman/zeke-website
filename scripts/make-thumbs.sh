#!/bin/zsh
# Makes the small copies the gallery grids load: every JPG under images/ gets an
# 800px-max version at the same path under images/thumbs/. Opening a work still
# shows the full-size original. Re-run after adding or replacing images; only
# thumbnails that are missing or older than their original are (re)made.
# Uses macOS's built-in `sips`, so nothing needs installing.

cd "${0:A:h}/.." || exit 1
made=0
find images -type f \( -iname '*.jpg' -o -iname '*.jpeg' \) -not -path 'images/thumbs/*' | while IFS= read -r src; do
  out="images/thumbs/${src#images/}"
  if [[ ! -f "$out" || "$src" -nt "$out" ]]; then
    mkdir -p "${out:h}"
    sips -Z 800 -s format jpeg -s formatOptions 60 "$src" --out "$out" >/dev/null && ((made++))
  fi
done
# Remove thumbnails whose original is gone
find images/thumbs -type f 2>/dev/null | while IFS= read -r t; do
  [[ -f "images/${t#images/thumbs/}" ]] || rm "$t"
done
echo "thumbnails made or updated: $made"
