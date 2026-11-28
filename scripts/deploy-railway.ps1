# Requires Railway auth via one of:
#   - Account token:  $env:RAILWAY_API_TOKEN  (preferred for whoami/init/link)
#   - Project token:  $env:RAILWAY_TOKEN      (deploy/vars/domain within a linked project)
# Workspace-scoped tokens (rlwy_wksp_*) often fail `railway whoami` on the CLI; use an
# account token or create the project via GraphQL then deploy with a project token.
# Does NOT print secret values. Does NOT start browserless login.
# Usage (from repo root):
#   .\scripts\deploy-railway.ps1
# Optional:
#   .\scripts\deploy-railway.ps1 -SkipVercel
#   .\scripts\deploy-railway.ps1 -ProjectName explainback-api

param(
    [string]$ProjectName = "explainback-api",
    [string]$ServiceName = "api",
    [string]$FrontendOrigin = "https://frontend-psi-jet-73.vercel.app",
    # Railway injects PORT=8080 by default; domain must match the process listen port.
    [int]$TargetPort = 8080,
    [switch]$SkipVercel
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RepoRoot "backend"
$EnvFile = Join-Path $BackendDir ".env"

Set-Location $RepoRoot

Write-Host "== Auth check =="
$whoami = railway whoami 2>&1
if ($LASTEXITCODE -ne 0 -or "$whoami" -match "Unauthorized") {
    Write-Error "Railway is not authenticated. Set `$env:RAILWAY_TOKEN or run `railway login --browserless` in your own terminal, then re-run this script."
}

Write-Host "Authenticated: $whoami"

if (-not (Test-Path $EnvFile)) {
    Write-Error "Missing $EnvFile"
}

# Parse KEY=VALUE from backend/.env (names only logged)
$envMap = [ordered]@{}
Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#")) { return }
    $idx = $line.IndexOf("=")
    if ($idx -lt 1) { return }
    $key = $line.Substring(0, $idx).Trim()
    $val = $line.Substring($idx + 1)
    if ($val.StartsWith('"') -and $val.EndsWith('"')) { $val = $val.Substring(1, $val.Length - 2) }
    if ($val.StartsWith("'") -and $val.EndsWith("'")) { $val = $val.Substring(1, $val.Length - 2) }
    $envMap[$key] = $val
}

# Production overrides for Vercel frontend
$envMap["CORS_ORIGINS"] = $FrontendOrigin
$envMap["COOKIE_SECURE"] = "true"
$envMap["ENVIRONMENT"] = "production"

Write-Host "== Creating / linking Railway project =="
# Prefer existing link; otherwise create project + empty service then deploy backend/
$statusJson = railway status --json 2>$null
$linked = ($LASTEXITCODE -eq 0 -and $statusJson)

if (-not $linked) {
    railway init --name $ProjectName --json | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Error "railway init failed" }
    railway add --service $ServiceName --json | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Error "railway add --service failed" }
    railway service link $ServiceName | Out-Null
}

Write-Host "== Setting env vars (names only) =="
$keysSet = @()
foreach ($key in $envMap.Keys) {
    $value = [string]$envMap[$key]
    # Prefer stdin so secrets never appear in process args/history dumps
    $value | railway variable set $key --stdin --skip-deploys --service $ServiceName 2>$null
    if ($LASTEXITCODE -ne 0) {
        # Fallback for older CLI quirks
        railway variable set "$key=$value" --skip-deploys --service $ServiceName | Out-Null
        if ($LASTEXITCODE -ne 0) { Write-Error "Failed to set variable $key" }
    }
    $keysSet += $key
}
Write-Host ("Set variables: " + ($keysSet -join ", "))

Write-Host "== Deploying backend/ =="
railway up "$BackendDir" --path-as-root --service $ServiceName -y -d --ci
if ($LASTEXITCODE -ne 0) { Write-Error "railway up failed" }

Write-Host "== Ensuring public domain =="
$domainJson = railway domain --service $ServiceName --port $TargetPort --json 2>&1
if ($LASTEXITCODE -ne 0) {
    # Domain may already exist — update target port then list
    $existing = railway domain list --service $ServiceName --json 2>&1
    try {
        $ex = $existing | ConvertFrom-Json
        $domId = $null
        if ($ex.domains -and $ex.domains.Count -gt 0) { $domId = $ex.domains[0].id }
        if ($domId) {
            railway domain update $domId --port $TargetPort --service $ServiceName --json | Out-Null
        }
    } catch { }
    $domainJson = railway domain list --service $ServiceName --json 2>&1
}
$apiOrigin = $null
try {
    $parsed = $domainJson | ConvertFrom-Json
    if ($parsed.domain) { $apiOrigin = "https://$($parsed.domain)" }
    elseif ($parsed -is [System.Array] -and $parsed.Count -gt 0) {
        $d = $parsed[0].domain
        if (-not $d) { $d = $parsed[0] }
        if ($d -is [string] -and $d -notmatch "^https?://") { $apiOrigin = "https://$d" }
        elseif ($d -is [string]) { $apiOrigin = $d }
    }
    elseif ($parsed.domains) {
        $d = $parsed.domains[0].domain
        if ($d) { $apiOrigin = "https://$d" }
    }
} catch {
    # Fall through to status scrape
}

if (-not $apiOrigin) {
    $listOut = railway domain list --service $ServiceName 2>&1 | Out-String
    if ($listOut -match "([a-z0-9-]+\.up\.railway\.app)") {
        $apiOrigin = "https://$($Matches[1])"
    }
}

if (-not $apiOrigin) {
    Write-Warning "Could not parse Railway domain automatically. Check `railway domain list` and set Vercel VITE_API_BASE_URL manually."
} else {
    Write-Host "Railway API origin: $apiOrigin"
}

Write-Host "== Health check =="
if ($apiOrigin) {
    $healthUrl = "$apiOrigin/api/health"
    $ok = $false
    for ($i = 1; $i -le 24; $i++) {
        try {
            $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 15
            if ($resp.StatusCode -eq 200) {
                Write-Host "Health OK: $healthUrl -> $($resp.Content)"
                $ok = $true
                break
            }
        } catch {
            Write-Host "Waiting for health ($i/24)..."
            Start-Sleep -Seconds 10
        }
    }
    if (-not $ok) { Write-Warning "Health check not green yet: $healthUrl" }
}

if (-not $SkipVercel -and $apiOrigin) {
    Write-Host "== Pointing Vercel frontend at Railway =="
    Push-Location (Join-Path $RepoRoot "frontend")
    try {
        # Set production env for Vite build
        echo $apiOrigin | npx vercel env add VITE_API_BASE_URL production --force 2>$null
        if ($LASTEXITCODE -ne 0) {
            # Older vercel CLI may not support --force the same way; try rm + add
            npx vercel env rm VITE_API_BASE_URL production --yes 2>$null | Out-Null
            echo $apiOrigin | npx vercel env add VITE_API_BASE_URL production
        }
        npx vercel --yes --prod
        if ($LASTEXITCODE -ne 0) { Write-Error "Vercel frontend redeploy failed" }
        Write-Host "Frontend should remain: $FrontendOrigin"
    } finally {
        Pop-Location
    }
}

Write-Host "Done. API: $apiOrigin  Frontend: $FrontendOrigin"
