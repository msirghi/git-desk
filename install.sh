#!/bin/sh
# Installs Git Desk: the latest release from GitHub, or an archive you pass.
#   curl -fsSL https://raw.githubusercontent.com/msirghi/git-desk/main/install.sh | sh
#   sh install.sh ./git-desk.tgz
set -eu

REPO="${GIT_DESK_REPO:-msirghi/git-desk}"
HOME_DIR="${GIT_DESK_HOME:-$HOME/.git-desk}"
BIN_DIR="${GIT_DESK_BIN:-$HOME/.local/bin}"

fail() { echo "git-desk: $1" >&2; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js 22 or newer is required (https://nodejs.org)."
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 22 ] || fail "Node.js 22 or newer is required (found $(node -v))."
command -v git >/dev/null 2>&1 || fail "git is required."
command -v tar >/dev/null 2>&1 || fail "tar is required."

mkdir -p "$HOME_DIR"
work=$(mktemp -d "$HOME_DIR/tmp-XXXXXX")
trap 'rm -rf "$work"' EXIT

if [ $# -gt 0 ]; then
  cp "$1" "$work/git-desk.tgz"
else
  echo "Downloading the latest Git Desk…"
  curl -fsSL "https://github.com/$REPO/releases/latest/download/git-desk.tgz" -o "$work/git-desk.tgz" \
    || fail "Download failed. Can this machine reach github.com?"
fi

tar -xzf "$work/git-desk.tgz" -C "$work"
[ -f "$work/git-desk/git-desk.mjs" ] || fail "This archive is not a Git Desk release."

rm -rf "$HOME_DIR/app.old"
[ -d "$HOME_DIR/app" ] && mv "$HOME_DIR/app" "$HOME_DIR/app.old"
mv "$work/git-desk" "$HOME_DIR/app"
rm -rf "$HOME_DIR/app.old"

mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/git-desk" <<WRAPPER
#!/bin/sh
exec node "$HOME_DIR/app/git-desk.mjs" "\$@"
WRAPPER
chmod +x "$BIN_DIR/git-desk"

echo "Git Desk $(cat "$HOME_DIR/app/VERSION") installed."
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "Add $BIN_DIR to your PATH:  echo 'export PATH=\"$BIN_DIR:\$PATH\"' >> ~/.zshrc" ;;
esac
echo "Start it:  git-desk --root ~/work"
