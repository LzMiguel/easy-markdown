# Baixa os sidecars de exportação (Pandoc e Typst) para src-tauri/binaries/, com o nome que o Tauri espera.
# Os .exe ficam fora do git (src-tauri/.gitignore). Rode uma vez depois de clonar:
#   powershell -ExecutionPolicy Bypass -File scripts/fetch-sidecars.ps1
$ErrorActionPreference = 'Stop'

$PandocVersion = '3.14'
$TypstVersion = '0.15.1'
$Triple = 'x86_64-pc-windows-msvc'

$bin = Join-Path $PSScriptRoot '..\src-tauri\binaries'
New-Item -ItemType Directory -Force $bin | Out-Null
$tmp = Join-Path ([IO.Path]::GetTempPath()) "easy-markdown-sidecars-$PID"
New-Item -ItemType Directory -Force $tmp | Out-Null

function Get-Sidecar($name, $url, $exe) {
    $target = Join-Path $bin "$name-$Triple.exe"
    if (Test-Path $target) { Write-Host "${name}: já existe ($target)"; return }
    $zip = Join-Path $tmp "$name.zip"
    Write-Host "${name}: baixando $url"
    Invoke-WebRequest -Uri $url -OutFile $zip
    $out = Join-Path $tmp $name
    Expand-Archive -Path $zip -DestinationPath $out -Force
    $found = Get-ChildItem -Path $out -Recurse -Filter $exe | Select-Object -First 1
    if (-not $found) { throw "${name}: $exe não encontrado dentro de $url" }
    Copy-Item $found.FullName $target
    Write-Host "${name}: ok ($target)"
}

try {
    Get-Sidecar 'pandoc' "https://github.com/jgm/pandoc/releases/download/$PandocVersion/pandoc-$PandocVersion-windows-x86_64.zip" 'pandoc.exe'
    Get-Sidecar 'typst' "https://github.com/typst/typst/releases/download/v$TypstVersion/typst-$Triple.zip" 'typst.exe'
} finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
