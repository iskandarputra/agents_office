#!/bin/sh
# Fetches the robot description that robot.mjs reads, at the version it was built from (about 70 MB on disk).
set -eu
cd "$(dirname "$0")/../source"
[ -d menagerie/.git ] || git clone --filter=blob:none --no-checkout https://github.com/google-deepmind/mujoco_menagerie.git menagerie
cd menagerie
git sparse-checkout set apptronik_apollo
git checkout 0b8773ab17a2472e819ac366cd9f73d4df352435
echo "Ready in $(pwd)"
