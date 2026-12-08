# Install unmodified official release assets into local runtime only.
param([string[]]$Cards = @('Mushroom','Bubble','ApexCharts','ButtonCard','AdvancedCamera'))
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path './runtime/configuration.yaml')) { throw 'Start the lab first.' }
    $folder = './runtime/www/hki-vendor'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $specs = @(
        @{ Name='Mushroom'; Repo='piitaya/lovelace-mushroom'; Version='v5.4.0'; Asset='mushroom.js'; File='mushroom-5.4.0.js' },
        @{ Name='Bubble'; Repo='Clooos/Bubble-Card'; Version='v3.4.3'; Asset='bubble-card.js'; File='bubble-card.js'; Extra=@('bubble-card-it.json','bubble-card.js.LICENSE.txt') },
        @{ Name='ApexCharts'; Repo='RomRider/apexcharts-card'; Version='v2.2.4'; Asset='apexcharts-card.js'; File='apexcharts-card.js' },
        @{ Name='ButtonCard'; Repo='custom-cards/button-card'; Version='v7.1.1'; Asset='button-card.js'; File='button-card.js' },
        @{ Name='AdvancedCamera'; Repo='dermotduffy/advanced-camera-card'; Version='v8.2.0'; Asset='advanced-camera-card.zip'; File='advanced-camera-card.zip'; Archive=$true }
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
            if ($spec.Archive) {
                $stage = Join-Path $folder ('camera-stage-' + [guid]::NewGuid().ToString('N'))
                $zip = $stage + '.zip'
                try {
                    Move-Item -Force $temp $zip
                    Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force
                    $entry = Get-ChildItem -LiteralPath $stage -Recurse -File -Filter 'advanced-camera-card.js' | Select-Object -First 1
                    if (-not $entry) { throw 'Camera archive entrypoint missing.' }
                    $dest = Join-Path $folder 'advanced-camera-card'
                    New-Item -ItemType Directory -Force -Path $dest | Out-Null
                    Copy-Item -Path (Join-Path $entry.Directory.FullName '*') -Destination $dest -Recurse -Force
                } finally {
                    if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
                    if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
                }
            } else { Move-Item -Force $temp $target }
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
            if ($spec.Name -eq 'Bubble') {
                # Bubble probes this optional legacy registry when Tools is absent.
                # An empty mapping avoids a 404; never replace user modules.
                $modules = './runtime/www/bubble/bubble-modules.yaml'
                if (-not (Test-Path -LiteralPath $modules)) {
                    New-Item -ItemType Directory -Force -Path (Split-Path $modules) | Out-Null
                    New-Item -ItemType File -Path $modules -Value "{}`n" | Out-Null
                }
            }
            Write-Host "$($spec.Name) $($spec.Version) installed."
        } catch { $failed += $spec.Name; Write-Warning "$($spec.Name): $_" }
        finally { if (Test-Path $temp) { Remove-Item $temp -Force } }
    }
    if ($failed.Count) { throw "Install failed: $($failed -join ', '). Other successful installs retained." }
} finally { Pop-Location }
