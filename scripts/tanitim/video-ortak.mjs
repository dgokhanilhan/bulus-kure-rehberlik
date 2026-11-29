// Tanıtım videolarının ortak parçaları: süre ölçme, QR, ses karışımı (seslendirme + döngülü müzik), kare kaydı, son birleştirme.
// Kullananlar: video.mjs (veli tanıtımı), ana-ekran-video.mjs (iPhone / Android ana ekrana ekleme).
import { spawn, spawnSync } from 'node:child_process'
import qrcode from 'qrcode-generator'

export const FPS = 30

export function sure(dosya) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dosya], { encoding: 'utf8' })
  const s = parseFloat(r.stdout)
  if (!Number.isFinite(s)) throw new Error(`Süre okunamadı: ${dosya}`)
  return s
}

export function qrSvg(metin, boyut) {
  const qr = qrcode(0, 'M')
  qr.addData(metin)
  qr.make()
  const n = qr.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="${boyut}" height="${boyut}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1b2a2f"/></svg>`
}

// zaman: [{ dosya, bas, on }] — her seslendirme (bas + on) saniyesinde başlar.
// Müzik döngüyle uzatılır, konuşma sırasında kısılır (sidechain), sonunda ses -16 LUFS'a getirilir.
export function sesKarisimi(zaman, toplam, hedef, muzik, { muzikSeviye = 0.34 } = {}) {
  const md = sure(muzik)
  const XF = 4
  const kopya = Math.max(1, Math.ceil((toplam - md) / (md - XF)) + 1)
  const girdiler = []
  zaman.forEach((z) => girdiler.push('-i', z.dosya))
  for (let i = 0; i < kopya; i++) girdiler.push('-i', muzik)
  const n = zaman.length
  const f = []
  zaman.forEach((z, i) => {
    const ms = Math.round((z.bas + z.on) * 1000)
    f.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`)
  })
  f.push(`${zaman.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0:dropout_transition=0,apad,atrim=0:${toplam.toFixed(3)}[ses]`)
  let son = `[${n}:a]`
  for (let i = 1; i < kopya; i++) {
    f.push(`${son}[${n + i}:a]acrossfade=d=${XF}:c1=tri:c2=tri[m${i}]`)
    son = `[m${i}]`
  }
  f.push(
    `${son}aresample=48000,aformat=channel_layouts=stereo,atrim=0:${toplam.toFixed(3)},volume=${muzikSeviye},afade=t=in:d=1.2,afade=t=out:st=${(toplam - 3.5).toFixed(3)}:d=3.5[muz]`,
  )
  f.push(`[ses]asplit=2[ses1][ses2]`)
  f.push(`[muz][ses1]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=650:makeup=1[kisik]`)
  f.push(`[kisik][ses2]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[cikis]`)
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...girdiler, '-filter_complex', f.join(';'), '-map', '[cikis]', '-c:a', 'pcm_s16le', hedef], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('Ses karışımı başarısız')
}

// Sayfadaki window.ciz(t) her kare için çağrılır; ekran görüntüleri ffmpeg'e akar.
export async function kareleriYaz(page, toplam, hedef) {
  const ff = spawn(
    'ffmpeg',
    ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', hedef],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const bitti = new Promise((ok, red) => ff.on('close', (c) => (c === 0 ? ok() : red(new Error(`ffmpeg ${c}`)))))
  const kareSayisi = Math.ceil(toplam * FPS)
  const t0 = Date.now()
  for (let i = 0; i < kareSayisi; i++) {
    await page.evaluate((t) => window.ciz(t), i / FPS)
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 })
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
    if (i % (FPS * 10) === 0) process.stdout.write(`\r  kare ${i}/${kareSayisi} (${Math.round((Date.now() - t0) / 1000)} sn)`)
  }
  ff.stdin.end()
  await bitti
  console.log(`\r  ${kareSayisi} kare yazıldı.                    `)
}

// Görüntü + ses → 1080p mp4; ayrıca WhatsApp ve e-posta için 720p küçük sürüm.
export function birlestir(goruntu, ses, cikti, kucuk) {
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', goruntu, '-i', ses, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', cikti], {
    stdio: 'inherit',
  })
  if (r.status !== 0) throw new Error('Birleştirme başarısız')
  const r2 = spawnSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-i', cikti, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', kucuk],
    { stdio: 'inherit' },
  )
  if (r2.status !== 0) throw new Error('Küçük sürüm başarısız')
}
