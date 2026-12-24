#!/bin/sh
# Second Brain: get the newest version. Mac and Linux:  sh update.sh
# Replaces the app's own files only. backup.json, your notes, sources, bibliography and anything else in the folder stay as they are.
# Old files are moved into a temporary folder made here, and that folder is the only thing ever deleted.
main() {
  set -u
  REPO=HarryTanner/second-brain
  URL=${SB_URL:-https://codeload.github.com/$REPO/tar.gz/refs/heads/main}
  GIT=${SB_GIT:-https://github.com/$REPO.git}
  DIR=$(cd "$(dirname "$0")" && pwd) || exit 1
  say() { printf '%s\n' "$*"; }
  number() { sed -n 's/^ *number: \([0-9][0-9]*\),.*/\1/p' "$1/js/version.js" 2>/dev/null | head -n 1; }
  { [ -f "$DIR/index.html" ] && grep -q '<title>Second Brain</title>' "$DIR/index.html" && [ -d "$DIR/js" ]; } || { say "Nothing was changed: this is not the folder of Second Brain ($DIR)."; exit 1; }
  [ ! -e "$DIR/.git" ] || { say 'Nothing was changed: this folder is managed by git. Use: git pull'; exit 1; }

  TMP=$(mktemp -d "$DIR/.update-XXXXXX") || { say 'Nothing was changed: this folder cannot be written to.'; exit 1; }
  trap 'rm -rf "${TMP:?}"' EXIT
  trap 'exit 1' HUP INT TERM
  mkdir "$TMP/new" "$TMP/old" "$TMP/failed"
  say 'Downloading...'
  got=no; SRC=$TMP/new
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$URL" -o "$TMP/a.tgz" 2>/dev/null && got=yes
  elif command -v wget >/dev/null 2>&1; then wget -qO "$TMP/a.tgz" "$URL" && got=yes; fi
  if [ $got = yes ]; then tar -xzf "$TMP/a.tgz" -C "$SRC" --strip-components 1 || got=no; fi
  if [ $got = no ] && command -v git >/dev/null 2>&1; then   # a private repository: with your own GitHub login
    SRC=$TMP/git; git clone -q --depth 1 "$GIT" "$SRC" && got=yes
  fi
  NEW=$(number "$SRC"); OLD=$(number "$DIR")
  if [ $got = no ] || [ -z "$NEW" ] || [ ! -f "$SRC/index.html" ] || ! grep -q '<title>Second Brain</title>' "$SRC/index.html" || [ ! -f "$SRC/js/app.js" ] || [ ! -f "$SRC/update.sh" ]; then
    say 'Nothing was changed: the update could not be downloaded. Check your connection, or whether you may see the app on GitHub.'; exit 1
  fi
  if [ "$NEW" -le "${OLD:-0}" ]; then say "You are up to date (version $OLD). Nothing was changed."; exit 0; fi

  if [ -f "$DIR/backup.json" ]; then cp -p "$DIR/backup.json" "$DIR/backup-before-update.json" || { say 'Nothing was changed: the backup could not be copied.'; exit 1; }; fi
  undo() {
    for p in "$TMP"/old/* "$TMP"/old/.[!.]*; do
      [ -e "$p" ] || continue
      n=$(basename "$p")
      [ ! -e "$DIR/$n" ] || mv "$DIR/$n" "$TMP/failed/$n"
      mv "$p" "$DIR/$n" || { trap - EXIT; say "The update did not work. Your old files are in $TMP/old: move them back."; exit 1; }
    done
    say 'The update did not work, so the old version was put back.'; exit 1
  }
  for p in "$SRC"/* "$SRC"/.[!.]*; do
    [ -e "$p" ] || continue
    n=$(basename "$p")
    case $n in .git|sources|notes|questions|connections|hubs|projects|bibliography|cities|nodes|research|lists|backup*|looking-at.json|MY-INSTRUCTIONS.md) continue ;; esac
    if [ -e "$DIR/$n" ]; then
      mv "$DIR/$n" "$TMP/old/$n" || undo
      case $n in .claude|.codex) cp -Rp "$TMP/old/$n" "$DIR/$n" && cp -Rp "$p/." "$DIR/$n/" || undo; continue ;; esac   # your own settings there stay
    fi
    mv "$p" "$DIR/$n" || undo
  done
  say "You are up to date (version $NEW). Close the page in your browser and open index.html again."
}
main "$@"; exit
