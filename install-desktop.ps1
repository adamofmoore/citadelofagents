# Install "Citadel of Agents" desktop app shortcut (Desktop + Start Menu) with custom portal icon
param(
  [switch]$NoStartMenu
)

$ErrorActionPreference = "Stop"

$nodeCmd = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
}
if (-not $nodeCmd) {
  Write-Error "Node.js (>= 22.5) is required to run Citadel of Agents."
  exit 1
}

$nodeVersionRaw = (& $nodeCmd.Source -v 2>$null | Out-String).Trim()
if ($nodeVersionRaw -match '^v(\d+)\.(\d+)') {
  $nodeMajor = [int]$Matches[1]
  $nodeMinor = [int]$Matches[2]
  if ($nodeMajor -lt 22 -or ($nodeMajor -eq 22 -and $nodeMinor -lt 5)) {
    Write-Error "Node.js >= 22.5 is required (found $nodeVersionRaw)."
    exit 1
  }
}

$repoRoot = $PSScriptRoot
$vbsPath = Join-Path $repoRoot "launch-app.vbs"
$launchPath = Join-Path $repoRoot "launch-app.mjs"
$iconPath = Join-Path $repoRoot "public\favicon.ico"

if (-not (Test-Path -LiteralPath $vbsPath)) {
  Write-Error "Missing launch-app.vbs in $repoRoot"
  exit 1
}
if (-not (Test-Path -LiteralPath $launchPath)) {
  Write-Error "Missing launch-app.mjs in $repoRoot"
  exit 1
}
if (-not (Test-Path -LiteralPath $iconPath)) {
  Write-Error "Missing public\favicon.ico in $repoRoot"
  exit 1
}

# Install lightweight Electron shell if not already present (for seamless integrated titlebar)
$electronExe = Join-Path $repoRoot "node_modules\electron\dist\electron.exe"
$electronInstaller = Join-Path $repoRoot "node_modules\electron\install.js"
if (-not (Test-Path -LiteralPath $electronExe)) {
  $npmCmd = Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue
  if (-not $npmCmd) {
    $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
  }
  if ($npmCmd) {
    Write-Host "Installing lightweight Electron desktop shell for seamless window controls..." -ForegroundColor Cyan
    Push-Location $repoRoot
    $prevEap = $ErrorActionPreference
    try {
      $ErrorActionPreference = "Continue"
      if (-not (Test-Path -LiteralPath $electronInstaller)) {
        & $npmCmd.Source install --no-audit --no-fund
      }
      if ((Test-Path -LiteralPath $electronInstaller) -and (-not (Test-Path -LiteralPath $electronExe))) {
        & $nodeCmd.Source $electronInstaller
      }
      if (-not (Test-Path -LiteralPath $electronExe)) {
        Write-Warning "Electron binary install did not complete; desktop app will fall back to Chrome/Edge --app mode."
      }
    } catch {
      Write-Warning "Electron install encountered an error ($($_.Exception.Message)); desktop app will fall back to Chrome/Edge --app mode."
    } finally {
      $ErrorActionPreference = $prevEap
      Pop-Location
    }
  } else {
    Write-Warning "npm not found; desktop app will use Chrome/Edge --app fallback mode."
  }
}

$winDir = if ($env:WINDIR) { $env:WINDIR } else { $env:SystemRoot }
$wscriptPath = Join-Path $winDir "System32\wscript.exe"
if (-not (Test-Path -LiteralPath $wscriptPath)) {
  Write-Error "Could not locate wscript.exe at $wscriptPath"
  exit 1
}

# Pass resolved node.exe as fallback for windowless launch unless it lives in an ephemeral shell dir
$stableNodeExe = $null
if ($nodeCmd.Source -and ($nodeCmd.Source -match '(?i)\\node\.exe$')) {
  $tempRoot = [IO.Path]::GetTempPath()
  $isEphemeral = ($nodeCmd.Source -match '(?i)fnm_multishells') -or ($tempRoot -and $nodeCmd.Source.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase))
  if (-not $isEphemeral -and (Test-Path -LiteralPath $nodeCmd.Source)) {
    $stableNodeExe = $nodeCmd.Source
  }
}

$shortcutArgs = if ($stableNodeExe) {
  "//B //NoLogo `"$vbsPath`" `"$stableNodeExe`""
} else {
  "//B //NoLogo `"$vbsPath`""
}

$wsh = New-Object -ComObject WScript.Shell

function New-CitadelShortcut([string]$shortcutPath) {
  $sc = $wsh.CreateShortcut($shortcutPath)
  $sc.TargetPath = $wscriptPath
  $sc.Arguments = $shortcutArgs
  $sc.WorkingDirectory = $repoRoot
  $sc.IconLocation = "$iconPath,0"
  $sc.Description = "Citadel of Agents - Local Rick & Morty AI Agent Orchestrator"
  $sc.Save()
}

$desktopDir = [Environment]::GetFolderPath("Desktop")
if (-not $desktopDir -or -not (Test-Path -LiteralPath $desktopDir)) {
  Write-Error "Could not locate Windows Desktop directory."
  exit 1
}
$desktopShortcut = Join-Path $desktopDir "Citadel of Agents.lnk"
New-CitadelShortcut $desktopShortcut
Write-Host "Created Desktop app shortcut: $desktopShortcut" -ForegroundColor Green

if (-not $NoStartMenu) {
  $programsDir = [Environment]::GetFolderPath("Programs")
  if ($programsDir -and (Test-Path -LiteralPath $programsDir)) {
    $startPrograms = Join-Path $programsDir "Citadel of Agents.lnk"
    New-CitadelShortcut $startPrograms
    Write-Host "Created Start Menu shortcut:  $startPrograms" -ForegroundColor Green
  } else {
    Write-Warning "Skipped Start Menu shortcut: Start Menu Programs folder not found."
  }
}

Write-Host "Done! Double-click 'Citadel of Agents' on your Desktop to open the standalone app." -ForegroundColor Cyan
