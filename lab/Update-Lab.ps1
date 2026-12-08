$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path './runtime/configuration.yaml')) { throw 'Start the lab first with Start-Lab.ps1.' }
    $backup = './runtime/lab-backup/' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
    $files = @('configuration.yaml','dashboard.yaml','hki-user/views.yaml','www/hki-lab-card.js', 'custom_components/hki_lab/__init__.py', 'custom_components/hki_lab/manifest.json', 'custom_components/hki_lab/config_flow.py', 'custom_components/hki_lab/strings.json', 'custom_components/hki_lab/translations/en.json', 'custom_components/hki_lab/translations/it.json', 'themes/hki-air.yaml', 'themes/hki-obsidian.yaml', 'themes/hki-glass.yaml')
    foreach ($file in $files) {
        $target = Join-Path './runtime' $file
        if (Test-Path $target) {
            $saved = Join-Path $backup $file
            New-Item -ItemType Directory -Force -Path (Split-Path $saved) | Out-Null
            Copy-Item $target $saved
        }
        New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
        Copy-Item (Join-Path './seed' $file) $target -Force
    }
    docker compose exec -T homeassistant python -m homeassistant --script check_config --config /config
    if ($LASTEXITCODE -ne 0) {
        foreach ($file in $files) {
            $saved = Join-Path $backup $file
            $target = Join-Path './runtime' $file
            if (Test-Path $saved) { Copy-Item $saved $target -Force }
            elseif (Test-Path $target) { Remove-Item $target }
        }
        throw 'Configuration check failed. Previous files restored.'
    }
    docker compose restart homeassistant
    if ($LASTEXITCODE -ne 0) { throw 'Container restart failed.' }
    Write-Host 'Open http://localhost:8124/hki-lab/home and press Ctrl+F5.'
} finally {
    Pop-Location
}
