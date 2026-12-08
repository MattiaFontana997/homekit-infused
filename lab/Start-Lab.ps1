$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    docker info --format '{{.OSType}}'
    if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop first.' }
    $os = docker info --format '{{.OSType}}'
    if ($os -ne 'linux') { throw 'Switch Docker Desktop to Linux containers.' }
    New-Item -ItemType Directory -Force -Path './runtime' | Out-Null
    foreach ($file in @('configuration.yaml', 'dashboard.yaml', 'hki-user/views.yaml', 'www/hki-lab-card.js', 'custom_components/hki_lab/__init__.py', 'custom_components/hki_lab/manifest.json', 'custom_components/hki_lab/config_flow.py', 'custom_components/hki_lab/strings.json', 'custom_components/hki_lab/translations/en.json', 'custom_components/hki_lab/translations/it.json', 'themes/hki-air.yaml', 'themes/hki-obsidian.yaml', 'themes/hki-glass.yaml')) {
        $target = Join-Path './runtime' $file
        if (-not (Test-Path $target)) {
            New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
            Copy-Item (Join-Path './seed' $file) $target
        }
    }
    docker compose up -d
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed.' }
    Write-Host 'Open http://localhost:8124 after Home Assistant starts.'
} finally {
    Pop-Location
}
