#!/bin/sh
# Fetches only the Rocketbox files this office uses, at the version it was built from (about 7 GB on disk).
set -eu
cd "$(dirname "$0")/../source"
[ -d rocketbox/.git ] || git clone --filter=blob:none --no-checkout https://github.com/microsoft/Microsoft-Rocketbox.git rocketbox
cd rocketbox
git sparse-checkout init --no-cone
{ echo /LICENSE.md; echo '/Assets/Animations/all_animations_max_motextr_static/'; echo '/Assets/Animations/all_animations_max_motextr_xy/'; echo '/Assets/Animations/all_animations_max_motextr_xyz/'
  sed -n 's/^ *"\(.*\)",*$/\1/p' ../../people/people.json | while read -r p; do echo "/Assets/Avatars/$p/"; done; } | git sparse-checkout set --stdin
git checkout 0943055db6ec570bcef9f2c8b41c9e5467c808f9
echo "Ready in $(pwd)"
