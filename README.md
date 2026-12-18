# Citadel of Agents

> A local 2.5D Rick & Morty orchestrator dashboard that brings your live **Gemini (Antigravity)**, **Codex**, and **Claude Code** agents, subagents (Mr. Meeseeks), tool calls, and mission checklists into one interactive Citadel floorplan.

![Citadel of Agents — Full Multiverse Floorplan and Live Roster](docs/screenshots/citadel-overview.png)

---

## Highlights

- **Multi-Provider Live Discovery** — Tracks active and recent idle agents across **Gemini (Antigravity)**, **Codex** (`~/.codex/state_5.sqlite` & `thread_history_1.sqlite`), and **Claude Code** (`~/.claude/projects/`), all streamed in real time over Server-Sent Events (SSE).
- **Interactive 2.5D Citadel Floorplan** — Agents automatically portal and walk between **7 themed rooms** based on their live tool calls:
  - **Rick's Garage Lab** — File edits & code authoring (`edit_file`, `write_file`, `apply_patch`)
  - **Citadel War Room** — Planning, checklists, & strategy (`update_steps`, `update_focus`, `update_plan`)
  - **Microverse Archives** — Reading files, searching codebases, & web research (`read_file`, `grep`, `search_web`)
  - **Terminal Bunker** — Shell commands, builds, & test runs (`run_command`, `bash`, `exec_command`)
  - **Portal Nexus** — Subagent orchestration & Meeseeks swarms (`invoke_subagent`, `swarm`, `spawn_agent`)
  - **Blips & Chitz Lounge** — Idle & completed sessions hanging out by the arcade cabinets
  - **Anatomy Park Quarantine** — Error states & cancelling runs
- **1:1 Rick & Morty Cel-Animation Cast & Props** — Custom illustrated transparent WebP sprites for 14 iconic characters (Rick C-137, Morty Prime, Summer Smith, Pickle Rick in Solenya Rat-Suit mode, President Morty with Gold Portal Gun, Birdperson, Mr. Poopybutthole, Tiny Rick, Space Beth, Squanchy, Doofus Rick, Jerry Smith, Happy & Stressed Mr. Meeseeks, and Butter Bot) plus Rick's Space Cruiser, Meeseeks Box, Plumbus, Microverse Car Battery, and ROY Arcade Cabinet.
- **Live Subagent Tethers & Portrait Avatars** — Glowing cyan energy tethers connect active subagents (Mr. Meeseeks & Butter Bot) to their parent orchestrator, while face-cropped character portraits populate the Roster, Portal Scanner, and interactive **Cast** gallery modal.
- **Portal Scanner & Mission Checklists** — Inspect live focus text, transcript step counts, recent token usage, active task checklists, spawned subagents, and recent tool activity from the collapsible side panel.
- **Safe Idle Session Cleanup** — Archive/dismiss or permanently delete idle sessions across Gemini, Codex, and Claude (with live active-state guards so running agents can never be accidentally terminated).
- **Portal Gun Dispatch** — Launch new Antigravity conversations directly from the HUD without leaving the Citadel floorplan (shown automatically when connected to Antigravity `ConversationService`).
- **Standalone Desktop App & Browser Modes** — Run as a chromeless native Desktop app (with custom portal icon on Windows, macOS, and Linux, or via browser PWA install) while staying open at `http://127.0.0.1:4242` in any regular browser tab.
- **Built-In Safe Auto-Updater** — Automatically fast-forwards clean git checkouts on Desktop app launch and polls `origin/main` in the background with a one-click **Update & Restart** pill in the HUD (never overwrites uncommitted local edits or diverged branches).
- **Zero External Dependencies** — Pure Node.js (`>= 22.5`, built-in `http`, `fs`, `node:sqlite`) and vanilla HTML5 Canvas 2D + Web Audio synth SFX.

---

## Screenshots

### Portal Scanner & Live Mission Inspector
Click any character on the map or in the Roster to lock the camera and inspect their live focus, step checklist, spawned subagents, and recent tool activity.

![Portal Scanner Inspector](docs/screenshots/citadel-scanner.png)

### Zoomed Room View — Rick's Garage Lab & War Room
Pan and zoom freely across the Citadel, click room headers or use the bottom-left room switcher to jump to any wing, and click interactive props like the **Meeseeks Box** or **Space Cruiser**.

![Rick's Garage Lab Close-Up](docs/screenshots/citadel-garage.png)

### Multiverse Cast Lineup
Click **Cast** in the top bar to inspect all 15 character sprites side-by-side (including both happy and stressed *"Existence is pain!"* Mr. Meeseeks).

![Multiverse Cast Lineup](docs/screenshots/citadel-cast-modal.png)

---

## Quick Start

Requires **Node.js 22.5+** (Node 24 recommended for built-in `node:sqlite`). No `npm install` needed.

### Windows (PowerShell)
```powershell
.\start.ps1
# Or specify a custom port:
.\start.ps1 -Port 4343
```

### macOS / Linux
```bash
./start.sh
# Or directly with Node:
npm start
```

Then open **http://127.0.0.1:4242** in your browser.

### Standalone Desktop App (Seamless Titlebar)

Want to launch Citadel directly from your Desktop in a clean native app window where Windows (`— ☐ ✕`) and macOS traffic-light buttons blend seamlessly into the dark top HUD—with native Apple Silicon support, single-instance Dock/taskbar focus, and our custom green portal icon—while still keeping `http://127.0.0.1:4242` open to any normal browser tab?

```powershell
# Windows — installs lightweight Electron shell & creates Desktop + Start Menu shortcuts:
.\install-desktop.ps1

# Or launch the standalone window directly:
npm run app
```

```bash
# macOS (creates native arm64/x64 ~/Desktop/Citadel of Agents.app) / Linux (.desktop shortcut):
./install-desktop.sh
```

> **Browser-Only / Zero-Install Mode:** `npm start` runs purely on Node built-ins with zero `npm install` required. If you run `npm run app` without installing Electron (or set `CITADEL_APP_SHELL=chrome`), the launcher automatically falls back to Chrome/Edge `--app` mode. Browser-installed PWAs also support Window Controls Overlay (`display_override: ["window-controls-overlay"]`).

> **Preview Mode:** Open `http://127.0.0.1:4242/?demo=1` to preview the Citadel with simulated multi-provider agents, portals, and Meeseeks subagents without touching any local sessions.

---

## Configuration

All environment variables are optional and default to standard local paths:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CITADEL_HOST` | `127.0.0.1` | Loopback bind address (`127.0.0.1`, `localhost`, or `::1` only) |
| `CITADEL_PORT` | `4242` | Local HTTP server port |
| `CITADEL_IDLE_HOURS` | `12` | Window (1–168 hours) to keep recent idle agents visible |
| `ANTIGRAVITY_BRAIN_DIR` | `~/.gemini/antigravity/brain` | Local Antigravity transcript directory |
| `ANTIGRAVITY_LS_ADDRESS` | *(unset)* | Optional local Antigravity Language Server address for RPC actions |
| `ANTIGRAVITY_CSRF_TOKEN` | *(unset)* | Optional CSRF token paired with `ANTIGRAVITY_LS_ADDRESS` |
| `CITADEL_CODEX_DIR` | `~/.codex` | Local Codex state/history SQLite directory |
| `CITADEL_CLAUDE_DIR` | `~/.claude` | Local Claude Code sessions directory |
| `CITADEL_STATE_FILE` | `~/.citadel-agents-state.json` | Local persistence file for dismissed/archived agent state |
| `CITADEL_AUTO_UPDATE` | `1` | Set to `0` to disable background update checks & startup auto-update |
| `CITADEL_UPDATE_CHECK_MIN` | `30` | Interval in minutes (5–1440) between background update checks |
| `CITADEL_APP_SHELL` | *(auto)* | Set to `chrome` to force Chrome/Edge `--app` fallback instead of Electron |

---

## Keyboard Shortcuts & Controls

| Input | Action |
| --- | --- |
| **Drag canvas / Scroll wheel** | Pan and zoom the Citadel floorplan |
| **Click character** | Select agent and open Portal Scanner |
| **Click room header** | Smoothly zoom camera to that room |
| **Click Meeseeks Box** | Toggle Meeseeks subagent filter |
| **Click Space Cruiser** | Engage plasma drive boost |
| `Space` | Fit full Citadel map to viewport |
| `N` | Open Portal Gun Dispatch modal *(when Antigravity RPC is connected)* |
| `M` | Toggle Web Audio synth SFX |
| `Esc` | Close active modal |

---

## Project Structure

```text
citadelofagents/
├── server.mjs           # Local HTTP/SSE server & Antigravity RPC/transcript scanner
├── providers.mjs        # Multi-provider discovery & lifecycle actions (Codex, Claude)
├── codex.mjs            # Read-only SQLite live turn telemetry for Codex
├── updater.mjs          # Zero-dependency safe git auto-updater (fast-forward only)
├── codex.test.mjs       # Unit tests for Codex live turn detection
├── providers.test.mjs   # Unit tests for multi-provider discovery & cleanup guards
├── updater.test.mjs     # Unit tests for git update checks, safety guards, & fast-forward apply
├── start.ps1            # Windows PowerShell launcher
├── start.sh             # macOS/Linux launcher
├── launch-app.mjs       # Desktop app launcher (Electron seamless shell + Chrome --app fallback)
├── launch-app.test.mjs  # Unit tests for macOS/Windows launcher, arm64 checks, & Electron shell
├── launch-app.vbs       # Windowless Windows shortcut wrapper
├── install-desktop.ps1  # Windows Desktop & Start Menu icon installer
├── install-desktop.sh   # macOS .app / Linux .desktop icon installer
├── desktop/
│   ├── main.mjs         # Lightweight Electron window host (seamless Windows/macOS titlebar)
│   └── preload.cjs      # Sandboxed preload bridge (platform & fullscreen state only)
└── public/
    ├── index.html       # HUD layout, modals, and canvas stage
    ├── styles.css       # Dark-mode Citadel theme & responsive inspector drawer
    ├── app.js           # SSE client, Roster/Scanner/Feed UI, & Cast modal
    ├── world.js         # 2.5D floorplan renderer, pathfinding, camera, & VFX
    ├── sprites.js       # 1:1 cel-animation sprite loader, portals, & portrait avatars
    ├── sprites/         # 20 transparent WebP character & hero prop sprites
    ├── favicon.{svg,ico}# Swirling green portal favicon & multi-res desktop icon
    ├── icon-*.png       # 192px & 512px app icons (PWA / macOS / Linux)
    ├── manifest.webmanifest # Web App Manifest for browser "Install app" support
    ├── roster.mjs       # Shared roster merge/sorting logic
    └── sfx.js           # Procedural Web Audio synthesizer (portals, Meeseeks pops)
```

---

## Running Tests

```bash
npm test
# or directly:
node --test codex.test.mjs providers.test.mjs updater.test.mjs
```

---

## Security & Privacy

- **Loopback-only by design:** The server refuses non-loopback bind addresses and checks `Host`, `Origin`, `Referer`, and `Sec-Fetch-Site` on mutating `POST` requests.
- **Read-only telemetry:** Codex SQLite inspection opens databases read-only without reading prompt bodies, and screenshots in this repository are captured solely from `?demo=1` preview mode.
- **No external runtime dependencies:** Zero third-party packages to audit or update.

---

## License

MIT — see [LICENSE](LICENSE).
