param([switch]$VerifyOnly,[switch]$Fresh)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $runtime = Join-Path $PSScriptRoot $(if ($Fresh) { 'isolated-fresh' } else { 'isolated-r36' })
    $compose = if ($Fresh) { 'compose.fresh-install.yaml' } else { 'compose.beta-install.yaml' }
    $port = if ($Fresh) { 8126 } else { 8125 }
    $package = Join-Path $PSScriptRoot 'dist/hki-lab-marketplace'
    $mapping = Get-Content -Raw -LiteralPath './package-files.json' | ConvertFrom-Json
    $javascript = Get-Content -Raw -LiteralPath './seed/www/hki-lab-card.js'
    if ($javascript -notmatch 'static resourceRevision\s*=\s*(\d+)') { throw 'JavaScript resource revision missing.' }
    $revision = [int]$Matches[1]
    function Get-PackageHash([string]$file) {
        if (-not [IO.Path]::IsPathRooted($file)) { $file = Join-Path $PSScriptRoot $file }
        $stream = [IO.File]::OpenRead([IO.Path]::GetFullPath($file))
        $algorithm = [Security.Cryptography.SHA256]::Create()
        try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
        finally { $stream.Dispose(); $algorithm.Dispose() }
    }
    $hashes = [ordered]@{}
    foreach ($entry in $mapping.PSObject.Properties) {
        foreach ($relative in @($entry.Name, [string]$entry.Value)) {
            if ([IO.Path]::IsPathRooted($relative) -or ($relative -split '[/\\]') -contains '..') { throw 'Unsafe package path.' }
        }
        $hashes[$entry.Name] = Get-PackageHash (Join-Path './seed' $entry.Value)
    }
    $expected = [ordered]@{ schema = 1; resourceRevision = $revision; files = $hashes }
    function Assert-Tree([string]$directory, [string]$manifestName) {
        $manifest = Get-Content -Raw -LiteralPath (Join-Path $directory $manifestName) | ConvertFrom-Json
        if ($manifest.schema -ne 1 -or $manifest.resourceRevision -ne $revision -or @($manifest.files.PSObject.Properties).Count -ne $hashes.Count) { throw 'Package manifest is stale.' }
        foreach ($name in $hashes.Keys) {
            if ((Get-PackageHash (Join-Path './seed' $mapping.$name)) -ne $hashes[$name]) { throw 'Sources changed during update; rerun the installer.' }
            if ($manifest.files.$name -ne $hashes[$name]) { throw "Manifest differs from current source: $name" }
            $actual = Get-PackageHash (Join-Path $directory $name)
            if ($actual -ne $hashes[$name]) { throw "Installed/package file differs from source: $name" }
        }
    }
    if ($VerifyOnly) {
        Assert-Tree $runtime 'hki-lab-package.json'
        Write-Output "Verified installed package: $($hashes.Count) source files, resource revision $revision."
        return
    }
    # Build from current sources every time; no Python installation or network needed.
    $dist = Join-Path $PSScriptRoot 'dist'
    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    docker run --rm --pull never --network none --entrypoint python `
        --mount "type=bind,source=$PSScriptRoot/seed,target=/build/seed,readonly" `
        --mount "type=bind,source=$PSScriptRoot/Build-Marketplace.py,target=/build/Build-Marketplace.py,readonly" `
        --mount "type=bind,source=$PSScriptRoot/package-files.json,target=/build/package-files.json,readonly" `
        --mount "type=bind,source=$dist,target=/build/dist" `
        ghcr.io/home-assistant/home-assistant:2026.12.0 /build/Build-Marketplace.py
    if ($LASTEXITCODE -ne 0) { throw 'Package build failed; installed data untouched.' }
    Assert-Tree $package 'package-manifest.json'
    if (-not (Test-Path -LiteralPath "$runtime/configuration.yaml")) {
        New-Item -ItemType Directory -Force -Path "$runtime/themes" | Out-Null
        $initialConfig = @'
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
'@
        if ($Fresh) {
            # Simulate default HA storage-mode configuration; no HKI YAML or theme include.
            $initialConfig = "# Fresh isolated HA installation test; simulated devices only.`ndefault_config:`ndemo:`nhomeassistant:`n  name: HKI Fresh Install`n  time_zone: Europe/Rome`n"
        }
        $initialConfig | Set-Content -LiteralPath "$runtime/configuration.yaml" -Encoding UTF8
        if (-not $Fresh) { Copy-Item ./seed/themes/hki-*.yaml "$runtime/themes/" }
    }
    $backup = Join-Path $runtime ('lab-backup/install-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '-' + [guid]::NewGuid().ToString('N'))
    $changed = @()
    foreach ($name in $hashes.Keys) {
        $target = Join-Path $runtime $name
        if (-not (Test-Path -LiteralPath $target) -or (Get-PackageHash $target) -ne $hashes[$name]) { $changed += $name }
    }
    $managed = @($changed) + @('hki-lab-package.json')
    $existed = @{}
    foreach ($name in $managed) {
        $target = Join-Path $runtime $name
        $existed[$name] = Test-Path -LiteralPath $target
        if ($existed[$name]) {
            $saved = Join-Path $backup $name
            New-Item -ItemType Directory -Force -Path (Split-Path $saved) | Out-Null
            Copy-Item -LiteralPath $target -Destination $saved
        }
    }
    $restartAttempted = $false
    try {
        # Only the explicit package inventory is updated. Never copy .storage,
        # configuration.yaml, dashboards, credentials, or the Recorder database.
        foreach ($name in $changed) {
            $target = Join-Path $runtime $name
            New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
            Copy-Item -LiteralPath (Join-Path $package $name) -Destination $target -Force
        }
        $expected | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $runtime 'hki-lab-package.json') -Encoding UTF8
        Assert-Tree $runtime 'hki-lab-package.json'
        docker compose -f $compose up -d --pull never
        if ($LASTEXITCODE -ne 0) { throw 'Isolated installation lab failed to start.' }
        if ($changed.Count) {
            docker compose -f $compose exec -T homeassistant python -m homeassistant --script check_config --config /config
            if ($LASTEXITCODE -ne 0) { throw 'HA configuration validation failed.' }
            $restartAttempted = $true
            docker compose -f $compose restart homeassistant
            if ($LASTEXITCODE -ne 0) { throw 'Isolated instance restart failed.' }
        }
        Assert-Tree $runtime 'hki-lab-package.json'
    } catch {
        $failure = $_
        foreach ($name in $managed) {
            $target = Join-Path $runtime $name
            if ($existed[$name]) { Copy-Item -LiteralPath (Join-Path $backup $name) -Destination $target -Force }
            elseif (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target }
        }
        if ($restartAttempted) {
            docker compose -f $compose restart homeassistant
            if ($LASTEXITCODE -ne 0) { Write-Warning 'Previous files restored; restart the isolated instance manually.' }
        }
        throw $failure
    }
    Write-Output "Isolated lab: http://localhost:$port; updated files: $($changed.Count); resource /hki_lab/static/hki-lab-card.js?v=$revision"
    Write-Output 'Existing accounts, configuration and databases preserved. On first install, onboard manually.'
} finally { Pop-Location }
