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
  rm -rf "${APP_DIR}/Contents/_CodeSignature"

  SYSCTL_BIN="/usr/sbin/sysctl"
  if [ ! -x "$SYSCTL_BIN" ]; then
    SYSCTL_BIN="$(command -v sysctl || true)"
  fi
  HOST_ARCH="$(uname -m)"
  if [ "$HOST_ARCH" = "x86_64" ] && [ -n "$SYSCTL_BIN" ] && [ "$("$SYSCTL_BIN" -in sysctl.proc_translated 2>/dev/null || echo 0)" = "1" ]; then
    HOST_ARCH="arm64"
  fi
  if [ "$HOST_ARCH" = "arm64" ]; then
    SECONDARY_ARCH="x86_64"
    ELECTRON_TARGET_ARCH="arm64"
  else
    HOST_ARCH="x86_64"
    SECONDARY_ARCH="arm64"
    ELECTRON_TARGET_ARCH="x64"
  fi

  # Ensure lightweight native Electron desktop shell is installed with matching Apple Silicon/Intel arch
  ELECTRON_MAC_BIN="${SCRIPT_DIR}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
  NEED_ELECTRON_INSTALL=0
  if [ ! -x "$ELECTRON_MAC_BIN" ]; then
    NEED_ELECTRON_INSTALL=1
  elif [ "$HOST_ARCH" = "arm64" ] && ! (cd "$SCRIPT_DIR" && "$NODE_BIN" --input-type=module -e '
    import { hasMacArm64Slice } from "./launch-app.mjs";
    process.exit(hasMacArm64Slice(process.argv[1]) ? 0 : 1);
  ' -- "$ELECTRON_MAC_BIN") 2>/dev/null; then
    echo "Detected non-arm64 Electron binary on Apple Silicon; reinstalling native arm64 shell..."
    rm -rf "${SCRIPT_DIR}/node_modules/electron/dist" "${SCRIPT_DIR}/node_modules/electron/path.txt"
    NEED_ELECTRON_INSTALL=1
  fi

  if [ "$NEED_ELECTRON_INSTALL" -eq 1 ]; then
    NPM_BIN="$(dirname -- "$NODE_BIN")/npm"
    if [ ! -x "$NPM_BIN" ]; then
      NPM_BIN="$(command -v npm || true)"
    fi
    ELECTRON_INSTALLER="${SCRIPT_DIR}/node_modules/electron/install.js"
    if [ -n "$NPM_BIN" ]; then
      echo "Installing lightweight native ${HOST_ARCH} Electron desktop shell for seamless window controls..."
      if [ ! -f "$ELECTRON_INSTALLER" ]; then
        (cd "$SCRIPT_DIR" && ELECTRON_INSTALL_ARCH="$ELECTRON_TARGET_ARCH" "$NPM_BIN" install --no-audit --no-fund) || true
      fi
      if [ -f "$ELECTRON_INSTALLER" ] && [ ! -x "$ELECTRON_MAC_BIN" ]; then
        (cd "$SCRIPT_DIR" && ELECTRON_INSTALL_ARCH="$ELECTRON_TARGET_ARCH" "$NODE_BIN" "$ELECTRON_INSTALLER") || true
      fi
      if [ ! -x "$ELECTRON_MAC_BIN" ]; then
        echo "Warning: Electron install did not complete; desktop app will fall back to Chrome --app mode." >&2
      fi
    else
      echo "Warning: npm not found; desktop app will use Chrome --app fallback mode." >&2
    fi
  fi

  printf -v NODE_BIN_Q '%q' "$NODE_BIN"
  printf -v NODE_DIR_Q '%q' "$(dirname -- "$NODE_BIN")"
  printf -v LAUNCH_SCRIPT_Q '%q' "$LAUNCH_SCRIPT"

  write_launcher_script() {
    local target="$1"
    cat > "$target" <<EOF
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
    chmod +x "$target"
  }

  # Compile a native Mach-O launcher binary when Xcode Command Line Tools are installed.
  # A bare shell-script CFBundleExecutable causes LaunchServices on Apple Silicon to
  # inherit x86_64/Rosetta preference into universal child apps like Google Chrome.
  NATIVE_STUB_BUILT=0
  CLANG_CMD=()
  if xcode-select -p >/dev/null 2>&1; then
    if command -v xcrun >/dev/null 2>&1; then
      CLANG_CMD=(xcrun clang)
    elif [ -x /usr/bin/clang ]; then
      CLANG_CMD=(/usr/bin/clang)
    fi
  fi

  if [ "${#CLANG_CMD[@]}" -gt 0 ]; then
    LAUNCHER_TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/citadel-launcher.XXXXXX")"
    trap 'rm -rf "$LAUNCHER_TMP_ROOT"' EXIT
    trap 'rm -rf "$LAUNCHER_TMP_ROOT"; exit 130' INT
    trap 'rm -rf "$LAUNCHER_TMP_ROOT"; exit 143' TERM
    cat > "${LAUNCHER_TMP_ROOT}/launcher.c" <<'EOF'
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(void) {
  uint32_t size = PATH_MAX;
  char raw_path[PATH_MAX];
  if (_NSGetExecutablePath(raw_path, &size) != 0) {
    return 1;
  }
  char exe_path[PATH_MAX];
  if (!realpath(raw_path, exe_path)) {
    return 1;
  }
  char *slash = strrchr(exe_path, '/');
  if (!slash) return 1;
  *slash = '\0';
  slash = strrchr(exe_path, '/');
  if (!slash) return 1;
  *slash = '\0';
  char script_path[PATH_MAX];
  int n = snprintf(script_path, sizeof(script_path), "%s/Resources/citadel-launcher.sh", exe_path);
  if (n <= 0 || (size_t)n >= sizeof(script_path)) {
    return 1;
  }
  char *argv[] = { "/bin/bash", script_path, NULL };
  execv("/bin/bash", argv);
  return 127;
}
EOF
    if "${CLANG_CMD[@]}" -O2 -arch "$HOST_ARCH" -o "${LAUNCHER_TMP_ROOT}/citadel-launcher" "${LAUNCHER_TMP_ROOT}/launcher.c" 2>/dev/null; then
      write_launcher_script "${APP_DIR}/Contents/Resources/citadel-launcher.sh"
      mv -f "${LAUNCHER_TMP_ROOT}/citadel-launcher" "${APP_DIR}/Contents/MacOS/citadel-launcher"
      chmod +x "${APP_DIR}/Contents/MacOS/citadel-launcher"
      NATIVE_STUB_BUILT=1
    fi
    rm -rf "$LAUNCHER_TMP_ROOT"
    trap - EXIT INT TERM
  fi

  if [ "$NATIVE_STUB_BUILT" -eq 0 ]; then
    rm -f "${APP_DIR}/Contents/Resources/citadel-launcher.sh"
    write_launcher_script "${APP_DIR}/Contents/MacOS/citadel-launcher"
  fi

  # Build native macOS .icns from public/icon-512.png when sips + iconutil are available
  ICON_SRC="${SCRIPT_DIR}/public/icon-512.png"
  if [ -f "$ICON_SRC" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
    ICON_TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/citadel-icon.XXXXXX")"
    trap 'rm -rf "$ICON_TMP_ROOT"' EXIT
    trap 'rm -rf "$ICON_TMP_ROOT"; exit 130' INT
    trap 'rm -rf "$ICON_TMP_ROOT"; exit 143' TERM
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
    trap - EXIT INT TERM
  fi

  cat > "${APP_DIR}/Contents/Info.plist" <<EOF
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
  <key>LSArchitecturePriority</key>
  <array>
    <string>${HOST_ARCH}</string>
    <string>${SECONDARY_ARCH}</string>
  </array>
  <key>LSUIElement</key>
  <false/>
</dict>
</plist>
EOF

  if [ "$NATIVE_STUB_BUILT" -eq 1 ] && command -v codesign >/dev/null 2>&1; then
    codesign --force --sign - "${APP_DIR}" >/dev/null 2>&1 || true
  fi

  touch "${APP_DIR}"
  LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
  if [ -x "$LSREGISTER" ]; then
    "$LSREGISTER" -f "${APP_DIR}" >/dev/null 2>&1 || true
  fi

  echo "Created macOS Desktop App (${HOST_ARCH}): ${APP_DIR}"
  echo "Double-click 'Citadel of Agents' on your Desktop (or drag it to /Applications)."
  if [ -d "/Applications/Citadel of Agents.app" ]; then
    echo "Note: Found an existing /Applications/Citadel of Agents.app — drag the updated Desktop app into /Applications (and re-pin to Dock if needed) to replace the old launcher."
  fi
else
  # Ensure lightweight Electron desktop shell is installed on Linux when npm is available
  ELECTRON_LINUX_BIN="${SCRIPT_DIR}/node_modules/electron/dist/electron"
  ELECTRON_INSTALLER="${SCRIPT_DIR}/node_modules/electron/install.js"
  if [ ! -x "$ELECTRON_LINUX_BIN" ]; then
    NPM_BIN="$(dirname -- "$NODE_BIN")/npm"
    if [ ! -x "$NPM_BIN" ]; then
      NPM_BIN="$(command -v npm || true)"
    fi
    if [ -n "$NPM_BIN" ]; then
      echo "Installing lightweight Electron desktop shell for seamless window controls..."
      if [ ! -f "$ELECTRON_INSTALLER" ]; then
        (cd "$SCRIPT_DIR" && "$NPM_BIN" install --no-audit --no-fund) || true
      fi
      if [ -f "$ELECTRON_INSTALLER" ] && [ ! -x "$ELECTRON_LINUX_BIN" ]; then
        (cd "$SCRIPT_DIR" && "$NODE_BIN" "$ELECTRON_INSTALLER") || true
      fi
      if [ ! -x "$ELECTRON_LINUX_BIN" ]; then
        echo "Warning: Electron install did not complete; desktop app will fall back to Chrome --app mode." >&2
      fi
    fi
  fi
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
