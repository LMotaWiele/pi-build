#!/usr/bin/env bash
set -euo pipefail
REPO="$(cd "$(dirname "$0")" && pwd)"
HOST="${PI_HOST:-$(hostname)}"
PI_PACKAGE="${PI_PACKAGE:-@earendil-works/pi-coding-agent}"
PI_VERSION="${PI_VERSION:-1.6.0}"

node_ok() {
  node -e 'const [M,m,p]=(process.versions.node.split(".").map(Number)); if (M>22 || (M===22 && (m>19 || (m===19 && p>=0)))) process.exit(0); process.exit(1);'
}

if command -v mise >/dev/null; then
  mise install
elif node_ok; then
  echo "→ mise is not installed; continuing with $(node -v)"
else
  echo "install mise, or install Node >= 22.19.0" >&2
  exit 1
fi

npm i -g "${PI_PACKAGE}@${PI_VERSION}"

# npm i -g restores the stock shim. Point `pi` at the planner launcher before
# the package installs below. bin/pi-planner clears PI_OFFLINE for
# install/update/remove/list/config/mcp/auth and does not add session flags.
if ! pi_bin="$(command -v pi)"; then
  echo "pi is not on PATH after npm i -g" >&2
  exit 1
fi
if [ -L "$pi_bin" ]; then
  real_cli="$(readlink -f "$pi_bin")"
else
  node_prefix="$(cd "$(dirname "$(command -v node)")/.." && pwd)"
  real_cli="${node_prefix}/lib/node_modules/${PI_PACKAGE}/dist/bundle/cli.js"
fi
[ -f "$real_cli" ] || { echo "pi entry not found at ${real_cli}" >&2; exit 1; }
if [ "$real_cli" = "$pi_bin" ]; then
  echo "refusing to replace the pi package entry at ${pi_bin}" >&2
  exit 1
fi
# A symlink write would follow into the package. Remove the link first.
if [ -L "$pi_bin" ]; then
  rm -f "$pi_bin"
fi
cat > "$pi_bin" <<EOF
#!/usr/bin/env bash
export PI_PLANNER_CLI=$(printf '%q' "$real_cli")
exec $(printf '%q' "$REPO/bin/pi-planner") "\$@"
EOF
chmod +x "$pi_bin"

# Same seat beside it: pi-plan adds the planner model, then goes through the
# same launcher so the session flags are identical.
plan_bin="$(dirname "$pi_bin")/pi-plan"
if [ -L "$plan_bin" ]; then
  rm -f "$plan_bin"
fi
cat > "$plan_bin" <<EOF
#!/usr/bin/env bash
export PI_PLANNER_CLI=$(printf '%q' "$real_cli")
exec $(printf '%q' "$REPO/bin/pi-plan") "\$@"
EOF
chmod +x "$plan_bin"

SETTINGS="$REPO/settings/hosts/${HOST}.json"
if [ ! -f "$SETTINGS" ] && [ -f "$REPO/settings/hosts/machina.json" ]; then
  echo "→ no settings/hosts/${HOST}.json; using machina.json"
  echo "→ machina.json is the author's models. Copy settings/hosts/example.json to settings/hosts/${HOST}.json and put your provider ids there before relying on this host."
  SETTINGS="$REPO/settings/hosts/machina.json"
fi
[ -f "$SETTINGS" ] || { echo "missing $SETTINGS" >&2; exit 1; }

mkdir -p ~/.pi/agent

# Replace a symlink. Refuse a real directory so install does not nest a link inside it.
link_into_agent() {
  local src="$1" dest="$2"
  if [ -e "$dest" ] && [ ! -L "$dest" ]; then
    echo "refusing to replace $dest (it exists and is not a symlink)" >&2
    echo "move it aside and re-run ./install.sh" >&2
    exit 1
  fi
  ln -sfn "$src" "$dest"
}

link_into_agent "$SETTINGS" ~/.pi/agent/settings.json
link_into_agent "$REPO/agent/AGENTS.md" ~/.pi/agent/AGENTS.md
link_into_agent "$REPO/agent/models.json" ~/.pi/agent/models.json
link_into_agent "$REPO/settings/web-search.json" ~/.pi/agent/web-search.json
# Pi discovers extensions. Extension imports of ../lib are resolved
# from the symlink path, so lib has to be linked beside extensions.
link_into_agent "$REPO/extensions" ~/.pi/agent/extensions
link_into_agent "$REPO/lib" ~/.pi/agent/lib
link_into_agent "$REPO/docs/specs/SPEC-0001-measure-delegation-against-monolithic.md" ~/.pi/agent/SPEC-delegation-ab.md

if [ ! -f ~/.config/pi/env ]; then
  mkdir -p ~/.config/pi
  install -m 600 /dev/null ~/.config/pi/env
  cat "$REPO/secrets.example.env" >> ~/.config/pi/env
  echo "→ fill in ~/.config/pi/env"
fi

# pi 0.87.1 rejects a bare `pi install` (Missing install source).
# env -u clears an ambient PI_OFFLINE. The launcher also clears it for these
# commands, so a deliberate install still reaches the network.
env -u PI_OFFLINE pi install git:github.com/nicobailon/pi-web-access@v0.30.0
env -u PI_OFFLINE pi install git:github.com/mjakl/pi-subagent@ce26a686f2571188d2e2b4d586e15a82606a7b72
env -u PI_OFFLINE pi install npm:pi-context-usage

# One patch file per package. A second file for the same package is a stop.
shopt -s nullglob
declare -A patch_seen=()
for patch in "$REPO"/patches/*.patch; do
  base="$(basename "$patch" .patch)"
  if [ -n "${patch_seen[$base]:-}" ]; then
    echo "second patch for $base" >&2
    exit 1
  fi
  patch_seen[$base]=1
  grep -q 'Seam:' "$patch" || { echo "patch $base does not name a seam" >&2; exit 1; }
  dest="$HOME/.pi/agent/npm/node_modules/$base"
  [ -d "$dest" ] || { echo "patch $base: $dest is not installed" >&2; exit 1; }
  if patch -p1 --forward --dry-run -d "$dest" < "$patch" >/dev/null 2>&1; then
    patch -p1 --forward -d "$dest" < "$patch"
    echo "→ applied $base"
  elif patch -p1 --reverse --dry-run -d "$dest" < "$patch" >/dev/null 2>&1; then
    echo "→ patch $base already applied"
  else
    echo "patch $base did not apply" >&2
    exit 1
  fi
done

echo "→ doctor.sh fails closed until every name in secrets.example.env is exported"
"$REPO/doctor.sh"
