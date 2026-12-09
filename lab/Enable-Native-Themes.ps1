# Explicit opt-in for the isolated fresh-install lab on port 8126.
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $compose = 'compose.fresh-install.yaml'
    $config = Join-Path $PSScriptRoot 'isolated-fresh/configuration.yaml'
    if (-not (Test-Path -LiteralPath $config)) { throw 'Start the 8126 lab with Start-Install-Lab.ps1 -Fresh first.' }
    foreach ($theme in @('air','glass','obsidian')) {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot "isolated-fresh/themes/hki-$theme.yaml"))) { throw "Missing HKI theme: $theme. Update the package first." }
    }
    $original = [IO.File]::ReadAllText($config)
    $normalized = ($original -replace '\r\n', "`n").Trim()
    $baseline = @'
# Fresh isolated HA installation test; simulated devices only.
default_config:
demo:
homeassistant:
  name: HKI Fresh Install
  time_zone: Europe/Rome
'@
    $baseline = ($baseline -replace '\r\n', "`n").Trim()
    $include = "frontend:`n  themes: !include_dir_merge_named themes"
    $expected = $baseline + "`n`n" + $include
    if ($normalized -ne $baseline -and $normalized -ne $expected) {
        throw 'Configuration is not the standard 8126 lab baseline. No changes made. Review the existing frontend configuration manually.'
    }
    $changed = $normalized -eq $baseline
    $backup = $null
    if ($changed) {
        $backup = Join-Path $PSScriptRoot ('isolated-fresh/lab-backup/native-themes-' + [guid]::NewGuid().ToString('N') + '/configuration.yaml')
        New-Item -ItemType Directory -Force -Path (Split-Path $backup) | Out-Null
        Copy-Item -LiteralPath $config -Destination $backup
    }
    $restartAttempted = $false
    try {
        if ($changed) {
            [IO.File]::WriteAllText($config, $original.TrimEnd() + "`n`n" + $include + "`n", [Text.UTF8Encoding]::new($false))
        }
        docker compose -f $compose exec -T homeassistant python -m homeassistant --script check_config --config /config
        if ($LASTEXITCODE -ne 0) { throw 'HA configuration validation failed.' }
        $restartAttempted = $true
        docker compose -f $compose restart homeassistant
        if ($LASTEXITCODE -ne 0) { throw 'HA restart failed.' }
    } catch {
        if ($changed) {
            Copy-Item -LiteralPath $backup -Destination $config -Force
            if ($restartAttempted) { docker compose -f $compose restart homeassistant }
        }
        throw
    }
    Write-Output 'Native HKI themes enabled in the 8126 lab. After HA starts, refresh http://localhost:8126/profile.'
} finally { Pop-Location }
