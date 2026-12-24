# Second Brain: get the newest version. Windows:  powershell -NoProfile -ExecutionPolicy Bypass -File update.ps1
# Replaces the app's own files only. backup.json, your notes, sources, bibliography and anything else in the folder stay as they are.
# Old files are moved into a temporary folder made here, and that folder is the only thing ever deleted.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$repo = 'HarryTanner/second-brain'
$url = if ($env:SB_URL) { $env:SB_URL } else { "https://codeload.github.com/$repo/zip/refs/heads/main" }
$git = if ($env:SB_GIT) { $env:SB_GIT } else { "https://github.com/$repo.git" }
$dir = $PSScriptRoot
function Get-Number($folder) {
  $f = Join-Path $folder 'js/version.js'
  if ((Test-Path -LiteralPath $f) -and ([IO.File]::ReadAllText($f) -match '(?m)^\s*number: (\d+),')) { return [int]$Matches[1] }
  return 0
}
$index = Join-Path $dir 'index.html'
if (-not ((Test-Path -LiteralPath $index) -and ([IO.File]::ReadAllText($index).Contains('<title>Second Brain</title>')) -and (Test-Path -LiteralPath (Join-Path $dir 'js')))) {
  Write-Host "Nothing was changed: this is not the folder of Second Brain ($dir)."; exit 1
}
if (Test-Path -LiteralPath (Join-Path $dir '.git')) { Write-Host 'Nothing was changed: this folder is managed by git. Use: git pull'; exit 1 }

$tmp = Join-Path $dir ('.update-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$new = Join-Path $tmp 'new'; $old = Join-Path $tmp 'old'; $failed = Join-Path $tmp 'failed'
try { New-Item -ItemType Directory -Path $tmp, $old, $failed | Out-Null } catch { Write-Host 'Nothing was changed: this folder cannot be written to.'; exit 1 }
$keepTmp = $false

function Update-App {
  Write-Host 'Downloading...'
  $src = $null
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $zip = Join-Path $tmp 'a.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $new)
    $src = @(Get-ChildItem -LiteralPath $new -Directory -Force)[0].FullName
  } catch { $src = $null }
  if (-not $src -and (Get-Command git -ErrorAction SilentlyContinue)) {   # a private repository: with your own GitHub login
    $clone = Join-Path $tmp 'git'
    $ErrorActionPreference = 'Continue'; & git clone -q --depth 1 $git $clone; $cloned = $LASTEXITCODE -eq 0; $ErrorActionPreference = 'Stop'
    if ($cloned) { $src = $clone }
  }
  $have = Get-Number $dir; $next = if ($src) { Get-Number $src } else { 0 }
  if (-not $next -or -not (Test-Path -LiteralPath (Join-Path $src 'index.html')) -or -not (Test-Path -LiteralPath (Join-Path $src 'js/app.js')) -or -not (Test-Path -LiteralPath (Join-Path $src 'update.ps1'))) {
    Write-Host 'Nothing was changed: the update could not be downloaded. Check your connection, or whether you may see the app on GitHub.'; $script:code = 1; return
  }
  if ($next -le $have) { Write-Host "You are up to date (version $have). Nothing was changed."; return }

  $backup = Join-Path $dir 'backup.json'
  if (Test-Path -LiteralPath $backup) { Copy-Item -LiteralPath $backup -Destination (Join-Path $dir 'backup-before-update.json') -Force }
  try {
    foreach ($item in Get-ChildItem -LiteralPath $src -Force) {
      $n = $item.Name; $to = Join-Path $dir $n
      if ($n -match '^(\.git|sources|notes|questions|connections|hubs|projects|bibliography|cities|nodes|research|lists|backup.*|looking-at\.json|MY-INSTRUCTIONS\.md)$') { continue }
      if (Test-Path -LiteralPath $to) {
        Move-Item -LiteralPath $to -Destination (Join-Path $old $n)
        if ($n -eq '.claude' -or $n -eq '.codex') {   # your own settings there stay
          Copy-Item -LiteralPath (Join-Path $old $n) -Destination $to -Recurse -Force
          foreach ($f in Get-ChildItem -LiteralPath $item.FullName -Force) { Copy-Item -LiteralPath $f.FullName -Destination $to -Recurse -Force }
          continue
        }
      }
      Move-Item -LiteralPath $item.FullName -Destination $to
    }
  } catch {
    $script:code = 1; $script:keepTmp = $true
    foreach ($o in Get-ChildItem -LiteralPath $old -Force) {
      $to = Join-Path $dir $o.Name
      if (Test-Path -LiteralPath $to) { Move-Item -LiteralPath $to -Destination (Join-Path $failed $o.Name) }
      Move-Item -LiteralPath $o.FullName -Destination $to
    }
    $script:keepTmp = $false
    Write-Host 'The update did not work, so the old version was put back. Close programs that use this folder and try again.'; return
  }
  Write-Host "You are up to date (version $next). Close the page in your browser and open index.html again."
}

$code = 0
try { Update-App } catch {
  $code = 1; Write-Host ('The update did not work: ' + $_.Exception.Message)
  if ($keepTmp) { Write-Host "Your old files are in ${old}: move them back." }
}
if (-not $keepTmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
exit $code
