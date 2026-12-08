$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $runtime = './isolated-r36'
    if (-not (Test-Path -LiteralPath "$runtime/configuration.yaml")) {
        New-Item -ItemType Directory -Force -Path "$runtime/themes" | Out-Null
        @'
# Separate disposable installation lab. No existing instance configuration is copied.
default_config:
demo:
homeassistant:
  name: HKI Beta Install R36
  time_zone: Europe/Rome
frontend:
  themes: !include_dir_merge_named themes
input_number:
  lab_temperature:
    name: Temperatura collaudo
    min: 10
    max: 35
    step: 0.5
input_boolean:
  lab_fixture:
    name: Dispositivo collaudo
'@ | Set-Content -LiteralPath "$runtime/configuration.yaml" -Encoding UTF8
        Copy-Item ./seed/themes/hki-*.yaml "$runtime/themes/"
    }
    $component = "$runtime/custom_components/hki_lab"
    if (-not (Test-Path -LiteralPath "$component/manifest.json")) {
        New-Item -ItemType Directory -Force -Path $component | Out-Null
        Copy-Item ./dist/hki-lab-marketplace/custom_components/hki_lab/* $component -Recurse
    }
    docker compose -f compose.beta-install.yaml up -d --pull never
    if ($LASTEXITCODE -ne 0) { throw 'Isolated installation lab failed to start.' }
    Write-Output 'Isolated lab: http://localhost:8125 (manual onboarding required).'
} finally { Pop-Location }
