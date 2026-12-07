# Install unmodified official release assets into local runtime only.
param([string[]]$Cards = @('Mushroom','Bubble','ApexCharts'))
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path './runtime/configuration.yaml')) { throw 'Start the lab first.' }
    $folder = './runtime/www/hki-vendor'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $specs = @(
        @{ Name='Mushroom'; Repo='piitaya/lovelace-mushroom'; Version='v5.4.0'; Asset='mushroom.js'; File='mushroom-5.4.0.js' },
        @{ Name='Bubble'; Repo='Clooos/Bubble-Card'; Version='v3.4.3'; Asset='bubble-card.js'; File='bubble-card.js'; Extra=@('bubble-card-it.json','bubble-card.js.LICENSE.txt') },
        @{ Name='ApexCharts'; Repo='RomRider/apexcharts-card'; Version='v2.2.4'; Asset='apexcharts-card.js'; File='apexcharts-card.js' }
    )
    $failed = @()
    foreach ($spec in $specs) {
        if ($Cards -notcontains $spec.Name) { continue }
        $target = Join-Path $folder $spec.File
        $temp = $target + '.download'
        try {
            $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$($spec.Repo)/releases/tags/$($spec.Version)" -Headers @{ 'User-Agent' = 'HKI-Lab' }
            $asset = $release.assets | Where-Object { $_.name -eq $spec.Asset } | Select-Object -First 1
            if (-not $asset) { throw 'Official release asset not found.' }
            $url = "https://github.com/$($spec.Repo)/releases/download/$($spec.Version)/$($spec.Asset)"
            if ($asset.browser_download_url -ne $url) { throw 'Unexpected release asset URL.' }
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $temp
            if ((Get-Item $temp).Length -ne $asset.size) { throw 'Asset size mismatch.' }
            if ($asset.digest -and $asset.digest.StartsWith('sha256:')) {
                if ((Get-FileHash -Algorithm SHA256 $temp).Hash.ToLowerInvariant() -ne $asset.digest.Substring(7).ToLowerInvariant()) { throw 'SHA256 mismatch.' }
            }
            Move-Item -Force $temp $target
            foreach ($name in $spec.Extra) {
                $extraAsset = $release.assets | Where-Object { $_.name -eq $name } | Select-Object -First 1
                if (-not $extraAsset) { throw "Official supplementary asset not found: $name" }
                $extraUrl = "https://github.com/$($spec.Repo)/releases/download/$($spec.Version)/$name"
                if ($extraAsset.browser_download_url -ne $extraUrl) { throw 'Unexpected supplementary asset URL.' }
                Invoke-WebRequest -UseBasicParsing -Uri $extraUrl -OutFile $temp
                if ((Get-Item $temp).Length -ne $extraAsset.size) { throw "Asset size mismatch: $name" }
                if ($extraAsset.digest -and $extraAsset.digest.StartsWith('sha256:')) {
                    if ((Get-FileHash -Algorithm SHA256 $temp).Hash.ToLowerInvariant() -ne $extraAsset.digest.Substring(7).ToLowerInvariant()) { throw "SHA256 mismatch: $name" }
                }
                Move-Item -Force $temp (Join-Path $folder $name)
            }
            Write-Host "$($spec.Name) $($spec.Version) installed."
        } catch { $failed += $spec.Name; Write-Warning "$($spec.Name): $_" }
        finally { if (Test-Path $temp) { Remove-Item $temp -Force } }
    }
    if ($failed.Count) { throw "Install failed: $($failed -join ', '). Other successful installs retained." }
} finally { Pop-Location }
