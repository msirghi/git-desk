#!/bin/sh
# Installs Reef: the latest release from GitHub, or an archive you pass.
#   curl -fsSL https://raw.githubusercontent.com/msirghi/reef/main/install.sh | sh
#   sh install.sh ./git-desk.tgz              (git-desk.tgz.sig next to it)
#   sh install.sh ./git-desk.tgz --unsigned   (your own build)
set -eu

# Reef's release keys (Ed25519, SPKI DER in base64): the same list as server/app/releaseKeys.ts.
RELEASE_KEYS="MCowBQYDK2VwAyEARZTwxu37m8U6X/UE2yC0Z+N8G78ABKy2I5rfqBVlBIY="

REPO="${GIT_DESK_REPO:-msirghi/reef}"
HOME_DIR="${GIT_DESK_HOME:-$HOME/.git-desk}"
BIN_DIR="${GIT_DESK_BIN:-$HOME/.local/bin}"

fail() { echo "reef: $1" >&2; exit 1; }

# SHA-256 of a file: shasum on macOS, sha256sum on Linux.
sha256() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  elif command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else fail "shasum or sha256sum is required to check the download."
  fi
}

# Checks $1 against the first word of the checksum file $2.
verify() {
  expected=$(cut -d' ' -f1 < "$2" | tr 'A-F' 'a-f')
  printf '%s' "$expected" | grep -Eq '^[0-9a-f]{64}$' || fail "The checksum file is not a SHA-256."
  actual=$(sha256 "$1")
  [ "$actual" = "$expected" ] || fail "The archive does not match its checksum (expected $expected, got $actual). Nothing was installed."
}

# Checks that $1 is signed by a release key: $2 holds the signature (base64). Node does the
# check (it is needed anyway); the archive is never unpacked when it fails.
verify_sig() {
  [ -n "$RELEASE_KEYS" ] || fail "This installer has no release key to check the archive with."
  node -e '
    const c = require("node:crypto"), f = require("node:fs")
    const [archive, sigFile, ...keys] = process.argv.slice(1)
    const sig = Buffer.from(f.readFileSync(sigFile, "utf8").trim(), "base64"), data = f.readFileSync(archive)
    const ok = sig.length === 64 && keys.some((k) => {
      try { return c.verify(null, data, c.createPublicKey({ key: Buffer.from(k, "base64"), format: "der", type: "spki" }), sig) }
      catch { return false }
    })
    process.exit(ok ? 0 : 1)
  ' "$1" "$2" $RELEASE_KEYS || fail "The archive is not signed with Reef's release key. Nothing was installed."
}

command -v node >/dev/null 2>&1 || fail "Node.js 22 or newer is required (https://nodejs.org)."
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 22 ] || fail "Node.js 22 or newer is required (found $(node -v))."
command -v git >/dev/null 2>&1 || fail "git is required."
command -v tar >/dev/null 2>&1 || fail "tar is required."

mkdir -p "$HOME_DIR"
chmod 700 "$HOME_DIR"
work=$(mktemp -d "$HOME_DIR/tmp-XXXXXX")
trap 'rm -rf "$work"' EXIT

if [ $# -gt 0 ]; then
  cp "$1" "$work/git-desk.tgz"
  # Checked when the release's .sha256 was copied over with it.
  if [ -f "$1.sha256" ]; then verify "$work/git-desk.tgz" "$1.sha256"; fi
  if [ -f "$1.sig" ]; then
    verify_sig "$work/git-desk.tgz" "$1.sig"
  elif [ "${2:-}" != "--unsigned" ]; then
    fail "There is no signature next to the archive ($1.sig), so it was not installed. Your own build? Add --unsigned."
  fi
else
  echo "Downloading the latest Reef…"
  # Both files from one tag: "latest" could move between two requests.
  latest=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest") \
    || fail "Download failed. Can this machine reach github.com?"
  tag=${latest##*/}
  case "$tag" in v[0-9]*) ;; *) fail "Could not find the latest release." ;; esac
  base="https://github.com/$REPO/releases/download/$tag"
  curl -fsSL "$base/git-desk.tgz.sha256" -o "$work/git-desk.tgz.sha256" \
    || fail "Release $tag has no checksum, so it was not installed."
  curl -fsSL "$base/git-desk.tgz.sig" -o "$work/git-desk.tgz.sig" \
    || fail "Release $tag is not signed, so it was not installed."
  curl -fsSL "$base/git-desk.tgz" -o "$work/git-desk.tgz" \
    || fail "Download failed. Can this machine reach github.com?"
  verify "$work/git-desk.tgz" "$work/git-desk.tgz.sha256"
  verify_sig "$work/git-desk.tgz" "$work/git-desk.tgz.sig"
fi

tar -xzf "$work/git-desk.tgz" --no-same-owner -C "$work"
[ -f "$work/git-desk/git-desk.mjs" ] || fail "This archive is not a Reef release."

rm -rf "$HOME_DIR/app.old"
[ -d "$HOME_DIR/app" ] && mv "$HOME_DIR/app" "$HOME_DIR/app.old"
mv "$work/git-desk" "$HOME_DIR/app"
rm -rf "$HOME_DIR/app.old"

# reef, and git-desk: the same command under its old name.
mkdir -p "$BIN_DIR"
for name in reef git-desk; do
  cat > "$BIN_DIR/$name" <<WRAPPER
#!/bin/sh
exec node "$HOME_DIR/app/git-desk.mjs" "\$@"
WRAPPER
  chmod +x "$BIN_DIR/$name"
done

echo "Reef $(cat "$HOME_DIR/app/VERSION") installed."
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "Add $BIN_DIR to your PATH:  echo 'export PATH=\"$BIN_DIR:\$PATH\"' >> ~/.zshrc" ;;
esac
echo "Start it:  reef --root ~/work"
echo "To start it when you log in: reef --autostart (or Settings → App)."
