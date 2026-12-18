param([string]$BindAddress = "127.0.0.1:7860")
$ErrorActionPreference = "Stop"
$oldBind = $env:STUDY_BIND
$oldKey = $env:STUDY_TEACHER_KEY
Push-Location -LiteralPath $PSScriptRoot
try {
    $binary = Join-Path $PSScriptRoot "treedeep-study-relay.exe"
    if (-not (Test-Path -LiteralPath $binary)) {
        $binary = Join-Path $PSScriptRoot "target\release\treedeep-study-relay.exe"
    }
    if (-not $oldKey) {
        $secret = Read-Host "Teacher creation key (at least 16 characters)" -AsSecureString
        $env:STUDY_TEACHER_KEY = [Net.NetworkCredential]::new("", $secret).Password
    }
    $env:STUDY_BIND = $BindAddress
    & $binary
    if ($LASTEXITCODE -ne 0) { throw "Relay exited with code $LASTEXITCODE" }
} finally {
    $env:STUDY_BIND = $oldBind
    $env:STUDY_TEACHER_KEY = $oldKey
    Pop-Location
}
