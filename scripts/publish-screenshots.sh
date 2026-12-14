#!/usr/bin/env bash
# Publish CI screenshots to the `duet/screenshots` branch, one folder per commit,
# so they can be viewed straight from GitHub without downloading an artifact.
# Usage (in CI): scripts/publish-screenshots.sh <source-dir> <commit-sha>
set -euo pipefail

SRC_DIR="$(cd "$1" 2>/dev/null && pwd || echo "$1")"
SHA="$2"
SHORT="${SHA:0:7}"
BRANCH="duet/screenshots"
REMOTE="${PUBLISH_REMOTE:-https://x-access-token:${GITHUB_TOKEN:-}@github.com/${GITHUB_REPOSITORY:-}.git}"

if [ ! -d "$SRC_DIR" ] || [ -z "$(ls -A "$SRC_DIR")" ]; then
  echo "No screenshots in $SRC_DIR; nothing to publish."
  exit 0
fi

WORK="$(mktemp -d)"
cd "$WORK"
git init -q
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
if git fetch -q --depth 1 "$REMOTE" "$BRANCH" 2>/dev/null; then
  git checkout -q -b "$BRANCH" FETCH_HEAD
else
  git checkout -q --orphan "$BRANCH"
  printf '# Leggo iPhone screenshots\n\nCaptured by CI at 390x844, one folder per commit on duet/mvp-scaffold.\nThis branch only holds images; it is never merged.\n' > README.md
fi

mkdir -p "$SHORT"
cp -R "$SRC_DIR"/. "$SHORT"/
git add -A
if git diff --cached --quiet; then
  echo "Screenshots for $SHORT already published."
  exit 0
fi
git commit -q -m "iPhone screenshots for ${SHORT}"
git push -q "$REMOTE" "HEAD:refs/heads/${BRANCH}"
echo "Published screenshots to ${BRANCH}/${SHORT}"
