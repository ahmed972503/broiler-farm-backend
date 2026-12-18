# Build Broiler Farm Android Release APK locally (Windows)
# Fixes recurring failures:
#  1) Room/sqlite-jdbc writing lock files under C:\WINDOWS (AccessDenied)
#  2) CMake CXX1210 from project path with a SPACE ("Poultary Farm")
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$rootDir = Split-Path -Parent $scriptDir

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Building BroilerFarm Release APK locally on Windows   " -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

# --- Space-free junction (CMake/NDK break on "D:\Poultary Farm") ---
$junction = "D:\PoultaryFarm"
if (-not (Test-Path $junction)) {
    Write-Host "[setup] Creating junction $junction -> $rootDir" -ForegroundColor Yellow
    cmd /c "mklink /J `"$junction`" `"$rootDir`""
    if ($LASTEXITCODE -ne 0 -and -not (Test-Path $junction)) {
        Write-Host "ERROR: Could not create junction. Run PowerShell as Admin once, or move repo to a path without spaces." -ForegroundColor Red
        exit 1
    }
}
$buildRoot = (Resolve-Path $junction).Path
$androidDir = Join-Path $buildRoot "apps\mobile\android"
Write-Host "[setup] Building from: $buildRoot" -ForegroundColor DarkCyan

$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "C:\Users\mahme\AppData\Local\Android\Sdk"
$env:ANDROID_NDK_HOME = "C:\Users\mahme\AppData\Local\Android\Sdk\ndk\26.1.10909125"

$sqliteTmp = "C:\Users\mahme\AppData\Local\Temp\broiler-sqlite"
$tempCache = "C:\Users\mahme\AppData\Local\Temp\gradle-cache"
New-Item -ItemType Directory -Force -Path $sqliteTmp | Out-Null
New-Item -ItemType Directory -Force -Path $tempCache | Out-Null

# Pre-extract sqlitejdbc.dll so Room kapt never needs to write under C:\WINDOWS
$dllPath = Join-Path $sqliteTmp "sqlitejdbc.dll"
if (-not (Test-Path $dllPath)) {
    Write-Host "[setup] Extracting sqlitejdbc.dll for Room..." -ForegroundColor Yellow
    $jar = Get-ChildItem "$env:USERPROFILE\.gradle\caches\modules-2\files-2.1\org.xerial\sqlite-jdbc" -Recurse -Filter "sqlite-jdbc-*.jar" -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($jar) {
        $extractDir = Join-Path $sqliteTmp "_jar_extract"
        if (Test-Path $extractDir) { Remove-Item -Recurse -Force $extractDir }
        New-Item -ItemType Directory -Force -Path $extractDir | Out-Null
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($jar.FullName, $extractDir)
        $dll = Get-ChildItem $extractDir -Recurse -Filter "sqlitejdbc.dll" | Select-Object -First 1
        if ($dll) { Copy-Item $dll.FullName $dllPath -Force }
    }
}

$env:TEMP = $sqliteTmp
$env:TMP = $sqliteTmp
$env:BROILER_SQLITE_TMP = $sqliteTmp
$sqliteTmpUnix = $sqliteTmp.Replace("\", "/")
$env:JAVA_TOOL_OPTIONS = "-Dorg.sqlite.tmpdir=$sqliteTmpUnix -Djava.io.tmpdir=$sqliteTmpUnix -Dorg.sqlite.lib.path=$sqliteTmpUnix -Dorg.sqlite.lib.name=sqlitejdbc.dll"

Set-Location $androidDir

Write-Host "[0/3] Stopping Gradle/Kotlin daemons..." -ForegroundColor Yellow
cmd.exe /c "gradlew.bat --stop >nul 2>&1"
Get-Process -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessName -match 'kotlin-daemon|GradleDaemon' } |
    Stop-Process -Force -ErrorAction SilentlyContinue

Write-Host "[0/3] Cleaning native CMake caches (.cxx)..." -ForegroundColor Yellow
$cleanTargets = @(
    (Join-Path $buildRoot "node_modules\expo-sqlite\android\.cxx"),
    (Join-Path $buildRoot "node_modules\expo-sqlite\android\build"),
    (Join-Path $buildRoot "node_modules\expo-modules-core\android\.cxx"),
    (Join-Path $buildRoot "node_modules\expo-modules-core\android\build"),
    (Join-Path $androidDir "app\.cxx"),
    (Join-Path $androidDir "app\build\intermediates\cxx")
)
foreach ($p in $cleanTargets) {
    if (Test-Path $p) {
        Remove-Item -Recurse -Force $p -ErrorAction SilentlyContinue
    }
}

Write-Host "[1/3] Gradle assembleRelease via space-free path..." -ForegroundColor Yellow
cmd.exe /c "gradlew.bat assembleRelease --no-daemon --project-cache-dir `"$tempCache`" -PreactNativeArchitectures=armeabi-v7a,arm64-v8a"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Gradle build failed with exit code $LASTEXITCODE" -ForegroundColor Red
    Write-Host ""
    Write-Host "Recurring causes on this machine:" -ForegroundColor Yellow
    Write-Host "  - C:\WINDOWS\sqlite-*.lck  => Room temp (script forces broiler-sqlite + lib.path)" -ForegroundColor Yellow
    Write-Host "  - CXX1210 No compatible library => path SPACE (script uses D:\PoultaryFarm junction)" -ForegroundColor Yellow
    Write-Host "  - Close Android Studio, then re-run: npm run build:apk:release" -ForegroundColor Yellow
    exit $LASTEXITCODE
}

Write-Host "[2/3] Copying APK..." -ForegroundColor Yellow
$apkSource = Join-Path $androidDir "app\build\outputs\apk\release\app-release.apk"
$apkDest = Join-Path $rootDir "BroilerFarm-release.apk"

if (Test-Path $apkSource) {
    Copy-Item $apkSource $apkDest -Force
    Write-Host ""
    Write-Host "========================================================" -ForegroundColor Green
    Write-Host "  SUCCESS! BroilerFarm-release.apk is ready!           " -ForegroundColor Green
    Write-Host "========================================================" -ForegroundColor Green
    Write-Host "  File Location: $apkDest" -ForegroundColor White
    Write-Host "  Release APK Location: $apkSource" -ForegroundColor White
} else {
    Write-Host "ERROR: APK was not found at $apkSource" -ForegroundColor Red
    exit 1
}
