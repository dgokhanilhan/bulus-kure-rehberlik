# Production veritabanının bu bilgisayara günlük yedeği (Windows Görev Zamanlayıcı ile her gün çalışır).
# Supabase CLI (bağlı proje, Docker'daki pg_dump) ile üç dosya alınır: roller, şema, veri (auth + public + storage kayıtları).
# Yedek tarihli .zip olarak $Hedef klasörüne yazılır; $Gun günden eski yedekler silinir. Dosya depolamasındaki fotoğraf,
# PDF ve eklerin yalnız yeni ya da değişmiş olanları $Hedef\dosyalar klasörüne indirilir. Geri yükleme: docs/yedekten-donus.md
param(
  [string]$Hedef = "$env:USERPROFILE\Documents\BulusKure-Yedek",
  [int]$Gun = 30
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
New-Item -ItemType Directory -Force $Hedef | Out-Null
$log = Join-Path $Hedef 'yedek.log'
function Yaz($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $m" | Out-File -Append -Encoding utf8 $log }

try {
  # Docker kapalıysa açılır (pg_dump Docker içinde çalışır)
  $ErrorActionPreference = 'Continue'
  docker info *> $null
  $ErrorActionPreference = 'Stop'
  if ($LASTEXITCODE -ne 0) {
    Yaz 'Docker kapalı; açılıyor.'
    Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    $hazir = $false
    for ($i = 0; $i -lt 36; $i++) { Start-Sleep 5; docker info *> $null; if ($LASTEXITCODE -eq 0) { $hazir = $true; break } }
    if (-not $hazir) { throw 'Docker 3 dakikada açılmadı.' }
  }

  $ad = 'yedek-' + (Get-Date -Format 'yyyy-MM-dd_HHmm')
  $gecici = Join-Path $Hedef $ad
  New-Item -ItemType Directory -Force $gecici | Out-Null
  Push-Location $repo
  try {
    foreach ($p in @(
        @{ f = 'roller.sql'; a = @('--role-only') },
        @{ f = 'sema.sql'; a = @() },
        @{ f = 'veri.sql'; a = @('--data-only', '--use-copy') })) {
      $dosya = Join-Path $gecici $p.f
      # CLI bilgi mesajlarını stderr'e yazar; PowerShell 5.1 bunu hata saymasın diye yalnız çıkış koduna bakılır
      $ErrorActionPreference = 'Continue'
      $cikti = & npx.cmd supabase db dump --linked -f $dosya @($p.a) 2>&1 | Out-String
      $ErrorActionPreference = 'Stop'
      if ($LASTEXITCODE -ne 0 -or -not (Test-Path $dosya)) { throw "$($p.f) alınamadı: $($cikti.Trim())" }
    }
  } finally { Pop-Location }

  # Doğrulama: veri dosyası öğrenci ve hesap tablolarını içermeli
  $veri = Join-Path $gecici 'veri.sql'
  foreach ($t in @('COPY "public"."students"', 'COPY "public"."exam_results"', 'COPY "auth"."users"')) {
    if (-not (Select-String -Path $veri -SimpleMatch $t -Quiet)) { throw "Veri dosyasında $t yok." }
  }

  # Dosyalar (galeri fotoğrafları, ekler, logo): tek klasörde birikir; sistemden silinen dosya burada kalır (yanlışlıkla
  # silmeye karşı). Aylık trafik kotası için yalnız burada olmayan ya da boyutu / tarihi değişen dosya indirilir.
  $dosyalar = Join-Path $Hedef 'dosyalar'
  New-Item -ItemType Directory -Force $dosyalar | Out-Null
  $sorgu = "select bucket_id, name, (metadata->>'size')::bigint as boyut, extract(epoch from updated_at)::bigint as zaman from storage.objects where metadata is not null order by 1, 2"
  # Geçici ağ / servis kesintisinde (25.10.2026'da bir kez) 30 sn arayla 3 kez denenir
  $liste = $null
  for ($deneme = 1; $deneme -le 3 -and $null -eq $liste; $deneme++) {
    if ($deneme -gt 1) { Yaz "Dosya listesi alınamadı; $deneme. deneme 30 sn sonra."; Start-Sleep 30 }
    $ErrorActionPreference = 'Continue'
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $ham = & npx.cmd --prefix $repo supabase db query --linked --read-only -o json --workdir $repo $sorgu 2>$null | Out-String
    $kod = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($kod -eq 0 -and $ham.IndexOf('{') -ge 0) {
      try { $c = $ham.Substring($ham.IndexOf('{')) | ConvertFrom-Json; if ($c.PSObject.Properties['rows']) { $liste = @($c.rows) } } catch { $liste = $null }
    }
  }
  if ($null -eq $liste) { throw 'Dosya listesi 3 denemede alınamadı.' }
  $kovalar = @($liste | ForEach-Object { $_.bucket_id } | Select-Object -Unique)
  $toplam = $liste.Count
  $inen = 0
  Push-Location $dosyalar
  try {
    foreach ($o in $liste) {
      $yol = "$($o.bucket_id)/$($o.name)"
      if ($yol -match '(^|/)\.\.(/|$)|[:*?"<>|\\]') { throw "Beklenmeyen dosya adı: $yol" }
      $yerel = Get-Item -LiteralPath $yol -ErrorAction SilentlyContinue
      $zaman = [DateTimeOffset]::FromUnixTimeSeconds([long]$o.zaman).UtcDateTime
      if ($yerel -and $yerel.Length -eq [long]$o.boyut -and $yerel.LastWriteTimeUtc -ge $zaman) { continue }
      New-Item -ItemType Directory -Force (Split-Path -Parent $yol) | Out-Null
      $tamam = $false
      # Yarım inen dosya eskisinin yerine geçmesin: önce .inen adıyla iner, boyutu tutunca yerine konur
      for ($deneme = 1; $deneme -le 3 -and -not $tamam; $deneme++) {
        if ($deneme -gt 1) { Start-Sleep 30 }
        $ErrorActionPreference = 'Continue'
        & npx.cmd --prefix $repo supabase storage cp "ss:///$yol" "$yol.inen" --experimental --linked --workdir $repo *> $null
        $ErrorActionPreference = 'Stop'
        $yeni = Get-Item -LiteralPath "$yol.inen" -ErrorAction SilentlyContinue
        $tamam = $yeni -and $yeni.Length -eq [long]$o.boyut
      }
      if (-not $tamam) { throw "$yol 3 denemede indirilemedi." }
      Move-Item -LiteralPath "$yol.inen" -Destination $yol -Force
      $inen++
    }
  } finally { Pop-Location }
  $dmb = [math]::Round(((Get-ChildItem -Recurse -File $dosyalar | Measure-Object Length -Sum).Sum) / 1MB, 1)

  $zip = Join-Path $Hedef "$ad.zip"
  Compress-Archive -Path "$gecici\*" -DestinationPath $zip -Force
  Remove-Item -Recurse -Force $gecici
  $mb = [math]::Round((Get-Item $zip).Length / 1MB, 2)
  Get-ChildItem $Hedef -Filter 'yedek-*.zip' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Gun) } | Remove-Item -Force
  Yaz "TAMAM  $ad.zip ($mb MB) · dosyalar: $toplam dosya, yeni inen $inen, klasör $dmb MB ($($kovalar -join ', '))"
} catch {
  Yaz "HATA  $($_.Exception.Message)"
  if ($gecici -and (Test-Path $gecici)) { Remove-Item -Recurse -Force $gecici }
  exit 1
}
