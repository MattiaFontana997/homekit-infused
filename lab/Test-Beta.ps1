param([switch]$Browser)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & ./Test-Lab.ps1
    Get-Content -Raw ./tests/backend_test.py | docker compose exec -T homeassistant python -
    if ($LASTEXITCODE -ne 0) { throw 'Backend regression suite failed.' }
    if ($Browser) {
        npm run test:browser
        if ($LASTEXITCODE -ne 0) { throw 'Playwright suite failed. See lab/playwright-report.' }
    }
} finally { Pop-Location }
