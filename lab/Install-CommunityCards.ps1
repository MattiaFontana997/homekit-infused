# Optional installation of the official, unmodified Mushroom release for the local Docker lab.
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path './runtime/configuration.yaml')) { throw 'Start the lab first.' }
    $version = 'v5.4.0'
    $folder = './runtime/www/hki-vendor'
    $target = Join-Path $folder 'mushroom-5.4.0.js'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $temp = $target + '.download'
    try {
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/piitaya/lovelace-mushroom/releases/tags/$version" -Headers @{ 'User-Agent' = 'HKI-Lab' }
        $asset = $release.assets | Where-Object { $_.name -eq 'mushroom.js' } | Select-Object -First 1
        if (-not $asset) { throw 'Official mushroom.js release asset not found.' }
        $expectedUrl = "https://github.com/piitaya/lovelace-mushroom/releases/download/$version/mushroom.js"
        if ($asset.browser_download_url -ne $expectedUrl) { throw 'Unexpected release asset URL.' }
        Invoke-WebRequest -UseBasicParsing -Uri $expectedUrl -OutFile $temp
        if ((Get-Item $temp).Length -ne $asset.size) { throw 'Downloaded file size does not match release asset.' }
        if ($asset.digest -and $asset.digest.StartsWith('sha256:')) {
            $actual = (Get-FileHash -Algorithm SHA256 $temp).Hash.ToLowerInvariant()
            if ($actual -ne $asset.digest.Substring(7).ToLowerInvariant()) { throw 'SHA256 mismatch.' }
        }
        Move-Item -Force $temp $target
        Write-Host "Mushroom $version installed locally. Press Ctrl+F5 in HKI."
    } finally {
        if (Test-Path $temp) { Remove-Item $temp -Force }
    }
} finally {
    Pop-Location
}
