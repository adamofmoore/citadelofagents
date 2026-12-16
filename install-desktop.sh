#!/usr/bin/env bash
# Install "Citadel of Agents" standalone desktop app icon (macOS .app bundle or Linux .desktop entry)
set -euo pipefail

OS_NAME="$(uname -s)"
case "$OS_NAME" in
  Darwin|Linux) ;;
  MINGW*|MSYS*|CYGWIN*)
    echo "Error: On Windows, please run ./install-desktop.ps1 in PowerShell instead." >&2
    exit 1
    ;;
  *)
    echo "Error: Unsupported OS '$OS_NAME'." >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
LAUNCH_SCRIPT="${SCRIPT_DIR}/launch-app.mjs"
if [ ! -f "$LAUNCH_SCRIPT" ]; then
  echo "Error: Missing launch-app.mjs in ${SCRIPT_DIR}" >&2
  exit 1
fi

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Error: Node.js (>= 22.5) is required to run Citadel of Agents." >&2
  exit 1
fi

if ! "$NODE_BIN" -e '
  const [maj, min] = process.versions.node.split(".").map(Number);
  process.exit(maj > 22 || (maj === 22 && min >= 5) ? 0 : 1);
'; then
  echo "Error: Node.js >= 22.5 is required (found $("$NODE_BIN" -v))." >&2
  exit 1
fi

# Resolve ephemeral fnm multishell symlinks to their durable target binary
case "$NODE_BIN" in
  *fnm_multishells*)
    RESOLVED_NODE="$("$NODE_BIN" -p 'require("node:fs").realpathSync(process.execPath)' 2>/dev/null || true)"
    if [ -n "$RESOLVED_NODE" ] && [ -x "$RESOLVED_NODE" ]; then
      NODE_BIN="$RESOLVED_NODE"
    fi
    ;;
esac

if [ "$OS_NAME" = "Darwin" ]; then
  APP_DIR="${HOME}/Desktop/Citadel of Agents.app"
  mkdir -p "${APP_DIR}/Contents/MacOS" "${APP_DIR}/Contents/Resources"

  printf -v NODE_BIN_Q '%q' "$NODE_BIN"
  printf -v NODE_DIR_Q '%q' "$(dirname -- "$NODE_BIN")"
  printf -v LAUNCH_SCRIPT_Q '%q' "$LAUNCH_SCRIPT"

  cat > "${APP_DIR}/Contents/MacOS/citadel-launcher" <<EOF
#!/usr/bin/env bash
set -euo pipefail
NODE_BIN=${NODE_BIN_Q}
NODE_DIR=${NODE_DIR_Q}
LAUNCH_SCRIPT=${LAUNCH_SCRIPT_Q}
export PATH="\${NODE_DIR}:/opt/homebrew/bin:/usr/local/bin:\${PATH:-/usr/bin:/bin}"
if [ ! -x "\$NODE_BIN" ]; then
  NODE_BIN="\$(command -v node || true)"
fi
if [ -z "\$NODE_BIN" ]; then
  osascript -e 'display alert "Citadel of Agents" message "Node.js (>= 22.5) was not found. Install Node.js or re-run install-desktop.sh." as critical' >/dev/null 2>&1 || true
  exit 1
fi
exec "\$NODE_BIN" "\$LAUNCH_SCRIPT"
EOF
  chmod +x "${APP_DIR}/Contents/MacOS/citadel-launcher"

  # Build native macOS .icns from public/icon-512.png when sips + iconutil are available
  ICON_SRC="${SCRIPT_DIR}/public/icon-512.png"
  if [ -f "$ICON_SRC" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
    ICON_TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/citadel-icon.XXXXXX")"
    trap 'rm -rf "$ICON_TMP_ROOT"' EXIT
    ICONSET_TMP="${ICON_TMP_ROOT}/AppIcon.iconset"
    mkdir -p "$ICONSET_TMP"
    ICON_OK=1
    for sz in 16 32 128 256 512; do
      sips -z "$sz" "$sz" "$ICON_SRC" --out "${ICONSET_TMP}/icon_${sz}x${sz}.png" >/dev/null || ICON_OK=0
      dbl=$((sz * 2))
      if [ "$dbl" -le 512 ]; then
        sips -z "$dbl" "$dbl" "$ICON_SRC" --out "${ICONSET_TMP}/icon_${sz}x${sz}@2x.png" >/dev/null || ICON_OK=0
      fi
    done
    if [ "$ICON_OK" -eq 1 ]; then
      iconutil -c icns "$ICONSET_TMP" -o "${APP_DIR}/Contents/Resources/AppIcon.icns" || true
    fi
    rm -rf "$ICON_TMP_ROOT"
    trap - EXIT
  fi

  cat > "${APP_DIR}/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Citadel of Agents</string>
  <key>CFBundleDisplayName</key>
  <string>Citadel of Agents</string>
  <key>CFBundleIdentifier</key>
  <string>com.adamofmoore.citadelofagents</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleExecutable</key>
  <string>citadel-launcher</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSUIElement</key>
  <false/>
</dict>
</plist>
EOF

  echo "Created macOS Desktop App: ${APP_DIR}"
  echo "Double-click 'Citadel of Agents' on your Desktop (or drag it to /Applications)."
else
  # Freedesktop Desktop Entry Spec escaping (string values & double-quoted Exec arguments)
  desktop_escape_string() {
    "$NODE_BIN" -e '
      const s = process.argv[1];
      if (/[\r\n\0]/.test(s)) {
        console.error("Error: Path contains unsupported control characters.");
        process.exit(2);
      }
      process.stdout.write(s.replace(/\\/g, "\\\\"));
    ' -- "$1"
  }

  desktop_escape_exec_arg() {
    "$NODE_BIN" -e '
      const s = process.argv[1];
      if (/[\r\n\0]/.test(s)) {
        console.error("Error: Path contains unsupported control characters.");
        process.exit(2);
      }
      const map = {
        "\\": "\\\\\\\\",
        "\"": "\\\\\"",
        "$": "\\\\$",
        "`": "\\\\`",
        "%": "%%",
      };
      const esc = s.replace(/[\\"$`%]/g, (ch) => map[ch]);
      process.stdout.write("\"" + esc + "\"");
    ' -- "$1"
  }

  NODE_EXEC_ESC="$(desktop_escape_exec_arg "$NODE_BIN")"
  LAUNCH_EXEC_ESC="$(desktop_escape_exec_arg "$LAUNCH_SCRIPT")"
  ICON_ESC="$(desktop_escape_string "${SCRIPT_DIR}/public/icon-512.png")"
  PATH_ESC="$(desktop_escape_string "$SCRIPT_DIR")"

  DESKTOP_ENTRY="[Desktop Entry]
Type=Application
Name=Citadel of Agents
Comment=Local Rick & Morty AI Agent Orchestrator
Exec=${NODE_EXEC_ESC} ${LAUNCH_EXEC_ESC}
Path=${PATH_ESC}
Icon=${ICON_ESC}
Terminal=false
Categories=Development;Utility;
StartupWMClass=CitadelOfAgents
"
  APP_DIR="${XDG_DATA_HOME:-${HOME}/.local/share}/applications"
  mkdir -p "$APP_DIR"
  printf '%s' "$DESKTOP_ENTRY" > "${APP_DIR}/citadel-of-agents.desktop"
  chmod +x "${APP_DIR}/citadel-of-agents.desktop"
  echo "Installed application launcher: ${APP_DIR}/citadel-of-agents.desktop"

  DESKTOP_DIR="${HOME}/Desktop"
  if command -v xdg-user-dir >/dev/null 2>&1; then
    XDG_DESKTOP="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
    if [ -n "$XDG_DESKTOP" ] && [ -d "$XDG_DESKTOP" ]; then
      DESKTOP_DIR="$XDG_DESKTOP"
    fi
  fi

  if [ -d "$DESKTOP_DIR" ]; then
    printf '%s' "$DESKTOP_ENTRY" > "${DESKTOP_DIR}/citadel-of-agents.desktop"
    chmod +x "${DESKTOP_DIR}/citadel-of-agents.desktop"
    echo "Created Desktop shortcut: ${DESKTOP_DIR}/citadel-of-agents.desktop"
  fi
fi
