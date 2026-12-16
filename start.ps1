# Launch the Citadel of Agents local orchestrator server
param(
  [ValidateRange(1, 65535)]
  [int]$Port = 4242
)
$env:CITADEL_HOST = "127.0.0.1"
$env:CITADEL_PORT = $Port
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js is required to run Citadel of Agents."
  exit 1
}
Write-Host "Opening portal to Citadel of Agents on http://127.0.0.1:$Port ..." -ForegroundColor Green
node "$PSScriptRoot\server.mjs"
