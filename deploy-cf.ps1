# 工程管理デモ（Next 16 / App Router）を Cloudflare Workers へ ビルド + デプロイ + 検証する
# 使い方:
#   検証だけ（デプロイしない）: powershell -ExecutionPolicy Bypass -File .\deploy-cf.ps1 -DryRun
#   本番へ出す             : powershell -ExecutionPolicy Bypass -File .\deploy-cf.ps1
#
# 静的サイトの出し方との違い:
#   Next は静的 HTML ではないため、出すものは OpenNext が作る .open-next/ 一式。
#   .open-next は毎回作り直されるので、ファイルの選り分けは要らない。
#   代わりに、.open-next 直下に worker.js と assets ができたかを確かめる。
#   出した後は、動的ルートを含むページが 200 を返すかを確かめる。
param(
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# 1) ビルド（.open-next/ は opennextjs-cloudflare が毎回作り直す）
npm run cf:build
if ($LASTEXITCODE -ne 0) { Write-Error "cf:build failed (exit $LASTEXITCODE)" }

# 1-b) 成果物の確認（ビルドが通っても、出すファイルが無い場合に止める）
if (-not (Test-Path "$root\.open-next\worker.js")) { Write-Error ".open-next\worker.js が無い" }
if (-not (Test-Path "$root\.open-next\assets"))    { Write-Error ".open-next\assets が無い" }
$assets = Get-ChildItem -Recurse -File "$root\.open-next\assets"
$assetMB = [math]::Round((($assets | Measure-Object Length -Sum).Sum / 1MB), 2)
Write-Output ("assets = {0} files / {1} MB  |  worker.js = {2} bytes" -f `
  $assets.Count, $assetMB, (Get-Item "$root\.open-next\worker.js").Length)

# 2) dry-run（本番に触らず、wrangler が受け付ける形かを確かめる）
if (Test-Path "$root\.wrangler-dry") { Remove-Item -Recurse -Force "$root\.wrangler-dry" }
npx --yes wrangler deploy --dry-run --outdir=.wrangler-dry
if ($LASTEXITCODE -ne 0) { Write-Error "wrangler dry-run failed (exit $LASTEXITCODE)" }
if ($DryRun) { Write-Output "DRY-RUN OK（本番にはデプロイしていません）"; exit 0 }

# 3) デプロイ（ここから先は本番）
npm run cf:deploy
if ($LASTEXITCODE -ne 0) { Write-Error "cf:deploy failed (exit $LASTEXITCODE)" }

# 4) 検証（動的ルートを含むページの HTTP ステータスとヘッダ）
$base = "https://process-manager-demo.hirobuilds7.workers.dev"

# 反映待ち（デプロイ直後は、数十秒 404 を返すことがある）
Write-Output "反映待ち..."
$ready = $false
for ($i = 1; $i -le 30; $i++) {
  $code = curl.exe -s -o NUL -w "%{http_code}" --max-time 10 "$base/"
  if ($code -eq "200") { Write-Output ("  {0}回目で 200" -f $i); $ready = $true; break }
  Start-Sleep -Seconds 3
}
if (-not $ready) { Write-Error "90秒待っても 200 が返りません。デプロイを確認してください" }

# /job/j1 の "j1" は src/lib/sample-data.ts の JOBS にある ID（j1〜j7）。
#   無い ID でも 200 で「見つかりません」の画面になる＝ここでは画面が返るかだけを見る。案件の中身はブラウザで開いて確かめる。
$paths = @("/", "/dashboard", "/import", "/job/j1", "/process/p1")
$fail = 0
foreach ($p in $paths) {
  $code = curl.exe -s -o NUL -w "%{http_code}" --max-time 30 "$base$p"
  if ($code -eq "200") { Write-Output ("OK  {0} -> {1}" -f $p, $code) }
  else { Write-Output ("NG  {0} -> {1}" -f $p, $code); $fail++ }
}

# 5) 公開デモなので、X-Robots-Tag（noindex）が付いていないことを確かめる
Write-Output "--- headers（X-Robots-Tag が無いのが正しい） ---"
$hdr = curl.exe -sI --max-time 30 "$base/"
$hdr
if ($hdr -match "(?i)x-robots-tag") { Write-Output "NG  X-Robots-Tag が付いている（公開デモには付けない）"; $fail++ }
else { Write-Output "OK  X-Robots-Tag なし" }

if ($fail -gt 0) { Write-Error ("VERIFY FAILED: {0} check(s) failed" -f $fail) }
Write-Output ("VERIFY OK: {0}/{0} paths 200 + noindex なし" -f $paths.Count)
