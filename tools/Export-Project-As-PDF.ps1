Param(
  [string]$Root = (Get-Location).Path,
  [string]$OutZip = "vet-chatbot-full.zip",

  # Opcional: se quiser incluir um HTML de inventário dentro do ZIP (por padrão: false)
  [switch]$IncludeHtmlInventory
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# ===== 1) Preparar staging (EXCETO node_modules e package-lock.json) =====
$Root = (Resolve-Path -LiteralPath $Root).Path
$Staging = Join-Path $env:TEMP ("vet-chatbot-staging-" + [Guid]::NewGuid().ToString("N"))

$ExcludeDirs = @("node_modules")
$ExcludeFiles = @("package-lock.json")

if (Test-Path -LiteralPath $Staging) {
  Remove-Item -LiteralPath $Staging -Recurse -Force -ErrorAction SilentlyContinue
}
New-Item -ItemType Directory -Path $Staging | Out-Null

$robo = @($Root, $Staging, "/MIR","/R:1","/W:1","/NFL","/NDL","/NJH","/NJS","/NC","/NS")
if ($ExcludeDirs.Count -gt 0) { $robo += "/XD"; foreach($d in $ExcludeDirs){ $robo += $d } }
if ($ExcludeFiles.Count -gt 0) { $robo += "/XF"; foreach($f in $ExcludeFiles){ $robo += $f } }

$null = & robocopy @robo
if ($LASTEXITCODE -gt 7) { throw "Robocopy failed (exit code $LASTEXITCODE)." }

# ===== 2) (Opcional) Gerar HTML de inventário e colocar no staging =====
function HtmlEncode([string]$s){
  if ($null -eq $s) { return "" }
  $s = $s -replace '&','&amp;'
  $s = $s -replace '<','&lt;'
  $s = $s -replace '>','&gt;'
  $s = $s -replace '"','&quot;'
  $s = $s -replace "'","&#39;"
  return $s
}

if ($IncludeHtmlInventory) {
  $HtmlName = "vet-chatbot-full.html"
  $HtmlPath = Join-Path $Staging $HtmlName
  $sb = New-Object System.Text.StringBuilder

  [void]$sb.AppendLine('<!doctype html>')
  [void]$sb.AppendLine('<html lang="pt-br"><head><meta charset="utf-8" />')
  [void]$sb.AppendLine('<meta name="viewport" content="width=device-width, initial-scale=1" />')
  [void]$sb.AppendLine('<title>VetChatBot - Inventário Completo</title>')
  $css = @"
body{font-family:ui-monospace,Consolas,monospace;margin:24px;line-height:1.4;background:#f8f9fa}
h1{font-size:24px;margin:0 0 16px 0;color:#2c3e50;border-bottom:3px solid #3498db;padding-bottom:8px}
.meta{color:#7f8c8d;margin-bottom:20px;font-size:14px;background:#fff;padding:12px;border-radius:8px;border-left:4px solid #3498db}
details{margin:8px 0;background:#fff;border-radius:6px;box-shadow:0 2px 4px rgba(0,0,0,0.1)}
summary{cursor:pointer;font-weight:700;padding:12px 16px;background:#ecf0f1;border-radius:6px 6px 0 0;border-bottom:1px solid #bdc3c7}
code,pre{font-family:ui-monospace,Consolas,monospace}
.file{margin:8px 16px;padding:8px;background:#f8f9fa;border-left:3px solid #95a5a6;border-radius:0 4px 4px 0}
.path{color:#2980b9;font-weight:600}
.tag{background:#3498db;color:white;border:none;padding:4px 8px;border-radius:12px;font-size:11px;margin-right:8px;font-weight:600}
.tag.dir{background:#27ae60}
.tag.file{background:#e74c3c}
pre{background:#2c3e50;color:#ecf0f1;border:none;border-radius:6px;padding:16px;overflow:auto;white-space:pre-wrap;margin:8px 0;box-shadow:inset 0 2px 4px rgba(0,0,0,0.3)}
.tree-level-0{margin-left:0}.tree-level-1{margin-left:20px}.tree-level-2{margin-left:40px}.tree-level-3{margin-left:60px}.tree-level-4{margin-left:80px}
"@
  [void]$sb.AppendLine("<style>$css</style></head><body>")
  [void]$sb.AppendLine("<h1>VetChatBot - Inventário Completo</h1>")
  [void]$sb.AppendLine('<div class="meta">Gerado em ' + (Get-Date).ToString("yyyy-MM-dd HH:mm:ss") + '</div>')

  $rootDir = Get-Item -LiteralPath $Staging

  function RenderDir([System.IO.DirectoryInfo]$dir, [int]$depth){
    $indent = if ($depth -eq 0) { "" } else { "[DIR] " }
    $name = HtmlEncode($dir.Name)
    $levelClass = "tree-level-$depth"
    [void]$script:sb.AppendLine("<details open class='$levelClass'><summary>$indent<span class='tag dir'>PASTA</span> <span class='path'>$name</span></summary>")

    $entries = Get-ChildItem -LiteralPath $dir.FullName | Sort-Object @{Expression={$_.PSIsContainer};Descending=$true}, Name
    foreach($e in $entries){
      if ($e.PSIsContainer){
        RenderDir $e ($depth+1)
      } else {
        $rel = ($e.FullName.Substring($rootDir.FullName.Length)).TrimStart('\','/') -replace '\\','/'
        $sizeKB = [Math]::Round($e.Length/1024,1)
        $label = HtmlEncode("$rel ($sizeKB KB)")
        [void]$script:sb.AppendLine("<div class='file'>[FILE] <span class='tag file'>ARQUIVO</span> <span class='path'>$label</span></div>")
      }
    }
    [void]$script:sb.AppendLine("</details>")
  }

  RenderDir $rootDir 0
  [void]$sb.AppendLine("</body></html>")
  $sb.ToString() | Set-Content -LiteralPath $HtmlPath -Encoding UTF8
  Write-Host "HTML (inventário) gerado e incluído no ZIP: $HtmlPath"
}

# ===== 3) Criar ZIP =====
Write-Host "Creating ZIP archive..."
$ZipPath = Join-Path $Root $OutZip
if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }

Compress-Archive -Path (Join-Path $Staging '*') -DestinationPath $ZipPath -CompressionLevel Optimal -Force
if (-not (Test-Path -LiteralPath $ZipPath)) { throw "Failed to create ZIP." }
Write-Host "ZIP generated: $ZipPath"

# Mostrar tamanho do ZIP
$zipSize = [Math]::Round((Get-Item $ZipPath).Length / 1MB, 2)
Write-Host "ZIP size: $zipSize MB"

# ===== 4) Limpeza =====
try { Remove-Item -LiteralPath $Staging -Recurse -Force -ErrorAction SilentlyContinue } catch {}
