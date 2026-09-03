# 工程管理デモ（Next 16 / App Router）を Cloudflare Workers へ ビルド + デプロイ + 検証する
# 使い方:
#   検証だけ（デプロイせん）: powershell -ExecutionPolicy Bypass -File .\deploy-cf.ps1 -DryRun
#   本番へ出す             : powershell -ExecutionPolicy Bypass -File .\deploy-cf.ps1
# 正本: memory/project-cloudflare.md（段階②）／設計書 D:/work/ops/sekkei/2026-09-03_cloudflare-stage2.md
#
# ★LP1/LP2/PF の型（転写ホワイトリスト→deploy→MD5突合→ヘッダ実測）との違い:
#   Next は静的HTMLやない＝出荷物は OpenNext が作る .open-next/ 一式。
#   ホワイトリスト転写は不要（.open-next は毎回作り直される専用ディレクトリ）やが、
#   代わりに「.open-next 直下に worker.js と assets が出来たか」を機械で確認する。
#   検証も MD5 突合やなく「動的ルートを含む3本が 200 を返すか」＝出荷される値そのものを見る。
param(
  [switch]$DryRun
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# 1) ビルド（.open-next/ は opennextjs-cloudflare が毎回作り直す）
npm run cf:build
if ($LASTEXITCODE -ne 0) { Write-Error "cf:build failed (exit $LASTEXITCODE)" }

# 1-b) 成果物の実在チェック＝「ビルドが通った」やなく「出荷物が在る」を見る
if (-not (Test-Path "$root\.open-next\worker.js")) { Write-Error ".open-next\worker.js が無い" }
if (-not (Test-Path "$root\.open-next\assets"))    { Write-Error ".open-next\assets が無い" }
$assets = Get-ChildItem -Recurse -File "$root\.open-next\assets"
$assetMB = [math]::Round((($assets | Measure-Object Length -Sum).Sum / 1MB), 2)
Write-Output ("assets = {0} files / {1} MB  |  worker.js = {2} bytes" -f `
  $assets.Count, $assetMB, (Get-Item "$root\.open-next\worker.js").Length)

# 2) dry-run＝本番に触らずに「wrangler が受け付ける形か」を確認する（Opus 段はここまで）
if (Test-Path "$root\.wrangler-dry") { Remove-Item -Recurse -Force "$root\.wrangler-dry" }
npx --yes wrangler deploy --dry-run --outdir=.wrangler-dry
if ($LASTEXITCODE -ne 0) { Write-Error "wrangler dry-run failed (exit $LASTEXITCODE)" }
if ($DryRun) { Write-Output "DRY-RUN OK（-DryRun 指定＝ここで終了。本番デプロイはしてへん）"; exit 0 }

# 3) デプロイ（★ここから先は本番。Fable が実行する段）
npm run cf:deploy
if ($LASTEXITCODE -ne 0) { Write-Error "cf:deploy failed (exit $LASTEXITCODE)" }

# 4) 検証＝出荷される値そのもの（動的ルートを含む3本のHTTPステータス + ヘッダ）
$base = "https://process-manager-demo.hirobuilds7.workers.dev"

# ★伝播待ち＝デプロイ直後は数十秒 404 を返す（2026-08-25 に LP2 で実測）。
#   待たずに鳴らすゲートは狼少年になる＝先に 200 を待つ。
Write-Output "伝播待ち..."
$ready = $false
for ($i = 1; $i -le 30; $i++) {
  $code = curl.exe -s -o NUL -w "%{http_code}" --max-time 10 "$base/"
  if ($code -eq "200") { Write-Output ("  {0}回目で 200" -f $i); $ready = $true; break }
  Start-Sleep -Seconds 3
}
if (-not $ready) { Write-Error "90秒待っても 200 が返らん＝デプロイを疑う" }

# ★ /job/j1 の "j1" は src/lib/sample-data.ts の JOBS 実在ID（j1〜j6）。
#   設計書には /job/1 と書いてあったが、実データに 1 は無い＝存在せんIDは 404 になる。
$paths = @("/", "/dashboard", "/import", "/job/j1", "/process/p1")
$fail = 0
foreach ($p in $paths) {
  $code = curl.exe -s -o NUL -w "%{http_code}" --max-time 30 "$base$p"
  if ($code -eq "200") { Write-Output ("OK  {0} -> {1}" -f $p, $code) }
  else { Write-Output ("NG  {0} -> {1}" -f $p, $code); $fail++ }
}

# 5) ★このデモは noindex を付けん本物の営業面＝X-Robots-Tag が"出てへん"ことを確認する側
Write-Output "--- headers（X-Robots-Tag が出てへんのが正） ---"
$hdr = curl.exe -sI --max-time 30 "$base/"
$hdr
if ($hdr -match "(?i)x-robots-tag") { Write-Output "NG  X-Robots-Tag が付いとる（営業面やから付けたらアカン）"; $fail++ }
else { Write-Output "OK  X-Robots-Tag なし" }

if ($fail -gt 0) { Write-Error ("VERIFY FAILED: {0} check(s) failed" -f $fail) }
Write-Output ("VERIFY OK: {0}/{0} paths 200 + noindex なし" -f $paths.Count)
