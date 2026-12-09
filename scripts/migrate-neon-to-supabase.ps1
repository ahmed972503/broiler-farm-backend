# Migrate Broiler Farm Postgres data: Neon → Supabase
# Preferred: Node copy (no pg_dump). Fallback: pg_dump/pg_restore if installed.
#
# Usage:
#   $env:SUPABASE_DATABASE_URL = "postgresql://postgres:...@db.xxx.supabase.co:5432/postgres"
#   powershell -ExecutionPolicy Bypass -File scripts/migrate-neon-to-supabase.ps1
#
# Optional:
#   $env:NEON_DATABASE_URL = "..."   # else reads DATABASE_URL_UNPOOLED from apps/api/.env
#   $env:USE_PG_DUMP = "1"           # force classic dump/restore
#   $env:DUMP_PATH = "$env:TEMP\broiler_neon.dump"

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not $Root) { $Root = (Get-Location).Path }
if (Test-Path (Join-Path $PSScriptRoot "..\apps\api")) {
    $Root = Resolve-Path (Join-Path $PSScriptRoot "..")
}

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Neon → Supabase Postgres migration                    " -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

function Read-DotEnvValue([string]$file, [string]$key) {
    if (-not (Test-Path $file)) { return $null }
    foreach ($line in Get-Content $file) {
        if ($line -match "^\s*#") { continue }
        if ($line -match "^\s*$key\s*=\s*(.+)\s*$") {
            $v = $Matches[1].Trim()
            if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
                $v = $v.Substring(1, $v.Length - 2)
            }
            return $v
        }
    }
    return $null
}

$envFiles = @(
    (Join-Path $Root "apps\api\.env"),
    (Join-Path $Root "apps\api\.env.local"),
    (Join-Path $Root ".env.local")
)

if (-not $env:NEON_DATABASE_URL) {
    foreach ($f in $envFiles) {
        $v = Read-DotEnvValue $f "DATABASE_URL_UNPOOLED"
        if (-not $v) { $v = Read-DotEnvValue $f "DATABASE_URL" }
        if ($v) { $env:NEON_DATABASE_URL = $v; break }
    }
}

$neon = $env:NEON_DATABASE_URL
$supabase = $env:SUPABASE_DATABASE_URL

if (-not $neon) {
    Write-Host "ERROR: Neon URL missing (NEON_DATABASE_URL / apps/api/.env DATABASE_URL_UNPOOLED)." -ForegroundColor Red
    exit 1
}
if (-not $supabase) {
    Write-Host "ERROR: Set SUPABASE_DATABASE_URL (Supabase DIRECT db.*.supabase.co:5432)." -ForegroundColor Red
    Write-Host '  $env:SUPABASE_DATABASE_URL = "postgresql://postgres:PASS@db.xxx.supabase.co:5432/postgres"' -ForegroundColor Yellow
    exit 1
}

$usePgDump = $env:USE_PG_DUMP -eq "1"
$hasPgDump = [bool](Get-Command pg_dump -ErrorAction SilentlyContinue)
$hasPgRestore = [bool](Get-Command pg_restore -ErrorAction SilentlyContinue)

if (-not $usePgDump) {
    Write-Host "[Node] Copying tables Neon → Supabase (no pg_dump)..." -ForegroundColor Yellow
    Push-Location (Join-Path $Root "apps\api")
    try {
        node (Join-Path $Root "scripts\migrate-neon-to-supabase.mjs")
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } finally {
        Pop-Location
    }
    Write-Host ""
    Write-Host "Next: set apps/api/.env DATABASE_URL to Supabase POOLER (:6543), then npm start." -ForegroundColor Cyan
    exit 0
}

if (-not $hasPgDump -or -not $hasPgRestore) {
    Write-Host "ERROR: USE_PG_DUMP=1 but pg_dump/pg_restore not on PATH." -ForegroundColor Red
    exit 1
}

$dumpPath = if ($env:DUMP_PATH) { $env:DUMP_PATH } else { Join-Path $env:TEMP "broiler_neon.dump" }
Write-Host "[1/2] Dumping Neon → $dumpPath ..." -ForegroundColor Yellow
if (Test-Path $dumpPath) { Remove-Item $dumpPath -Force }
& pg_dump $neon --format=custom --no-owner --no-acl --verbose -f $dumpPath
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[2/2] Restoring into Supabase..." -ForegroundColor Yellow
& pg_restore --dbname=$supabase --no-owner --no-acl --clean --if-exists --verbose $dumpPath
Write-Host "Done. Point apps/api/.env DATABASE_URL at Supabase pooler (:6543)." -ForegroundColor Green
