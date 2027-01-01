// Cumartesi etütleri (0051). Rehber/yönetici: öğretmen × 5 ders planı, talepler, yayın, PDF. Öğretmen: talep, kendi etütleri,
// yoklama. Veli/öğrenci: yalnız kendi (çocuğunun) yayınlanmış etütleri. Yetki veritabanında (RLS + etut_* fonksiyonları).
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { useAssignments, useCalendar, useClasses, useCourses, useModules, usePeople, useStudents, type CalEvent } from '@/lib/data'
import { GunAkisi, cogunDuzey, sinifDuzeyi, type AkisOgesi } from '@/components/GunAkisi'
import { useSchoolInfo } from '@/lib/files'
import { isFullAccess, isTeacherP } from '@/lib/roles'
import { addDays, todayISO, trDW } from '@/lib/format'
import { useToast } from '@/components/Toast'
import { useAyar } from '@/lib/ayarlar'
import { Icon } from '@/components/Icon'
import { Modal } from '@/components/Modal'
import { Confirm } from '@/components/Confirm'
import { useMyStudent } from './FamilyPages'
import {
  DERSLER,
  KADEME_TR,
  MESGUL_ETIKETLER,
  GOZETMEN_OTURUMLARI,
  mesgulRenk,
  SALONLAR,
  VARSAYILAN_SAATLER,
  baslangicSaatleri,
  cumartesiler,
  isCumartesi,
  ogrenciOzeti,
  saatHatasi,
  sorunlar,
  yerlesimOner,
  type Hucre,
  type Kademe,
  type Saat,
  etutBolumleri,
  gorevKutusuMu,
} from '@/lib/etut'
import {
  etutDegisiklikleriBildir,
  etutKaydet,
  etutRpc,
  etutTalepEkle,
  etutTalepIptal,
  etutTalepReddet,
  etutYoklama,
  useEtutBenim,
  useEtutBekleyenBildirim,
  useEtutGunler,
  useEtutHucreler,
  useKademeOgretmenleri,
  useEtutRefresh,
  useEtutTalepler,
  useEtutSinifiAyar,
  useEtutSinifiHaric,
  etutSinifiAyarKaydet,
  etutSinifiHaricYaz,
  type EtutGun,
  type EtutHucreRow,
  type EtutTalep,
} from '@/lib/etutData'
import { EtutIceAktar } from './EtutIceAktar'
import { EtutGruplariBolum } from './EtutGruplari'
import { useEtutGruplari } from '@/lib/etutData'
import { salonAdlari, salonCakismalari, salonDagit, salonlariOku } from '@/lib/etutSalon'
import './Etut.css'

// Etüt programı PDF biçimleri (Program → "PDF indir / yazdır")
type PdfBicim = 'klasik' | 'tablo' | 'ogretmen' | 'telefon'
const PDF_BICIM: Record<PdfBicim, { ad: string; aciklama: string; dosya: string }> = {
  klasik: { ad: 'Klasik tablo', aciklama: 'Bugüne kadarki çıktı: tüm program tek tabloda, küçük yazı, daha az sayfa.', dosya: '' },
  tablo: { ad: 'Büyük yazılı tablo', aciklama: 'Aynı tablo, büyük ve koyu yazıyla. Panoya asmak için.', dosya: '_Buyuk-Tablo' },
  ogretmen: { ad: 'Özet ve öğretmen sayfaları', aciklama: 'İlk sayfa adsız özet çizelge; sonra her öğretmene A4 dikey kendi sayfası, öğrenci adları numaralı.', dosya: '_Ogretmen-Sayfalari' },
  telefon: { ad: 'Telefon sayfaları', aciklama: 'Her öğretmene telefon ekranı boyunda bir sayfa; WhatsApp’ta yakınlaştırmadan okunur.', dosya: '_Telefon' },
}
import { AkilliEtut } from './AkilliEtut'
import { useOgrenciEtutAkisi } from '@/components/OgrenciEtutAkisi'
import { OgrenciProgrami } from './OgrenciProgrami'
import { EtutRaporu } from './EtutRaporu'
import { EsAyarModal, EsSaatModal } from './EtutSinifi'
import { esAcik, esMi, esOgretmenSec, etutSinifiPlani, type DigerHucre } from '@/lib/etutSinifi'
import { BosSaatOnerileri } from './EtutOneri'
import { YaziliCalismalariModal, YaziliKutusu, calismaninDurumu, hucreIzi, type YaziliBaglam, type YaziliSonuc } from './YaziliCalismalari'
import { calismaKonusu, calismaNotu, yaziliCalismalari } from '@/lib/yaziliCalisma'
import { useProgramHucreleri, useSabitDersler } from '@/lib/akilliEtutData'
import { DenemeModal } from './EtutDeneme'
import { dnSablon, mesgulMetni, oturumDersleri, oturumSaati, dersEtiketi, hucreSaati, denemeDersleri, denemeHucresiMi, denemeListesiMi, denemeUygula, denemeYoklamaMi, elleGozetmenMi, listesizGozetmenler, listesizSiniflar, gozetmenDoluluk, hucreImza, type EtutDeneme } from '@/lib/denemeYoklama'
import { etutDenemeKaydet, etutDenemeSil, etutGozetmenListeAc, useBugunGozetmenlik, useEtutDenemeleri, useEtutDenemeTakvimBaglari, useGozetmenBulOturumlari } from '@/lib/etutData'
import { Seg } from '@/components/Indicator'
import { KURUM } from '@/lib/kurum'

const kademeOf = (grade?: number | null): Kademe | null => (!grade ? null : grade >= 9 ? 'lise' : grade >= 5 ? 'ortaokul' : null)
const DURUM_TR: Record<EtutTalep['durum'], string> = { bekliyor: 'Bekliyor', planlandi: 'Programa yerleştirildi', reddedildi: 'Reddedildi', iptal: 'İptal edildi' }

export default function EtutPage() {
  const { role } = useAuth()
  const mods = useModules()
  if (!mods.etut && role !== 'admin') return <p className="m">Etüt bölümü okul yönetimi tarafından kapatıldı.</p>
  const tam = isFullAccess(role!)
  return (
    <div className="et">
      {tam || role === 'brans' ? <PersonelSekmeler tam={tam} /> : <AileView />}
    </div>
  )
}

// Personel: program / etütlerim, Akıllı Etüt ve (yalnız rehber/yönetici) Öğrenci Programı arasında sekme
// (?sekme=akilli — bildirim bağlantısı buraya gelir; ?sekme=ogrenci; ?sekme=rapor)
type Sekme = 'program' | 'akilli' | 'ogrenci' | 'rapor'
function PersonelSekmeler({ tam }: { tam: boolean }) {
  const [sp, setSp] = useSearchParams()
  const q = sp.get('sekme')
  const sekme: Sekme = q === 'akilli' ? 'akilli' : q === 'ogrenci' && tam ? 'ogrenci' : q === 'rapor' && tam ? 'rapor' : 'program'
  const sec = (k: Sekme) => {
    const n = new URLSearchParams(sp)
    if (k !== 'program') n.set('sekme', k)
    else n.delete('sekme')
    setSp(n, { replace: true })
  }
  return (
    <>
      <Seg
        value={sekme}
        options={[
          ['program', tam ? 'Program' : 'Etütlerim'],
          ['akilli', tam ? 'Akıllı Etüt' : 'Ortak eksikler'],
          ...(tam
            ? ([
                ['ogrenci', 'Öğrenci Programı'],
                ['rapor', 'Rapor / Analiz'],
              ] as const)
            : []),
        ]}
        onChange={sec}
        label="Etüt bölümü"
        className="et-sekme"
      />
      {sekme === 'akilli' ? <AkilliEtut salt={!tam} /> : sekme === 'ogrenci' ? <OgrenciProgrami /> : sekme === 'rapor' ? <EtutRaporu /> : tam ? <PlanView /> : <OgretmenView />}
    </>
  )
}

// =====================================================================================================================
// Rehber / yönetici
// =====================================================================================================================
interface Draft {
  saatler: Saat[]
  hucreler: Hucre[]
  rows: string[] // öğretmen satırları (ad)
}

function PlanView() {
  const toast = useToast()
  const ayar = useAyar()
  const varsayilan = (k: Kademe) => {
    const s = ayar.saatler(`etut.saatler_${k}`)
    return s.length === 5 ? s : VARSAYILAN_SAATLER[k]
  }
  const refresh = useEtutRefresh()
  const school = useSchoolInfo()
  const people = usePeople()
  const students = useStudents()
  const gunler = useEtutGunler()
  const talepler = useEtutTalepler()
  const today = todayISO()
  // Sınıflar → "Etüt programını aç": ?tarih=YYYY-MM-DD&kademe=lise ile açılır
  const [sp] = useSearchParams()
  const [kademe, setKademe] = useState<Kademe>(() => (sp.get('kademe') === 'lise' ? 'lise' : 'ortaokul'))
  const [tarih, setTarih] = useState(() => {
    const t = sp.get('tarih') ?? ''
    return isCumartesi(t) && t >= today ? t : cumartesiler(today, 1)[0]!
  })
  const gun = (gunler.data ?? []).find((g) => g.tarih === tarih && g.kademe === kademe) ?? null
  const hucreQ = useEtutHucreler(gun?.id)
  const bekleyenBildirim = useEtutBekleyenBildirim(gun?.id, gun?.durum === 'yayinda')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<{ teacher: string; ders: number } | null>(null)
  const [hepsi, setHepsi] = useState(false)
  const kademeOgr = useKademeOgretmenleri()
  const [saatAc, setSaatAc] = useState(false)
  const [ice, setIce] = useState(false)
  // Aynı derste iki etüde yazılan öğrenci varsa kaydet / yayınla öncesi "yine de" onayı
  const [onay, setOnay] = useState<'kaydet' | 'yayinla' | null>(null)
  const [bildirOnay, setBildirOnay] = useState(false)
  const [pdfSecim, setPdfSecim] = useState(false)
  const [pdfHazir, setPdfHazir] = useState<PdfBicim | null>(null)
  const [salonAc, setSalonAc] = useState(false)
  const [salonHepsi, setSalonHepsi] = useState(false)
  // Etüt sınıfı (0120): ayar, elle çıkarılanlar, diğer kademenin aynı günkü programı (öğretmen doluluğu)
  const { profile } = useAuth()
  const esAyarQ = useEtutSinifiAyar(kademe)
  const haricQ = useEtutSinifiHaric(tarih, kademe)
  const digerGun = (gunler.data ?? []).find((g) => g.tarih === tarih && g.kademe !== kademe) ?? null
  const digerQ = useEtutHucreler(digerGun?.id)
  const [esAyarAc, setEsAyarAc] = useState(false)
  const [esSaat, setEsSaat] = useState<number | null>(null)
  // Deneme (0121): bu Cumartesinin denemeleri, takvim (öneri ve tarih değişikliği), sınıflar
  const denemeQ = useEtutDenemeleri(tarih, kademe)
  const digerDenemeQ = useEtutDenemeleri(tarih, kademe === 'lise' ? 'ortaokul' : 'lise')
  const takvimBagQ = useEtutDenemeTakvimBaglari(kademe)
  const gozetmenBulQ = useGozetmenBulOturumlari(tarih, kademe)
  const classesQ = useClasses()
  const takvimQ = useCalendar(addDays(tarih, -180), addDays(tarih, 180))
  // Yazılı çalışmaları: takvimdeki yaklaşan yazılılardan hazır etütler; kimin Cumartesi geldiği son dört programdan anlaşılır
  const [yzAc, setYzAc] = useState(false)
  const [yzSonuc, setYzSonuc] = useState<YaziliSonuc | null>(null)
  // Kaydedilince ya da başka programa geçince yerleştirme sonucu ve "YENİ" işaretleri kalkar
  useEffect(() => {
    if (!dirty) setYzSonuc(null)
  }, [dirty])
  const coursesQ = useCourses()
  const atamaQ = useAssignments()
  const sabitQ = useSabitDersler()
  const sonHaftalarQ = useProgramHucreleri(addDays(tarih, -28), tarih)
  const [dnAc, setDnAc] = useState<(Omit<EtutDeneme, 'id'> & { id?: string }) | 'yeni' | null>(null)
  // "GÖZETMEN" seçilen öğretmen: deneme penceresi onunla hazır açılır
  const [dnGozetmen, setDnGozetmen] = useState<{ id: string; name: string; ders: number } | null>(null)
  // Yoklama listesi eksikken kaydet (yayındaki program) / yayınla
  const [eksikOnay, setEksikOnay] = useState<'kaydet' | 'yayinla' | null>(null)

  const teachers = useMemo(
    () =>
      (people.data ?? [])
        .filter(isTeacherP)
        .map((p) => ({ id: p.id, name: p.full_name, branch: p.branch }))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    [people.data],
  )
  const kadOgr = useMemo(() => (students.data ?? []).filter((s) => kademeOf(s.grade) === kademe), [students.data, kademe])
  // Etüt öğrenci grupları (0062): açık kademenin grupları
  const gruplarQ = useEtutGruplari()
  const gruplar = useMemo(() => (gruplarQ.data ?? []).filter((g) => g.kademe === kademe), [gruplarQ.data, kademe])
  const stName = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, `${s.full_name} (${s.class_name})`])), [students.data])
  const tid = (name: string) => teachers.find((t) => t.name.toLocaleLowerCase('tr') === name.trim().toLocaleLowerCase('tr'))?.id ?? null

  // Sunucudaki program → taslak (kaydedilmemiş değişiklik yoksa)
  const serverKey = `${tarih}|${kademe}|${gun?.id ?? ''}|${hucreQ.dataUpdatedAt}`
  useEffect(() => {
    if (dirty) return
    if (gun && !hucreQ.data) return
    const hucreler: Hucre[] = (hucreQ.data ?? []).map((h) => ({
      ders: h.ders,
      teacher_id: h.teacher_id,
      teacher_name: h.teacher_name,
      tur: h.tur,
      konu: h.konu,
      salon: h.salon,
      aciklama: h.aciklama,
      talep_id: h.talep_id,
      ogrenciler: h.etut_ogrenciler.map((o) => o.student_id),
    }))
    setDraft({
      saatler: gun ? gun.saatler : baslangicSaatleri(gunler.data ?? [], kademe, varsayilan(kademe)),
      hucreler,
      rows: [...new Set(hucreler.map((h) => h.teacher_name))],
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey, dirty, gunler.data, draft === null])

  const change = (f: (d: Draft) => Draft) => {
    setDraft((d) => (d ? f(d) : d))
    setDirty(true)
  }
  const switchTo = (t: string, k: Kademe) => {
    if (t === tarih && k === kademe) return // aynı seçim: taslak boşaltılmaz (yeniden yüklenmeyeceği için ekran takılırdı)
    if (dirty && !window.confirm('Kaydedilmemiş değişiklikler kaybolacak. Devam edilsin mi?')) return
    setDirty(false)
    setDraft(null)
    setTarih(t)
    setKademe(k)
  }

  if (!draft || people.isLoading || students.isLoading) return <p className="m">Yükleniyor…</p>
  // Satırlar: bu programda kaydı olanlar + bu kademede derse girenler (ders programından; iki kademede dersi olan ikisinde de).
  // "Diğer kademeyi de göster" açıksa bütün öğretmenler.
  // Etüt sınıfı: her çizimde taslaktan hesaplanır, kayıtta programa yazılır. Ayar/çıkarılanlar/diğer kademe yüklenmeden
  // hesaplanmaz (yarım veriyle yanlış dağıtım kaydedilmesin); tablo yoksa ya da okunamazsa program eskisi gibi çalışır.
  const esAyar = esAyarQ.data ?? null
  const esHazir = esAyarQ.isSuccess && haricQ.isSuccess && (!digerGun || digerQ.isSuccess)
  const esAktif = esHazir && esAcik(esAyar)
  const esSira = new Map((students.data ?? []).map((s) => [s.id, `${s.class_name} ${s.full_name}`]))
  const esHavuz = esAktif
    ? esAyar!.ogretmenler.map((id) => teachers.find((t) => t.id === id)).filter((t): t is (typeof teachers)[number] => !!t).map((t) => ({ id: t.id, name: t.name }))
    : []
  const esDiger: DigerHucre[] = digerGun
    ? (digerQ.data ?? []).flatMap((h) => {
        const saat = digerGun.saatler[h.ders - 1]
        return saat ? [{ saat, teacher_id: h.teacher_id, teacher_name: h.teacher_name, tur: h.tur, konu: h.konu, aciklama: h.aciklama, ogrenciSayisi: h.etut_ogrenciler.length }] : []
      })
    : []
  // Deneme (0121): denemeler ve sınıflar yüklenmeden uygulanmaz (yarım veriyle hücre silinmesin); tablo yoksa eskisi gibi
  const dnHazir = denemeQ.isSuccess && digerDenemeQ.isSuccess && classesQ.isSuccess
  const denemeler = dnHazir ? denemeQ.data : []
  const digerDenemeler = dnHazir ? digerDenemeQ.data : []
  const sinifOgr = new Map<string, string[]>()
  for (const s of students.data ?? []) if (s.class_id) sinifOgr.set(s.class_id, [...(sinifOgr.get(s.class_id) ?? []), s.id])
  const sinifAdi = new Map((classesQ.data ?? []).map((c) => [c.id, c.name]))
  const dnUygula = (hucreler: Hucre[], liste: EtutDeneme[] = denemeler) =>
    denemeUygula({
      hucreler,
      denemeler: liste,
      saatler: draft.saatler,
      sinif: (id) => (sinifAdi.has(id) ? { ad: sinifAdi.get(id)!, ogrenciler: sinifOgr.get(id) ?? [] } : null),
      ogretmen: (id) => teachers.find((t) => t.id === id) ?? null,
      diger: digerDenemeler,
    })
  const dn = dnHazir ? dnUygula(draft.hucreler) : null
  const temel = dn ? dn.hucreler : draft.hucreler
  const esGirdi = (hucreler: Hucre[], yeniden = false) =>
    etutSinifiPlani({
      hucreler: dnHazir ? dnUygula(hucreler).hucreler : hucreler,
      saatler: draft.saatler,
      diger: esDiger,
      ayar: esAyar!,
      havuz: esHavuz,
      haric: haricQ.data ?? new Set(),
      sira: (id) => esSira.get(id) ?? id,
      yeniden,
      mesgulOgr: dn?.mesgulOgr,
    })
  const esPlan = esAktif ? esGirdi(draft.hucreler) : null
  // Etüt sınıfı kapatıldıysa eski etüt sınıfı hücreleri bir sonraki kayıtta kalkar
  const gorunen = esPlan ? esPlan.hucreler : esHazir && esAyar && !esAktif ? temel.filter((h) => !esMi(h)) : temel
  const esDegisti = hucreImza(gorunen) !== hucreImza(draft.hucreler)
  // Takvim: bu Cumartesinin denemeleri (öneri) ve takvimde tarihi değişen bağlı denemeler
  const siniflarOf = (k: Kademe) =>
    (classesQ.data ?? [])
      .filter((c) => kademeOf(c.grade) === k && c.active !== false && (sinifOgr.get(c.id)?.length ?? 0) > 0)
      .map((c) => ({ id: c.id, ad: c.name, ogrenci: sinifOgr.get(c.id)!.length }))
  const kademeSiniflar = siniflarOf(kademe)
  const evSiniflar = (e: CalEvent) => {
    const hepsi = kademeSiniflar.map((c) => c.id)
    if (e.target === 'okul' || (e.target === 'kademe' && e.level === kademe)) return hepsi
    if (e.target !== 'sinif') return []
    const ids = new Set([...(e.class_ids ?? []), ...(e.class_id ? [e.class_id] : [])])
    return hepsi.filter((id) => ids.has(id))
  }
  const takvim = takvimQ.data ?? []
  const dnOneriler = dnHazir
    ? takvim.filter((e) => e.type === 'deneme' && !e.taslak && e.starts_on <= tarih && e.ends_on >= tarih && evSiniflar(e).length && ![...denemeler, ...digerDenemeler].some((d) => d.takvim_id === e.id))
    : []
  const dnTasinan = takvimQ.isSuccess
    ? denemeler.flatMap((d) => {
        if (!d.takvim_id) return []
        const ev = takvim.find((e) => e.id === d.takvim_id)
        return !ev || ev.starts_on > tarih || ev.ends_on < tarih ? [{ d, ev: ev ?? null }] : []
      })
    : []
  // Yazılı çalışmaları: hazır olmadan (yarım veriyle yanlış öğretmen önerilmesin) gösterilmez
  const dersAdi = new Map((coursesQ.data ?? []).map((c) => [c.id, c.name]))
  const yzHazir = tarih >= today && dnHazir && esHazir && takvimQ.isSuccess && coursesQ.isSuccess && atamaQ.isSuccess && !sabitQ.isPending && !sonHaftalarQ.isPending && !kademeOgr.isPending
  const yzSiniflar = (classesQ.data ?? []).map((c) => ({ id: c.id, ad: c.name, grade: c.grade ?? 0, ogrenciler: sinifOgr.get(c.id) ?? [] }))
  const yzCalismalar = yzHazir
    ? yaziliCalismalari(
        takvim
          .filter((e) => e.type === 'yazili' && !e.taslak)
          .map((e) => ({ title: e.title, starts_on: e.starts_on, ders: e.course_id ? dersAdi.get(e.course_id) : null, class_ids: evSiniflar(e) })),
        yzSiniflar,
        tarih,
      )
    : []
  const yzGorunen = temel.filter((h) => !esMi(h))
  // Geçmiş hiç yoksa kimin geldiği bilinmez (boş küme): tek kart eklenince öbür öğretmenler "gelmiyor" sayılmasın
  const yzGecmis = new Set([...(esAyar?.ogretmenler ?? []), ...(sonHaftalarQ.data ?? []).flatMap((h) => (h.teacher_id ? [h.teacher_id] : []))])
  const yzBaglam: YaziliBaglam = {
    calismalar: yzCalismalar,
    ogretmenler: teachers,
    atamalar: (atamaQ.data ?? []).map((a) => ({ class_id: a.class_id, teacher_id: a.teacher_id, ders: dersAdi.get(a.course_id) ?? '' })),
    gelen: yzGecmis.size ? new Set([...yzGecmis, ...[...yzGorunen, ...esDiger].flatMap((h) => (h.teacher_id && h.tur === 'etut' ? [h.teacher_id] : []))]) : yzGecmis,
    mesgulOgr: dn?.mesgulOgr,
    // Aynı gün diğer kademede, saati çakışan etüt ya da işi olan öğretmen dolu sayılır
    ogretmenDolu: (ad, ders) => {
      const s = draft.saatler[ders - 1]
      return !!s && esDiger.some((h) => !esMi(h) && h.teacher_name.trim().toLocaleLowerCase('tr') === ad.trim().toLocaleLowerCase('tr') && h.saat.bas < s.bit && s.bas < h.saat.bit)
    },
    gruplu: new Set((sabitQ.data ?? []).filter((s) => s.aktif && s.kademe === kademe).map((s) => s.grade)),
  }
  const yzYaz = (hucreler: Hucre[]) => change((x) => ({ ...x, rows: [...new Set([...x.rows, ...hucreler.map((h) => h.teacher_name)])], hucreler }))
  // Varsayılan oturumlar: Gözetmen Bul'da o gün sınav varsa onun saatleri, yoksa okulun düzeni (LGS / TYT)
  const sablon = () => (gozetmenBulQ.data?.oturumlar ?? dnSablon(kademe === 'ortaokul' ? 'lgs' : 'tyt')).map((o) => ({ ...o, gozetmen: {} }))
  const dnSinifAd = (d: { class_ids: string[] }) => d.class_ids.map((id) => sinifAdi.get(id) ?? '?').join(', ')
  const kirli = dirty || esDegisti
  const kademeAdlari = teachers.filter((t) => kademeOgr.data?.[kademe].has(t.id)).map((t) => t.name)
  const rows = [...new Set([...draft.rows, ...kademeAdlari, ...gorunen.filter((h) => esMi(h) || denemeHucresiMi(h)).map((h) => h.teacher_name), ...(hepsi ? teachers.map((t) => t.name) : [])])].sort((a, b) =>
    a.localeCompare(b, 'tr'),
  )
  const cellOf = (name: string, ders: number) =>
    gorunen.find((h) => h.ders === ders && h.teacher_name.trim().toLocaleLowerCase('tr') === name.trim().toLocaleLowerCase('tr'))
  const issues = sorunlar(gorunen, (id) => stName.get(id) ?? 'Öğrenci', gruplar)
  const cakisma = issues.filter((i) => i.tur === 'cakisma')
  // Etüt sınıfının iki öğretmeni aynı sınıfta olabilir (kalabalık saat): yalnız ikisi de etüt sınıfıysa uyarı yok
  const esAdlari = (ders: number) => new Set(gorunen.filter((h) => esMi(h) && h.ders === ders).map((h) => h.teacher_name))
  for (const c of salonCakismalari(gorunen))
    if (!c.ogretmenler.every((o) => esAdlari(c.ders).has(o))) issues.push({ ciddi: false, text: `${c.salon} ${c.ders}. derste iki etüde yazılmış (${c.ogretmenler.join(', ')}).` })
  for (const s of esPlan?.saatler ?? [])
    if (s.eksik) issues.push({ ciddi: false, text: `Etüt sınıfı ${s.ders}. ders: ${s.ogrenciler.length} öğrenci için boş havuz öğretmeni yetmiyor (${s.eksik} eksik).` })
  // Deneme hazırlığı: listesi olmayan gözetmen ve sınıf, kaydedilmemiş değişiklik, yayınlanmamış program
  const dnSinif = (id: string) => (sinifAdi.has(id) ? { ad: sinifAdi.get(id)!, ogrenciler: sinifOgr.get(id) ?? [] } : null)
  const listesizGz = dnHazir && tarih >= today ? listesizGozetmenler(gorunen, [...denemeler, ...digerDenemeler]) : []
  const listesizSn = dnHazir && tarih >= today ? denemeler.map((d) => ({ d, sinif: listesizSiniflar(gorunen, d, dnSinif) })).filter((x) => x.sinif.length) : []
  const eksikVar = listesizGz.length + listesizSn.length > 0
  const gozetmenAc = (g: { teacher_name: string; ders: number }) => {
    const id = tid(g.teacher_name)
    if (!id) return toast(`${g.teacher_name} kayıtlı öğretmen değil; yoklama listesi açılamaz.`, 'warn')
    // O saatte denemesi olan kayıt varsa o açılır; yoksa takvimdeki deneme; o da yoksa boş pencere
    // Önce listesi eksik olan; sonra o saatte gözetmeni boş oturumu olan (ikinci oturumun gözetmeni) → aynı sınava ikinci kayıt açılmaz
    const oSaatte = denemeler.filter((d) => denemeDersleri(d, draft.saatler).has(g.ders))
    const denk =
      oSaatte.find((d) => listesizSn.some((x) => x.d.id === d.id)) ??
      oSaatte.find((d) => d.oturumlar.some((o) => oturumDersleri(o, draft.saatler).includes(g.ders) && d.class_ids.some((c) => !o.gozetmen[c])))
    const oneri = dnOneriler[0]
    setEdit(null)
    setDnGozetmen({ id, name: g.teacher_name, ders: g.ders })
    setDnAc(denk ?? (oneri ? { tarih, kademe, ad: oneri.title.slice(0, 80), takvim_id: oneri.id, class_ids: evSiniflar(oneri), oturumlar: sablon() } : 'yeni'))
  }
  const dnKapat = () => {
    setDnAc(null)
    setDnGozetmen(null)
  }
  const hazirMetni = denemeler
    .map((d) => {
      const l = gorunen.filter((h) => denemeYoklamaMi(h) && h.konu?.startsWith(`Deneme · ${d.ad}`))
      return `${dnSinifAd(d)} · ${l.map((h) => `${h.teacher_name} (${h.ogrenciler.length} öğrenci)`).join(', ')}`
    })
    .join(' · ')
  for (const u of dn?.uyarilar ?? []) issues.push({ ciddi: false, text: u })
  if (dn?.cikarilan.length)
    issues.push({
      ciddi: false,
      tur: 'bilgi',
      text: `Denemeyle çakışan ${dn.cikarilan.length} etütten denemedeki öğrenciler bu Cumartesi çıkarıldı: ${dn.cikarilan
        .slice(0, 8)
        .map((c) => `${c.ders}. ders ${c.teacher_name}${c.silindi ? ' (kalktı)' : ` (${c.ogrenci} öğrenci)`}`)
        .join(', ')}${dn.cikarilan.length > 8 ? '…' : ''}. Haftalık sabit ders listesi değişmez.`,
    })
  if (esDegisti && !dirty)
    issues.push({
      ciddi: false,
      tur: 'bilgi',
      text: `${denemeler.length ? 'Deneme ve etüt sınıfı' : 'Etüt sınıfı'} programın son haline göre güncellendi. Programa yazmak için "Kaydet"e bas.`,
    })
  const esSalonlari = esAktif ? new Set([esAyar!.salon, esAyar!.salon2 ?? ''].map((x) => x.trim().toLocaleLowerCase('tr')).filter(Boolean)) : new Set<string>()
  const salonlar = salonlariOku(ayar.list('etut.salonlar')).filter((s) => !esSalonlari.has(s.ad.trim().toLocaleLowerCase('tr')))
  const duzeyOf = new Map((students.data ?? []).map((s) => [s.id, s.grade]))
  function salonlariDagit() {
    // Etüt sınıfı hücreleri ve sınıfı dağıtıma girmez
    const asil = draft!.hucreler.filter((h) => !esMi(h))
    const r = salonDagit(asil, salonlar, (id) => duzeyOf.get(id), gruplar, { hepsi: salonHepsi })
    const yeni = new Map(asil.map((h, i) => [h, r.salonlar[i] ?? null]))
    if (r.degisen) change((x) => ({ ...x, hucreler: x.hucreler.map((h) => (h.tur === 'etut' && yeni.has(h) ? { ...h, salon: yeni.get(h) ?? null } : h)) }))
    setSalonAc(false)
    const eksik = r.atanamayan.length ? ` ${r.atanamayan.length} etüde sınıf kalmadı: ${r.atanamayan.map((a) => `${a.ders}. ders ${a.teacher_name}`).join(', ')}.` : ''
    toast(r.degisen ? `${r.degisen} etüdün sınıfı yazıldı. Kontrol edip "Kaydet"e bas.${eksik}` : `Değişen sınıf yok.${eksik}`, r.atanamayan.length ? 'warn' : 'spark')
  }
  const sh = saatHatasi(draft.saatler)
  const bekleyen = (talepler.data ?? []).filter((t) => t.durum === 'bekliyor')
  const serverCell = (name: string, ders: number) =>
    (hucreQ.data ?? []).find((h) => h.ders === ders && h.teacher_name.trim().toLocaleLowerCase('tr') === name.trim().toLocaleLowerCase('tr'))

  async function save(onayli = false, eksikOk = false): Promise<string | null> {
    if (sh) return toast(sh, 'warn'), null
    if (gun?.durum === 'yayinda' && eksikVar && !eksikOk) return setEksikOnay('kaydet'), null
    const serious = issues.filter((i) => i.ciddi)
    if (serious.length) return toast(serious[0]!.text, 'warn'), null
    if (cakisma.length && !onayli) return setOnay('kaydet'), null
    setBusy(true)
    try {
      const id = await etutKaydet(gun?.id ?? null, { tarih, kademe, saatler: draft!.saatler, hucreler: gorunen })
      setDirty(false)
      await refresh()
      toast(gun?.durum === 'yayinda' ? 'Kaydedildi. Veliye bildirim gitmedi; hazır olunca "Değişiklikleri bildir"e bas.' : 'Taslak kaydedildi')
      return id
    } catch (e) {
      toast((e as Error).message, 'warn')
      return null
    } finally {
      setBusy(false)
    }
  }
  async function publish(onayli = false, eksikOk = false) {
    if (eksikVar && !eksikOk) return setEksikOnay('yayinla')
    if (cakisma.length && !onayli) return setOnay('yayinla')
    const id = kirli || !gun ? await save(onayli, true) : gun.id
    if (!id) return
    if (!onayli && !window.confirm('Program yayınlansın mı? Etüdü olan öğrenci ve velilere bildirim gider.')) return
    try {
      await etutRpc('etut_yayinla', id)
      await refresh()
      toast('Program yayınlandı')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  // Yayındaki program: kayıtlar sessiz; değişen öğrencilere ve velilerine tek bildirim (0118)
  async function bildir() {
    if (!gun) return
    const id = kirli ? await save() : gun.id
    if (!id) return
    try {
      const n = await etutDegisiklikleriBildir(id)
      await refresh()
      toast(n ? `${n} öğrenciye ve velisine bildirim gitti` : 'Bildirilecek değişiklik yok')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  async function remove() {
    if (!gun) return
    if (!window.confirm(gun.durum === 'yayinda' ? 'Yayındaki program silinsin mi? Öğrenci ve velilere "iptal" bildirimi gider.' : 'Taslak program silinsin mi?')) return
    try {
      await etutRpc('etut_sil', gun.id)
      setDirty(false)
      setDraft(null)
      await refresh()
      toast('Program silindi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }
  async function downloadPdf(bicim: PdfBicim) {
    setPdfHazir(bicim)
    try {
      const m = await import('@/lib/etutPdf')
      const uret = bicim === 'klasik' ? (await import('@/lib/etutPdfKlasik')).etutPdfKlasik : bicim === 'ogretmen' ? m.etutPdfOgretmen : bicim === 'telefon' ? m.etutPdfTelefon : m.etutPdf
      // Sınıfın ya da etüt grubunun tamamı yazılan etütte adlar tek tek değil, "5/A (tüm sınıf)" / grup adı olarak yazılır
      const siniflar = new Map<string, string[]>()
      for (const s of kadOgr) siniflar.set(s.class_name, [...(siniflar.get(s.class_name) ?? []), s.id])
      const kisaAd = (id: string) => (stName.get(id) ?? '').replace(/ \(.*/, '')
      const blob = await uret({
        school: school.data?.name ?? KURUM.ad,
        title: `${KADEME_TR[kademe]} · ${new Date(`${tarih}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' })}`,
        durum: gun?.durum === 'yayinda' ? 'Yayında' : 'Taslak',
        saatler: draft!.saatler,
        // Ekrandaki satırların hepsi: kademede derse girip bu programda boş olan öğretmen de adıyla yazılır
        satirlar: rows.map((r) => ({
          ogretmen: r,
          hucreler: DERSLER.map((d) => {
            const h = cellOf(r, d)
            if (!h) return null
            if (gorevKutusuMu(h)) return { tur: 'mesgul' as const, aciklama: h.konu!.trim(), renk: null }
            return h.tur === 'mesgul'
              ? { tur: 'mesgul' as const, aciklama: mesgulMetni(h), renk: mesgulRenk(h.aciklama) }
              : {
                  tur: 'etut' as const,
                  konu: h.konu ?? '',
                  salon: h.salon ?? '',
                  ogrenciler: ogrenciOzeti(h.ogrenciler, siniflar, gruplar, kisaAd),
                  // Öğretmen ve telefon sayfalarında adlar tek tek, alfabetik
                  adlar: h.ogrenciler.map(kisaAd).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr')),
                  sayi: h.ogrenciler.length,
                }
          }),
        })),
        printed: new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }),
        logo: ayar.bool('rapor.logo'),
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Etut-Programi${PDF_BICIM[bicim].dosya}_${kademe}_${tarih}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      setPdfSecim(false)
    } catch {
      toast('PDF oluşturulamadı.', 'warn')
    }
    setPdfHazir(null)
  }
  function placeTalep(t: EtutTalep) {
    const name = teachers.find((x) => x.id === t.teacher_id)?.name ?? t.teacher_name
    const d = yerlesimOner(draft!.hucreler.filter((h) => !esMi(h)), name, t.ogrenciler, t.istenen_ders)
    if (!d) return toast(`${name} için bu programda uygun boş ders yok (öğretmen ya da öğrenciler dolu).`, 'warn')
    change((x) => ({
      ...x,
      rows: x.rows.includes(name) ? x.rows : [...x.rows, name],
      hucreler: [...x.hucreler, { ders: d, teacher_id: t.teacher_id, teacher_name: name, tur: 'etut', konu: t.konu, salon: null, aciklama: t.aciklama, talep_id: t.id, ogrenciler: t.ogrenciler }],
    }))
    toast(`${name} · ${d}. derse yerleştirildi. Kaydetmeyi unutma.`, 'spark')
  }
  async function rejectTalep(t: EtutTalep) {
    const not = window.prompt(`"${t.konu}" talebini reddetme gerekçesi (öğretmene gider):`)
    if (!not) return
    try {
      await etutTalepReddet(t.id, not)
      await refresh()
      toast('Talep reddedildi; öğretmene bildirildi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
  }

  const sats = cumartesiler(today, 8)
  const pastSats = [...new Set((gunler.data ?? []).map((g) => g.tarih))].filter((t) => !sats.includes(t)).sort().reverse().slice(0, 8)
  const editing = edit ? (cellOf(edit.teacher, edit.ders) ?? null) : null

  return (
    <>
      <header className="page-intro">
        <span className="label">Rehberlik · Cumartesi</span>
        <h1 className="hd">Etüt</h1>
        <p className="m">Öğretmen × ders saati planını hazırla, öğretmenlerin etüt taleplerini yerleştir, yayınla. Yayınlanan program veli ve öğrenciye görünür; sonraki kayıtlar bildirim göndermez, hazır olunca "Değişiklikleri bildir"e bas. Cuma 18.00’de etüdü olan herkese yarının programı hatırlatılır.</p>
      </header>

      {/* S38: yapışkan eylem çubuğu yalnız program ve talepler boyunca; Gruplar kartının üstünü örtmez */}
      <div className="et-plan">
      <section className="card et-card">
        <div className="et-bar">
          <label className="field">
            Cumartesi
            <select value={tarih} onChange={(e) => switchTo(e.target.value, kademe)}>
              {sats.map((t) => (
                <option key={t} value={t}>
                  {trDW(t)}
                  {(gunler.data ?? []).some((g) => g.tarih === t) ? ' •' : ''}
                </option>
              ))}
              {pastSats.length > 0 && (
                <optgroup label="Geçmiş">
                  {pastSats.map((t) => (
                    <option key={t} value={t}>
                      {trDW(t)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <div className="seg" role="group" aria-label="Kademe">
            {(['ortaokul', 'lise'] as Kademe[]).map((k) => (
              <button key={k} aria-pressed={kademe === k} className={kademe === k ? 'hwon' : ''} onClick={() => switchTo(tarih, k)}>
                {KADEME_TR[k]}
              </button>
            ))}
          </div>
          <span className={`chip ${gun?.durum === 'yayinda' ? 'up' : 'n'}`}>{!gun ? 'Yeni program' : gun.durum === 'yayinda' ? 'Yayında' : 'Taslak'}</span>
          {kirli && <span className="chip gold">Kaydedilmemiş değişiklik</span>}
        </div>

        <div className="et-saat">
          <button className="btn sm" onClick={() => setSaatAc(!saatAc)} aria-expanded={saatAc}>
            <Icon name="cal" size={15} /> Ders saatleri: {draft.saatler.map((s) => `${s.bas}–${s.bit}`).join(' · ')}
          </button>
          {saatAc && (
            <div className="et-saatler">
              {draft.saatler.map((s, i) => (
                <div key={i} className="et-saatrow">
                  <b>{i + 1}. ders</b>
                  <input type="time" aria-label={`${i + 1}. ders başlangıç`} value={s.bas} onChange={(e) => change((x) => ({ ...x, saatler: x.saatler.map((y, j) => (j === i ? { ...y, bas: e.target.value } : y)) }))} />
                  <input type="time" aria-label={`${i + 1}. ders bitiş`} value={s.bit} onChange={(e) => change((x) => ({ ...x, saatler: x.saatler.map((y, j) => (j === i ? { ...y, bit: e.target.value } : y)) }))} />
                </div>
              ))}
              <button className="btn sm" onClick={() => change((x) => ({ ...x, saatler: varsayilan(kademe).map((y) => ({ ...y })) }))}>
                Varsayılana dön
              </button>
              {sh && <p className="err">{sh}</p>}
            </div>
          )}
        </div>

        {dnHazir && tarih >= today && (denemeler.length > 0 || listesizGz.length > 0) && (
          <div className={`dn-hazirlik${eksikVar || kirli || gun?.durum !== 'yayinda' ? '' : ' tamam'}`} data-testid="deneme-hazirlik" role="status">
            <b>{eksikVar || kirli || gun?.durum !== 'yayinda' ? 'Deneme yoklaması için kalanlar' : 'Deneme yoklaması hazır'}</b>
            <ul>
              {listesizGz.map((g) => (
                <li key={g.teacher_name}>
                  <Icon name="warn" size={16} />
                  <span>
                    <b>{g.teacher_name}</b> gözetmen yazılmış, yoklama listesi yok.
                  </span>
                  <button className="btn sm pri" onClick={() => gozetmenAc(g)}>
                    Sınıfını seç
                  </button>
                </li>
              ))}
              {listesizSn.map((x) => (
                <li key={x.d.id}>
                  <Icon name="warn" size={16} />
                  <span>
                    <b>{x.sinif.map((c) => sinifAdi.get(c)).join(', ')}</b> için {x.d.oturumlar[0]?.ad ?? 'ilk oturum'} gözetmeni yok ya da o saatte dolu.
                  </span>
                  <button className="btn sm pri" onClick={() => setDnAc(x.d)}>
                    Gözetmen seç
                  </button>
                </li>
              ))}
              {!eksikVar && denemeler.length > 0 && (
                <li>
                  <Icon name="check" size={16} />
                  <span>{hazirMetni}</span>
                </li>
              )}
              {kirli ? (
                <li>
                  <Icon name="warn" size={16} />
                  <span>Değişiklikler kaydedilmedi.</span>
                  {!eksikVar && (
                    <button className="btn sm pri" onClick={() => save()} disabled={busy}>
                      Programı kaydet
                    </button>
                  )}
                </li>
              ) : (
                gun?.durum !== 'yayinda' && (
                  <li>
                    <Icon name="warn" size={16} />
                    <span>Program yayınlanmadı. Yayınlanmadan öğretmen listeyi göremez.</span>
                  </li>
                )
              )}
            </ul>
          </div>
        )}
        {dnOneriler.map((e) => (
          <div key={e.id} className="dn-takvim" data-testid="deneme-takvim">
            <Icon name="cal" size={20} />
            <div>
              <b>
                Takvimde bu Cumartesi deneme var: {e.title} ({dnSinifAd({ class_ids: evSiniflar(e) })})
              </b>
              <span className="m">
                Programa eklersen öğrenciler deneme saatlerinde meşgul sayılır, yoklamayı her oturumun gözetmeni alabilir.
                {(() => {
                  const baska = (takvimBagQ.data ?? []).find((b) => b.takvim_id === e.id && b.tarih !== tarih)
                  return baska ? ` Şu an ${trDW(baska.tarih)} programında ekli.` : ''
                })()}
              </span>
            </div>
            <button className="btn sm pri" onClick={() => setDnAc({ tarih, kademe, ad: e.title.slice(0, 80), takvim_id: e.id, class_ids: evSiniflar(e), oturumlar: sablon() })}>
              Programa ekle
            </button>
          </div>
        ))}
        {dnTasinan.map(({ d, ev }) => (
          <div key={d.id} className="dn-takvim uyar" data-testid="deneme-tasindi">
            <Icon name="warn" size={20} />
            <div>
              <b>
                Takvimde "{d.ad}" {ev ? `${trDW(ev.starts_on)} tarihine taşındı` : 'artık bu Cumartesi değil'}.
              </b>
              <span className="m">Bu Cumartesiden kaldırırsan öğrenciler yeniden etüde yazılabilir; gözetmenlik ve deneme yoklaması "Kaydet"te kalkar.</span>
            </div>
            <button
              className="btn sm"
              onClick={async () => {
                try {
                  await etutDenemeKaydet(profile!.school_id!, { ...d, takvim_id: null })
                  await Promise.all([denemeQ.refetch(), takvimBagQ.refetch()])
                } catch (x) {
                  toast((x as Error).message, 'warn')
                }
              }}
            >
              Burada kalsın
            </button>
            <button
              className="btn sm pri"
              onClick={async () => {
                try {
                  await etutDenemeSil(d.id)
                  await Promise.all([denemeQ.refetch(), takvimBagQ.refetch()])
                  toast('Deneme bu Cumartesiden kaldırıldı. Kontrol edip "Kaydet"e bas.', 'spark')
                } catch (x) {
                  toast((x as Error).message, 'warn')
                }
              }}
            >
              Bu Cumartesiden kaldır
            </button>
          </div>
        ))}
        {yzCalismalar.length > 0 && (
          <YaziliKutusu
            baglam={yzBaglam}
            siniflar={yzSiniflar}
            gorunen={yzGorunen}
            taslak={draft.hucreler}
            sonuc={yzSonuc}
            onChange={(hucreler, sonuc) => {
              if (hucreler !== draft.hucreler) yzYaz(hucreler)
              setYzSonuc(sonuc)
            }}
            onListe={() => setYzAc(true)}
          />
        )}
        <div className="tbl et-tbl">
          <table>
            <thead>
              <tr>
                <th>Öğretmen</th>
                {DERSLER.map((d) => (
                  <th key={d}>
                    {d}. ders
                    <span className="et-th">
                      {draft.saatler[d - 1]?.bas}–{draft.saatler[d - 1]?.bit}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {denemeler.map((dm) => {
                return (
                  <tr key={dm.id} className="et-dn-satir" data-testid="deneme-satir">
                    <td>
                      <b>Deneme</b>
                      <span className="m">
                        {dm.ad} · {dnSinifAd(dm)}
                      </span>
                    </td>
                    <td colSpan={DERSLER.length}>
                      <div className="dn-oturumlar">
                        {dm.oturumlar.map((o, oi) => {
                          const ds = oturumDersleri(o, draft.saatler)
                          return (
                            <button key={oi} className="et-cell dn-ozet" aria-label={`Deneme ${dm.ad} ${o.ad}`} onClick={() => setDnAc(dm)}>
                              <b>
                                {o.ad} · {oturumSaati(o)} <span className="m">({o.sure} dk)</span>
                              </b>
                              <span className="m">
                                {dm.class_ids.map((c) => `${sinifAdi.get(c) ?? '?'} → ${teachers.find((t) => t.id === o.gozetmen[c])?.name ?? 'gözetmen seçilmedi'}`).join(' · ')}
                              </span>
                              <span className="m">
                                {ds.length ? `${ds[0]}${ds.length > 1 ? `–${ds.at(-1)}` : ''}. ders meşgul` : 'Ders saatleri dışında'}
                                {' · yoklamayı gözetmen alır'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {esPlan && (
                <tr className="et-es-satir" data-testid="es-satir">
                  <td>
                    <b>Etüt sınıfı</b>
                    <span className="m">{esAyar!.salon} · otomatik</span>
                  </td>
                  {esPlan.saatler.map((s) => (
                    <td key={s.ders}>
                      <button className={`et-cell es-ozet${s.ogrenciler.length ? '' : ' bos'}${s.eksik ? ' eksik' : ''}`} aria-label={`Etüt sınıfı ${s.ders}. ders`} onClick={() => setEsSaat(s.ders)}>
                        {s.ogrenciler.length ? (
                          <>
                            <b>{s.ogrenciler.length} öğrenci</b>
                            <span className="m">{s.ogretmenler.join(' + ') || 'Öğretmen yok'}</span>
                            {s.eksik > 0 && <span className="es-uyari">Boş öğretmen yetmiyor</span>}
                            {s.ogretmenler.length > 1 && <span className="es-uyari">Kalabalık · {s.ogretmenler.length} öğretmen</span>}
                          </>
                        ) : (
                          <span className="m">Boş öğrenci yok</span>
                        )}
                      </button>
                    </td>
                  ))}
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r}>
                  <td>
                    <b>{r}</b>
                  </td>
                  {DERSLER.map((d) => {
                    const h = cellOf(r, d)
                    const es = !!h && esMi(h)
                    const dh = !!h && denemeHucresiMi(h)
                    // Deneme hücresi programın türettiği hücredir: tıklayınca denemenin penceresi açılır
                    const dnSahibi = dh ? (denemeler.find((x) => denemeDersleri(x, draft.saatler).has(d)) ?? null) : null
                    // Deneme yoklaması tek gözetmen kutusu gibi görünür: oturum + sınıf + yoklama listesi (yoklamayı sınıfın bütün gözetmenleri alır)
                    const yk = !!h && denemeYoklamaMi(h)
                    const ykOturum = yk ? (dnSahibi?.oturumlar.find((o) => oturumDersleri(o, draft.saatler).includes(d)) ?? null) : null
                    return (
                      <td key={d}>
                        <button
                          className={`et-cell ${h ? (gorevKutusuMu(h) ? 'busy' : h.tur === 'mesgul' ? `busy ${mesgulRenk(h.aciklama) ?? ''}${dh ? ' dn' : ''}` : es ? 'etut es' : yk ? 'busy gozetmen dn yk' : dh ? 'etut dn' : 'etut') : ''}`}
                          aria-label={`${r} ${d}. ders`}
                          onClick={() => (es ? setEsSaat(d) : dnSahibi ? setDnAc(dnSahibi) : setEdit({ teacher: r, ders: d }))}
                        >
                          {!h ? (
                            <span className="m">+</span>
                          ) : yk ? (
                            <>
                              <span>
                                GÖZETMEN{ykOturum ? ` · ${ykOturum.ad} (${oturumSaati(ykOturum)})` : ''}
                                {h.salon ? ` · ${h.salon}` : ''}
                              </span>
                              <span className="m">Yoklama · {h.ogrenciler.length} öğrenci</span>
                            </>
                          ) : gorevKutusuMu(h) ? (
                            <span>{h.konu}</span>
                          ) : h.tur === 'mesgul' ? (
                            <span>{mesgulMetni(h)}</span>
                          ) : (
                            <>
                              {!es && yzSonuc?.yeni.has(hucreIzi(h)) && <span className="yz-yeni">YENİ</span>}
                              <b>{es ? `Etüt sınıfı${h.salon ? ` · ${h.salon}` : ''}` : h.konu}</b>
                              <span className="m">
                                {[h.salon, `${h.ogrenciler.length} öğrenci`].filter(Boolean).join(' · ')}
                              </span>
                            </>
                          )}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="m">
                    Henüz satır yok. Aşağıdan öğretmen ekle ya da bir talebi yerleştir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="et-tools">
          <select
            aria-label="Öğretmen satırı ekle"
            value=""
            onChange={(e) => e.target.value && change((x) => ({ ...x, rows: x.rows.includes(e.target.value) ? x.rows : [...x.rows, e.target.value] }))}
          >
            <option value="">+ Öğretmen satırı ekle</option>
            {teachers
              .filter((t) => !rows.includes(t.name))
              .map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
          </select>
          <button className="btn sm" onClick={() => setIce(true)}>
            <Icon name="up" size={15} /> İçe aktar (Excel, görsel, PDF)
          </button>
          <button className="btn sm" onClick={() => setSalonAc(true)}>
            <Icon name="spark" size={15} /> Sınıfları otomatik dağıt
          </button>
          {yzCalismalar.length > 0 && (
            <button className="btn sm" onClick={() => setYzAc(true)} data-testid="yazili-ac">
              <Icon name="book" size={15} /> Yazılı çalışmaları
            </button>
          )}
          {dnHazir && (
            <button className="btn sm" onClick={() => setDnAc('yeni')} data-testid="deneme-ekle">
              <Icon name="plus" size={15} /> Deneme ekle
            </button>
          )}
          <button className="btn sm" onClick={() => setEsAyarAc(true)} data-testid="es-ayar">
            <Icon name="users" size={15} /> Etüt sınıfı{esAktif ? `: ${esAyar!.salon}` : ''}
          </button>
          {esAktif && (
            <button
              className="btn sm"
              title="Elle seçilenler dahil bütün saatlerin öğretmenini yükü en az olana göre yeniden dağıtır"
              onClick={() => {
                change((x) => ({ ...x, hucreler: esGirdi(x.hucreler, true).hucreler }))
                toast('Etüt sınıfı öğretmenleri yeniden dağıtıldı. Kontrol edip "Kaydet"e bas.', 'spark')
              }}
            >
              Etüt sınıfını yeniden dağıt
            </button>
          )}
          <label className="et-check">
            <input type="checkbox" checked={hepsi} onChange={(e) => setHepsi(e.target.checked)} /> Diğer kademedeki öğretmenleri de göster
          </label>
        </div>
        <div className="et-issues" role="status">
          {issues.map((i, n) => (
            <p key={n} className={i.ciddi ? 'bad' : i.tur === 'bilgi' ? 'info' : ''}>
              <Icon name={i.tur === 'bilgi' ? 'users' : 'warn'} size={15} /> {i.text}
            </p>
          ))}
        </div>
      </section>

      <section className="card et-card">
        <h2 className="sec">
          Bekleyen etüt talepleri <span className="chip n">{bekleyen.length}</span>
        </h2>
        {bekleyen.length ? (
          <ul className="et-talepler">
            {bekleyen.map((t) => (
              <li key={t.id}>
                <div>
                  <b>{t.konu}</b> · {t.teacher_name}
                  <span className="m">
                    {t.ogrenciler.map((s) => stName.get(s) ?? 'Öğrenci').join(', ')}
                    {t.istenen_tarih ? ` · istenen: ${trDW(t.istenen_tarih)}` : ''}
                    {t.istenen_ders ? ` ${t.istenen_ders}. ders` : ''}
                  </span>
                  {t.aciklama && <span className="m">{t.aciklama}</span>}
                </div>
                <div className="btns">
                  <button className="btn sm pri" onClick={() => placeTalep(t)}>
                    Bu programa yerleştir
                  </button>
                  <button className="btn sm" onClick={() => rejectTalep(t)}>
                    Reddet
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m">Bekleyen talep yok.</p>
        )}
      </section>
      <div className="et-actions">
        {gun && (
          <button className="btn" onClick={remove} disabled={busy}>
            <Icon name="trash" size={16} /> Sil
          </button>
        )}
        <button className="btn" onClick={() => setPdfSecim(true)}>
          <Icon name="doc" size={16} /> PDF indir / yazdır
        </button>
        <button className="btn" onClick={() => save()} disabled={busy || (!kirli && !!gun)}>
          <Icon name="check" size={16} /> Kaydet
        </button>
        {gun?.durum === 'yayinda' ? (
          <button
            className="btn pri"
            onClick={() => setBildirOnay(true)}
            disabled={busy || (!kirli && !bekleyenBildirim.data)}
            title="Kayıtlar bildirim göndermez. Son bildirimden bu yana etüdü değişen öğrencilere ve velilerine tek bildirim gider."
          >
            <Icon name="bell" size={16} /> Değişiklikleri bildir{!kirli && bekleyenBildirim.data ? ` (${bekleyenBildirim.data} öğrenci)` : ''}
          </button>
        ) : (
          <button className="btn pri" onClick={() => publish()} disabled={busy}>
            <Icon name="right" size={16} /> Yayınla
          </button>
        )}
      </div>
      </div>

      <EtutGruplariBolum kademe={kademe} gruplar={gruplar} ogrenciler={kadOgr} />

      <BosSaatOnerileri
        tarih={tarih}
        kademe={kademe}
        saatler={draft.saatler}
        hucreler={gorunen.filter((h) => !esMi(h))}
        ogrenciler={dn?.mesgulOgr.size ? kadOgr.filter((s) => ![...denemeler, ...digerDenemeler].some((d) => s.class_id && d.class_ids.includes(s.class_id))) : kadOgr}
        ogretmenler={teachers}
        sinifOgretmen={kademeOgr.data?.sinif}
        onChange={(hucreler) => change((x) => ({ ...x, hucreler: [...hucreler, ...x.hucreler.filter(esMi)] }))}
      />

      {dnAc && (
        <DenemeModal
          key={typeof dnAc === 'string' ? dnAc : (dnAc.id ?? 'oneri')}
          kademe={kademe}
          tarih={tarih}
          tarihTR={trDW(tarih)}
          saatler={draft.saatler}
          deneme={dnAc === 'yeni' ? null : dnAc}
          gozetmenBul={gozetmenBulQ.data ?? null}
          siniflar={kademeSiniflar}
          digerSiniflar={siniflarOf(kademe === 'lise' ? 'ortaokul' : 'lise')}
          baskaDeneme={(id) => digerDenemeler.find((d) => d.class_ids.includes(id))?.ad ?? null}
          onBaska={(cid) => {
            const d = digerDenemeler.find((x) => x.class_ids.includes(cid))
            if (!d || (dirty && !window.confirm('Kaydedilmemiş değişiklikler kaybolacak. Devam edilsin mi?'))) return
            setDirty(false)
            setDraft(null)
            setKademe(d.kademe)
            setDnAc(d)
          }}
          onGozetmen={dnGozetmen}
          teachers={teachers}
          dolu={(aday) => {
            // Adayın çakışan etütleri çıkmış hâliyle; bu denemenin kendi gözetmenlikleri ve etüt sınıfı engel değil
            const digerleri = denemeler.filter((x) => x.id !== aday.id)
            const r = dnUygula(draft.hucreler, [...digerleri, { ...aday, id: aday.id ?? 'yeni', oturumlar: aday.oturumlar.map((o) => ({ ...o, gozetmen: {} })) }])
            return gozetmenDoluluk(r.hucreler, esDiger, draft.saatler, () => false)
          }}
          onClose={dnKapat}
          onSave={async (d) => {
            try {
              await etutDenemeKaydet(profile!.school_id!, d)
              await Promise.all([denemeQ.refetch(), takvimBagQ.refetch()])
              dnKapat()
              toast(`${d.ad}: program güncellendi. Kontrol edip "Kaydet"e bas; yoklama yayındaki programda gözetmene görünür.`, 'spark')
            } catch (e) {
              toast((e as Error).message, 'warn')
            }
          }}
          onSil={
            dnAc !== 'yeni' && dnAc.id
              ? async () => {
                  try {
                    await etutDenemeSil(dnAc.id!)
                    await Promise.all([denemeQ.refetch(), takvimBagQ.refetch()])
                    dnKapat()
                    toast('Deneme kaldırıldı. "Kaydet"e basınca gözetmenlik ve deneme yoklaması programdan kalkar.', 'spark')
                  } catch (e) {
                    toast((e as Error).message, 'warn')
                  }
                }
              : undefined
          }
        />
      )}
      {yzAc && (
        <YaziliCalismalariModal
          tarihTR={trDW(tarih)}
          saatler={draft.saatler}
          baglam={yzBaglam}
          gorunen={yzGorunen}
          taslak={draft.hucreler}
          onChange={yzYaz}
          onClose={() => setYzAc(false)}
        />
      )}
      {esAyarAc && (
        <EsAyarModal
          kademe={kademe}
          ayar={esAyar}
          teachers={teachers}
          kademeOgretmen={kademeOgr.data?.[kademe]}
          salonlar={salonAdlari(ayar.list('etut.salonlar'))}
          onClose={() => setEsAyarAc(false)}
          onSave={async (a) => {
            try {
              await etutSinifiAyarKaydet(profile!.school_id!, kademe, a)
              await refresh()
              setEsAyarAc(false)
              toast(a.aktif ? 'Etüt sınıfı ayarlandı. Programı kontrol edip "Kaydet"e bas.' : 'Etüt sınıfı kapatıldı. "Kaydet"e basınca programdan kalkar.', 'spark')
            } catch (e) {
              toast((e as Error).message, 'warn')
            }
          }}
        />
      )}
      {esSaat && esPlan && (
        <EsSaatModal
          ders={esSaat}
          saat={draft.saatler[esSaat - 1]}
          salon={esAyar!.salon}
          plan={esPlan}
          havuz={esHavuz}
          haric={haricQ.data ?? new Set()}
          ogrenciAdi={(id) => {
            const s = (students.data ?? []).find((x) => x.id === id)
            return { ad: s?.full_name ?? 'Öğrenci', sinif: s?.class_name ?? '' }
          }}
          onClose={() => setEsSaat(null)}
          onSec={(secilen) => {
            const d = esSaat
            change((x) => ({ ...x, hucreler: esOgretmenSec(x.hucreler, d, secilen, esAyar!.salon) }))
            setEsSaat(null)
            toast(secilen.length ? `${d}. ders etüt sınıfı: ${secilen.map((t) => t.name).join(', ')}. "Kaydet"e bas.` : `${d}. ders etüt sınıfı öğretmeni otomatik seçilecek. "Kaydet"e bas.`, 'spark')
          }}
          onHaric={async (sid, h) => {
            try {
              await etutSinifiHaricYaz({ school_id: profile!.school_id!, tarih, kademe, ders: esSaat, student_id: sid }, h)
              await haricQ.refetch()
            } catch (e) {
              toast((e as Error).message, 'warn')
            }
          }}
        />
      )}

      {salonAc && (
        <Modal
          title="Sınıfları otomatik dağıt"
          sub="Her etüt grubuna, o derste boş olan bir sınıf yazılır."
          onClose={() => setSalonAc(false)}
          footer={
            <>
              <button className="btn" onClick={() => setSalonAc(false)}>
                Vazgeç
              </button>
              <button className="btn pri" onClick={salonlariDagit} disabled={!salonlar.length}>
                Dağıt
              </button>
            </>
          }
        >
          <ul className="et-salon-kural">
            <li>Sabit etüt grupları (ör. 8 - 1. Grup, 8 - 2. Grup) hep kendi sınıflarında: 8A, 8B.</li>
            <li>Her grup (küçük grup ve birebir dahil) önce akıllı tahtalı sınıfa: kendi sınıf düzeyininki, sonra ortaokulun öbür akıllı tahtalı sınıfları, sonra lisenin akıllı tahtalı sınıfları. Aynı öncelikte boş sınıflardan aşağıdaki listede önce yazılan seçilir.</li>
            <li>Kalabalık gruplar önce yerleşir. Akıllı tahtalı sınıf kalmazsa en küçük gruplar akıllı tahtasız sınıflara gider.</li>
            <li>Öğretmen uygunsa bir önceki dersteki sınıfında kalır.</li>
          </ul>
          <p className="m">
            Akıllı tahtalı: {salonlar.filter((s) => s.akilli).map((s) => s.ad).join(', ') || 'yok'} · Akıllı tahtasız: {salonlar.filter((s) => !s.akilli).map((s) => s.ad).join(', ') || 'yok'}
          </p>
          {!salonlar.some((s) => s.akilli) && <p className="m">Akıllı tahtalı sınıfları Yönetim → Tüm ayarlar → Etüt salonları'nda adın sonuna * koyarak işaretle (ör. 5A*).</p>}
          <label className="et-check">
            <input type="checkbox" checked={salonHepsi} onChange={(e) => setSalonHepsi(e.target.checked)} /> Elle yazılmış sınıfları da yeniden dağıt
          </label>
        </Modal>
      )}

      {pdfSecim && (
        <Modal title="PDF indir" sub="Programı hangi biçimde indirmek istiyorsun?" onClose={() => setPdfSecim(false)}>
          <div className="et-pdf-secim">
            {(Object.keys(PDF_BICIM) as PdfBicim[]).map((b) => (
              <button key={b} className="et-pdf-bicim" onClick={() => downloadPdf(b)} disabled={!!pdfHazir}>
                <b>{PDF_BICIM[b].ad}</b>
                <span className="m">{pdfHazir === b ? 'Hazırlanıyor…' : PDF_BICIM[b].aciklama}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {bildirOnay && (
        <Confirm
          title="Değişiklikleri bildir"
          action="Bildirim gönder"
          onClose={() => setBildirOnay(false)}
          onConfirm={async () => {
            setBildirOnay(false)
            await bildir()
          }}
        >
          <p style={{ fontSize: 14 }}>
            {kirli
              ? 'Önce değişiklikler kaydedilir. '
              : `${bekleyenBildirim.data ?? 0} öğrencinin etüdü son bildirimden bu yana değişti. `}
            Etüdü değişen her öğrenciye ve velisine tek bildirim gider; programdan çıkarılan öğrenciye "iptal" bildirimi gider.
          </p>
        </Confirm>
      )}
      {eksikOnay && (
        <Modal
          title="Yoklama listesi eksik"
          sub="Bu hâliyle deneme günü yoklama alınamaz."
          onClose={() => setEksikOnay(null)}
          footer={
            <>
              <button
                className="btn"
                onClick={async () => {
                  const e = eksikOnay
                  setEksikOnay(null)
                  if (e === 'kaydet') await save(false, true)
                  else await publish(false, true)
                }}
              >
                {eksikOnay === 'kaydet' ? 'Yine de kaydet' : 'Yine de yayınla'}
              </button>
              <button
                className="btn pri"
                onClick={() => {
                  setEksikOnay(null)
                  if (listesizSn[0]) setDnAc(listesizSn[0].d)
                  else if (listesizGz[0]) gozetmenAc(listesizGz[0])
                }}
              >
                Listeyi hazırla
              </button>
            </>
          }
        >
          <ul className="dn-eksik">
            {listesizSn.map((x) => (
              <li key={x.d.id}>
                <b>{x.sinif.map((c) => sinifAdi.get(c)).join(', ')}</b> denemeye giriyor, gözetmeni yok.
              </li>
            ))}
            {listesizGz.map((g) => (
              <li key={g.teacher_name}>
                <b>{g.teacher_name}</b> gözetmen yazılmış, hangi sınıfa gireceği seçilmemiş.
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {onay && (
        <Confirm
          title="Aynı ders saatinde iki etüt"
          action={onay === 'kaydet' ? 'Yine de kaydet' : 'Yine de yayınla'}
          onClose={() => setOnay(null)}
          onConfirm={async () => {
            const e = onay
            setOnay(null)
            // Liste eksiği bu pencereden önce soruldu
            if (e === 'kaydet') await save(true, true)
            else await publish(true, true)
          }}
        >
          <p style={{ fontSize: 14 }}>
            {cakisma.length} öğrenci aynı ders saatinde iki öğretmenin etüdüne yazılmış. Öğretmenler dersi paylaşıyorsa (ör. 20'şer dakika ya da haftaya göre)
            devam edebilirsin.{onay === 'yayinla' ? ' Yayınlanınca etüdü olan öğrenci ve velilere bildirim gider.' : ''}
          </p>
          <ul className="m" style={{ fontSize: 13, margin: '8px 0 0', paddingLeft: 18 }}>
            {cakisma.slice(0, 8).map((i) => (
              <li key={i.text}>{i.text}</li>
            ))}
            {cakisma.length > 8 && <li>ve {cakisma.length - 8} öğrenci daha</li>}
          </ul>
        </Confirm>
      )}
      {ice && (
        <EtutIceAktar
          teachers={teachers}
          kademeOgretmen={kademeOgr.data?.[kademe]}
          tarih={tarih}
          kademe={kademe}
          gruplar={gruplar}
          ogrenciler={kadOgr.map((s) => ({ id: s.id, full_name: s.full_name, class_name: s.class_name, grade: s.grade }))}
          onClose={() => setIce(false)}
          onApply={({ saatler, hucreler }) => {
            const key = (h: Hucre) => `${h.teacher_name.trim().toLocaleLowerCase('tr')}|${h.ders}`
            const yeni = new Set(hucreler.map(key))
            change((x) => ({
              saatler: saatler && !saatHatasi(saatler) ? saatler : x.saatler,
              rows: [...new Set([...x.rows, ...hucreler.map((h) => h.teacher_name)])],
              hucreler: [...x.hucreler.filter((h) => !yeni.has(key(h))), ...hucreler],
            }))
            setIce(false)
            toast(`${hucreler.length} hücre aktarıldı. Kontrol edip "Kaydet"e bas.`, 'spark')
          }}
        />
      )}
      {edit && (
        <HucreModal
          teacher={edit.teacher}
          ders={edit.ders}
          saat={draft.saatler[edit.ders - 1]!}
          value={editing}
          students={(editing && denemeListesiMi(editing) ? (students.data ?? []) : kadOgr).map((s) => ({ id: s.id, name: `${s.full_name} (${s.class_name})` }))}
          gruplar={gruplar}
          yazililar={yzCalismalar
            .map((c) => ({ c, d: calismaninDurumu(yzBaglam, c, yzGorunen), benim: yzBaglam.atamalar.some((a) => a.teacher_id === tid(edit.teacher) && a.class_id === c.sinif.id && a.ders === c.ders) }))
            .filter((x) => x.d.durum !== 'ekli')
            .sort((a, b) => Number(b.benim) - Number(a.benim))
            .map(({ c, d }) => ({ id: c.id, ad: `${calismaKonusu(c)} · ${trDW(c.tarih)}`, konu: calismaKonusu(c), not: calismaNotu(c), ogrenciler: d.kalan }))}
          salonlar={salonAdlari(ayar.list('etut.salonlar'))}
          etiketler={ayar.list('etut.mesgul_etiketleri')}
          busyIn={(sid) => draft.hucreler.find((h) => h.ders === edit.ders && h.tur === 'etut' && !esMi(h) && h.ogrenciler.includes(sid) && h !== editing)?.teacher_name ?? null}
          server={!dirty && gun?.durum === 'yayinda' && tarih <= today ? (serverCell(edit.teacher, edit.ders) ?? null) : null}
          onYoklama={async () => {
            await refresh()
          }}
          onGozetmen={dnHazir && tarih >= today ? () => gozetmenAc({ teacher_name: edit.teacher, ders: edit.ders }) : undefined}
          onClose={() => setEdit(null)}
          onSave={(h) => {
            change((x) => ({
              ...x,
              rows: x.rows.includes(edit.teacher) ? x.rows : [...x.rows, edit.teacher],
              hucreler: [...x.hucreler.filter((y) => y !== editing), ...(h ? [{ ...h, ders: edit.ders, teacher_name: edit.teacher, teacher_id: editing?.teacher_id ?? tid(edit.teacher) }] : [])],
            }))
            setEdit(null)
          }}
        />
      )}
    </>
  )
}

function HucreModal(p: {
  teacher: string
  ders: number
  saat: Saat
  value: Hucre | null
  students: { id: string; name: string }[]
  gruplar: { id: string; ad: string; ogrenciler: string[] }[]
  /** Hazır yazılı çalışmaları: seçilince konu, not ve sınıfın öğrencileri dolar */
  yazililar: { id: string; ad: string; konu: string; not: string; ogrenciler: string[] }[]
  busyIn: (sid: string) => string | null
  salonlar: string[]
  etiketler: string[]
  server: EtutHucreRow | null
  onYoklama: () => Promise<void>
  /** Gözetmenlik için deneme penceresini bu öğretmenle açar (yoklama listesi oluşsun) */
  onGozetmen?: () => void
  onClose: () => void
  onSave: (h: Omit<Hucre, 'ders' | 'teacher_name' | 'teacher_id'> | null) => void
}) {
  const toast = useToast()
  const [tur, setTur] = useState<'etut' | 'mesgul'>(p.value?.tur ?? 'etut')
  const [konu, setKonu] = useState(p.value?.konu ?? '')
  const [salon, setSalon] = useState(p.value?.salon ?? '')
  const [aciklama, setAciklama] = useState(p.value?.aciklama ?? '')
  const [sel, setSel] = useState<string[]>(p.value?.ogrenciler ?? [])
  const [q, setQ] = useState('')
  const found = q.trim().length >= 2 ? p.students.filter((s) => s.name.toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))).slice(0, 30) : []
  const name = (id: string) => p.students.find((s) => s.id === id)?.name ?? 'Öğrenci'
  const gozetmen = !!p.onGozetmen && tur === 'mesgul' && mesgulRenk(aciklama) === 'gozetmen'
  return (
    <Modal
      title={`${p.teacher} · ${p.ders}. ders`}
      sub={`${p.saat.bas}–${p.saat.bit}`}
      onClose={p.onClose}
      footer={
        <>
          {p.value && (
            <button className="btn" onClick={() => p.onSave(null)}>
              Hücreyi boşalt
            </button>
          )}
          <button className="btn" onClick={p.onClose}>
            Vazgeç
          </button>
          <button
            className={gozetmen ? 'btn' : 'btn pri'}
            onClick={() => {
              if (tur === 'etut' && !konu.trim()) return toast('Etüt konusunu yaz.', 'warn')
              if (tur === 'mesgul' && aciklama === 'GÖZETMEN') return toast('Gözetmenlik oturumunu seç: Sayısal ya da Sözel.', 'warn')
              p.onSave({ tur, konu: tur === 'etut' ? konu.trim() : null, salon: tur === 'etut' ? salon.trim() || null : null, aciklama: aciklama.trim() || null, talep_id: p.value?.talep_id ?? null, ogrenciler: tur === 'etut' ? sel : [] })
            }}
          >
            Tamam
          </button>
        </>
      }
    >
      <div className="seg" role="group" aria-label="Hücre türü">
        <button aria-pressed={tur === 'etut'} className={tur === 'etut' ? 'hwon' : ''} onClick={() => setTur('etut')}>
          Etüt
        </button>
        <button aria-pressed={tur === 'mesgul'} className={tur === 'mesgul' ? 'hwon' : ''} onClick={() => setTur('mesgul')}>
          Meşgul
        </button>
      </div>
      {tur === 'etut' ? (
        <div className="stack" style={{ gap: 10, marginTop: 12 }}>
          <label className="field">
            Konu
            <input value={konu} maxLength={120} onChange={(e) => setKonu(e.target.value)} placeholder="Ör. Üslü ifadeler soru çözümü" />
          </label>
          <label className="field">
            Yer (isteğe bağlı)
            <input list="et-salonlar" value={salon} maxLength={40} onChange={(e) => setSalon(e.target.value)} placeholder="Ör. 9-A sınıfı" />
            <datalist id="et-salonlar">
              {(p.salonlar.length ? p.salonlar : SALONLAR).map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          {p.yazililar.length > 0 && (
            <label className="field">
              Yazılı çalışmasından ekle
              <select
                value=""
                onChange={(e) => {
                  const y = p.yazililar.find((x) => x.id === e.target.value)
                  if (!y) return
                  const bos = y.ogrenciler.filter((id) => !p.busyIn(id))
                  setKonu(y.konu)
                  setAciklama(y.not)
                  setSel([...new Set([...sel, ...bos])])
                  const dolu = y.ogrenciler.length - bos.length
                  toast(`${y.konu}: ${bos.length} öğrenci eklendi${dolu ? `; ${dolu} öğrenci bu derste başka etütte` : ''}`, dolu ? 'warn' : undefined)
                }}
              >
                <option value="">Sınıf ve ders seç…</option>
                {p.yazililar.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.ad}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.gruplar.length > 0 && (
            <label className="field">
              Gruptan ekle
              <select
                value=""
                onChange={(e) => {
                  const g = p.gruplar.find((x) => x.id === e.target.value)
                  if (!g) return
                  const var_ = new Set(p.students.map((s) => s.id))
                  const ek = g.ogrenciler.filter((id) => var_.has(id) && !sel.includes(id))
                  setSel([...sel, ...ek])
                  if (!konu.trim()) setKonu(g.ad)
                  toast(`${g.ad}: ${ek.length} öğrenci eklendi`)
                }}
              >
                <option value="">Grup seç…</option>
                {p.gruplar.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.ad} ({g.ogrenciler.length})
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            Öğrenci ara (en az 2 harf)
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da sınıf" />
          </label>
          {found.length > 0 && (
            <ul className="et-found">
              {found.map((s) => {
                const busy = p.busyIn(s.id)
                const on = sel.includes(s.id)
                return (
                  <li key={s.id}>
                    <label className="et-check">
                      <input type="checkbox" checked={on} onChange={() => setSel(on ? sel.filter((x) => x !== s.id) : [...sel, s.id])} /> {s.name}
                      {busy && !on && <span className="chip down">Bu derste {busy} etüdünde</span>}
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="et-sel">
            {sel.map((id) => (
              <span key={id} className="chip up">
                {name(id)}
                <button className="xbtn" aria-label={`${name(id)} çıkar`} onClick={() => setSel(sel.filter((x) => x !== id))}>
                  <Icon name="x" size={12} />
                </button>
              </span>
            ))}
            {!sel.length && <span className="m">Öğrenci seçilmedi.</span>}
          </div>
          <label className="field">
            Not (isteğe bağlı)
            <input value={aciklama} maxLength={200} onChange={(e) => setAciklama(e.target.value)} />
          </label>
          {p.server && p.server.tur === 'etut' && (
            <Yoklama hucre={p.server} onDone={p.onYoklama} />
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 10, marginTop: 12 }}>
          <div className="btns et-renkli" role="group" aria-label="Renkli işaret">
            <button className={`btn sm et-r-gozetmen${mesgulRenk(aciklama) === 'gozetmen' ? ' on' : ''}`} aria-pressed={mesgulRenk(aciklama) === 'gozetmen'} onClick={() => setAciklama('GÖZETMEN')}>
              GÖZETMEN
            </button>
            <button className={`btn sm et-r-toplanti${aciklama === 'TOPLANTI' ? ' on' : ''}`} aria-pressed={aciklama === 'TOPLANTI'} onClick={() => setAciklama('TOPLANTI')}>
              TOPLANTI
            </button>
            <button className={`btn sm et-r-izinli${aciklama === 'İZİNLİ' ? ' on' : ''}`} aria-pressed={aciklama === 'İZİNLİ'} onClick={() => setAciklama('İZİNLİ')}>
              İZİNLİ
            </button>
          </div>
          {gozetmen && (
            <div className="dn-oner" data-testid="gozetmen-liste">
              <span>
                <b>{p.teacher} yoklama alacak mı?</b>
                Sınıfını seçersen yoklama listesi kendiliğinden açılır. Aşağıya yalnız yazı yazarsan liste açılmaz.
              </span>
              <button className="btn pri" onClick={p.onGozetmen}>
                <Icon name="check" size={16} /> Sınıfını seç, yoklama listesini aç
              </button>
            </div>
          )}
          {mesgulRenk(aciklama) === 'gozetmen' && (
            <div className="btns" role="group" aria-label="Gözetmen oturumu">
              <span className="m">Hangi oturum?</span>
              {GOZETMEN_OTURUMLARI.map((o) => (
                <button key={o} className={`btn sm${aciklama === `GÖZETMEN · ${o}` ? ' pri' : ''}`} aria-pressed={aciklama === `GÖZETMEN · ${o}`} onClick={() => setAciklama(`GÖZETMEN · ${o}`)}>
                  {o}
                </button>
              ))}
            </div>
          )}
          <div className="btns">
            {(p.etiketler.length ? p.etiketler : MESGUL_ETIKETLER).map((m) => (
              <button key={m} className={`btn sm${aciklama === m ? ' pri' : ''}`} onClick={() => setAciklama(m)}>
                {m}
              </button>
            ))}
          </div>
          <label className="field">
            Açıklama
            <input value={aciklama} maxLength={200} onChange={(e) => setAciklama(e.target.value)} placeholder="Ör. 9/A sınav gözetmeni" />
          </label>
        </div>
      )}
    </Modal>
  )
}

function Yoklama({ hucre, onDone }: { hucre: EtutHucreRow; onDone: () => Promise<void> }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  async function mark(sid: string, d: 'geldi' | 'gelmedi' | null) {
    setBusy(sid)
    try {
      await etutYoklama(hucre.id, sid, d)
      await onDone()
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
    setBusy(null)
  }
  return (
    <div className="et-yoklama">
      <b>Yoklama</b>
      {hucre.etut_ogrenciler.map((o) => (
        <div key={o.student_id} className="et-yrow">
          <span>
            {o.student_name} <span className="m">{o.class_name}</span>
          </span>
          <div className="btns">
            {(['geldi', 'gelmedi'] as const).map((d) => (
              <button
                key={d}
                className={`btn sm${o.yoklama === d ? (d === 'geldi' ? ' pri' : ' warn') : ''}`}
                aria-pressed={o.yoklama === d}
                disabled={busy === o.student_id}
                onClick={() => mark(o.student_id, o.yoklama === d ? null : d)}
              >
                {d === 'geldi' ? 'Geldi' : 'Gelmedi'}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Sınav sabahı yedek yol: gözetmenin listesi hazırlanmamışsa sınıfını seçip yoklama listesini kendisi açar (0134). */
function GozetmenListeAc({ hucre, onDone }: { hucre: string; onDone: () => Promise<void> }) {
  const toast = useToast()
  const classes = useClasses()
  const [sec, setSec] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  return (
    <div className="dn-hazirlik" data-testid="gozetmen-liste-ac">
      <b>Bugün gözetmensin, yoklama listen hazırlanmamış</b>
      <p className="m">Salonundaki sınıfı seç (birden çok olabilir), listeyi aç ve yoklamanı al.</p>
      <div className="es-chips" role="group" aria-label="Salonundaki sınıflar">
        {(classes.data ?? [])
          .filter((c) => c.active !== false && kademeOf(c.grade))
          .map((c) => {
            const on = sec.includes(c.id)
            return (
              <button key={c.id} type="button" className={`es-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setSec(on ? sec.filter((x) => x !== c.id) : [...sec, c.id])}>
                {on && <Icon name="check" size={13} />} {c.name}
              </button>
            )
          })}
      </div>
      <button
        className="btn pri"
        disabled={busy || !sec.length}
        onClick={async () => {
          setBusy(true)
          try {
            await etutGozetmenListeAc(hucre, sec)
            await onDone()
            toast('Yoklama listen açıldı')
          } catch (e) {
            toast((e as Error).message, 'warn')
          }
          setBusy(false)
        }}
      >
        Yoklama listesini aç
      </button>
    </div>
  )
}

function EtutBaslik({ h }: { h: EtutHucreRow & { etut_gunler: EtutGun | null } }) {
  const g = h.etut_gunler!
  const sa = hucreSaati(g.saatler, h)
  return (
    <>
      <b>
        {trDW(g.tarih)} · {dersEtiketi(h)} {sa ? `${sa.bas}–${sa.bit}` : ''}
      </b>
      <span className="m">{[h.konu, h.salon, KADEME_TR[g.kademe]].filter(Boolean).join(' · ')}</span>
    </>
  )
}

// =====================================================================================================================
// Öğretmen
// =====================================================================================================================
function OgretmenView() {
  const { profile } = useAuth()
  const ayar = useAyar()
  const talepAcik = ayar.bool('etut.talep_acik')
  const yoklamaAcik = ayar.bool('etut.yoklama_ogretmen')
  const toast = useToast()
  const refresh = useEtutRefresh()
  const students = useStudents()
  const talepler = useEtutTalepler()
  const benim = useEtutBenim(profile?.id)
  const gunler = useEtutGunler()
  const today = todayISO()
  const gozetmenlik = useBugunGozetmenlik(yoklamaAcik ? profile?.id : null, today)
  // Gözetmen yazılmış ama listesi hazırlanmamış: öğretmen sınıfını seçip listeyi kendisi açar
  const listesiz =
    benim.isSuccess && !benim.data.some((h) => h.etut_gunler?.tarih === today && denemeListesiMi(h)) ? ((gozetmenlik.data ?? []).find(elleGozetmenMi) ?? null) : null
  // Bugün ve sonrası üstte (en yakın önce); geçmiş etütler kapalı sekmede, salt okunur
  const { guncel: guncelEtutler, gecmis: gecmisEtutler } = etutBolumleri(benim.data ?? [], today)
  const [konu, setKonu] = useState('')
  const [aciklama, setAciklama] = useState('')
  const [sel, setSel] = useState<string[]>([])
  const [gecmisAcik, setGecmisAcik] = useState(false)
  const [q, setQ] = useState('')
  const [istTarih, setIstTarih] = useState('')
  const [istDers, setIstDers] = useState('')
  const [busy, setBusy] = useState(false)
  const [progGun, setProgGun] = useState<string | null>(null)
  const list = students.data ?? []
  const found = q.trim().length >= 2 ? list.filter((s) => `${s.full_name} ${s.class_name}`.toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr'))).slice(0, 30) : []
  const name = (id: string) => {
    const s = list.find((x) => x.id === id)
    return s ? `${s.full_name} (${s.class_name})` : 'Öğrenci'
  }
  const mine = (talepler.data ?? []).filter((t) => t.teacher_id === profile?.id)
  const yayinda = (gunler.data ?? []).filter((g) => g.durum === 'yayinda')

  async function send() {
    if (konu.trim().length < 2) return toast('Etüt konusunu yaz.', 'warn')
    if (!sel.length) return toast('En az bir öğrenci seç.', 'warn')
    setBusy(true)
    try {
      await etutTalepEkle({ konu: konu.trim(), aciklama: aciklama.trim(), ogrenciler: sel, istenen_tarih: istTarih || null, istenen_ders: istDers ? Number(istDers) : null })
      setKonu('')
      setAciklama('')
      setSel([])
      setQ('')
      await refresh()
      toast('Talep rehber öğretmene iletildi')
    } catch (e) {
      toast((e as Error).message, 'warn')
    }
    setBusy(false)
  }

  // Etütlerim (ve etüt gününde yoklama) her zaman en üstte
  const etutlerimKart = (
    <section className="card et-card">
      <h2 className="sec">Etütlerim</h2>
      {listesiz && <GozetmenListeAc hucre={listesiz.id} onDone={async () => void (await refresh())} />}
      {(benim.data ?? []).length ? (
        <>
          {guncelEtutler.length > 0 ? (
            [...new Set(guncelEtutler.map((h) => h.etut_gunler!.tarih))].map((t) => {
              const l = guncelEtutler.filter((h) => h.etut_gunler!.tarih === t)
              return (
                <div key={t} className="et-gun" aria-label={`${trDW(t)} etütlerim`} role="group">
                  <div className="et-gun-bas">
                    <b>{t === today ? 'Bugün' : trDW(t)}</b>
                    <span className="chip up">{l.length} etüt</span>
                    <span className="m">{l.reduce((n, h) => n + h.etut_ogrenciler.length, 0)} öğrenci</span>
                  </div>
                  <GunAkisi
                    tarih={t}
                    eylemHep
                    bitti="Bugünkü etütlerin bitti. Emeğine sağlık!"
                    ogeler={l.flatMap((h): AkisOgesi[] => {
                      const sa = hucreSaati(h.etut_gunler!.saatler, h)
                      if (!sa) return []
                      const duzey = cogunDuzey(h.etut_ogrenciler.map((o) => sinifDuzeyi(o.class_name)))
                      return [
                        {
                          id: h.id,
                          className: 'et-item',
                          bas: sa.bas,
                          bit: sa.bit,
                          etiket: duzey ? `${duzey}. sınıf` : KADEME_TR[h.etut_gunler!.kademe],
                          baslik: h.konu || 'Etüt',
                          ozet: `${dersEtiketi(h)} · ${denemeYoklamaMi(h) ? 'Deneme yoklaması' : duzey ? `${duzey}. sınıf etüdü` : 'Etüt'}`,
                          alt: [dersEtiketi(h), h.salon ? `Salon ${h.salon}` : null, `${h.etut_ogrenciler.length} öğrenci`].filter(Boolean).join(' · '),
                          eylem:
                            t === today && yoklamaAcik ? (
                              <Yoklama hucre={h} onDone={async () => void (await refresh())} />
                            ) : (
                              <details className="et-ogr">
                                <summary>Öğrenciler ({h.etut_ogrenciler.length})</summary>
                                <span className="m">
                                  {h.etut_ogrenciler.map((o) => `${o.student_name} (${o.class_name})`).join(', ')} · Yoklama etüt günü açılır.
                                </span>
                              </details>
                            ),
                        },
                      ]
                    })}
                  />
                </div>
              )
            })
          ) : (
            <p className="m">Yaklaşan etüdün yok.</p>
          )}
          {gecmisEtutler.length > 0 && (
            <>
              <button className="btn sm" aria-expanded={gecmisAcik} onClick={() => setGecmisAcik(!gecmisAcik)} style={{ marginTop: 12 }}>
                Geçmiş etütler ({gecmisEtutler.length})
              </button>
              {gecmisAcik && (
                <ul className="et-list" data-testid="gecmis-etutler" style={{ marginTop: 10 }}>
                  {gecmisEtutler.map((h) => (
                    <li key={h.id} className="et-item">
                      <EtutBaslik h={h} />
                      <div className="et-yoklama">
                        {h.etut_ogrenciler.map((o) => (
                          <div key={o.student_id} className="et-yrow">
                            <span>
                              {o.student_name} <span className="m">{o.class_name}</span>
                            </span>
                            {o.yoklama === 'geldi' ? <span className="chip up">Geldi</span> : o.yoklama === 'gelmedi' ? <span className="chip down">Gelmedi</span> : <span className="chip n">Girilmedi</span>}
                          </div>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      ) : (
        <p className="m">Yayınlanmış etüdün yok.</p>
      )}
    </section>
  )

  return (
    <>
      <header className="page-intro">
        <span className="label">Cumartesi etütleri</span>
        <h1 className="hd">Etüt</h1>
        <p className="m">Öğrencilerin için etüt talebi oluştur; rehber öğretmen programa yerleştirir. Etüt gününde yoklamanı buradan al.</p>
      </header>
      {etutlerimKart}

      {talepAcik ? (
      <section className="card et-card">
        <h2 className="sec">Etüt talebi oluştur</h2>
        <label className="field">
          Konu
          <input value={konu} maxLength={120} onChange={(e) => setKonu(e.target.value)} placeholder="Ör. Çarpanlar ve katlar tekrar" />
        </label>
        <label className="field">
          Öğrenci ara (en az 2 harf)
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da sınıf" />
        </label>
        {found.length > 0 && (
          <ul className="et-found">
            {found.map((s) => {
              const on = sel.includes(s.id)
              return (
                <li key={s.id}>
                  <label className="et-check">
                    <input type="checkbox" checked={on} onChange={() => setSel(on ? sel.filter((x) => x !== s.id) : [...sel, s.id])} /> {s.full_name} ({s.class_name})
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        <div className="et-sel">
          {sel.map((id) => (
            <span key={id} className="chip up">
              {name(id)}
              <button className="xbtn" aria-label={`${name(id)} çıkar`} onClick={() => setSel(sel.filter((x) => x !== id))}>
                <Icon name="x" size={12} />
              </button>
            </span>
          ))}
        </div>
        <div className="et-fields">
          <label className="field">
            İstenen Cumartesi (isteğe bağlı)
            <select value={istTarih} onChange={(e) => setIstTarih(e.target.value)}>
              <option value="">Fark etmez</option>
              {cumartesiler(today, 6).map((t) => (
                <option key={t} value={t}>
                  {trDW(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            İstenen ders (isteğe bağlı)
            <select value={istDers} onChange={(e) => setIstDers(e.target.value)}>
              <option value="">Fark etmez</option>
              {DERSLER.map((d) => (
                <option key={d} value={d}>
                  {d}. ders
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          Açıklama (isteğe bağlı)
          <input value={aciklama} maxLength={500} onChange={(e) => setAciklama(e.target.value)} />
        </label>
        <div className="btns">
          <button className="btn pri" onClick={send} disabled={busy}>
            <Icon name="right" size={16} /> Talebi gönder
          </button>
        </div>
      </section>
      ) : (
        <p className="m">Etüt talepleri şu an kapalı.</p>
      )}

      <section className="card et-card">
        <h2 className="sec">Taleplerim</h2>
        {mine.length ? (
          <ul className="et-talepler">
            {mine.map((t) => (
              <li key={t.id}>
                <div>
                  <b>{t.konu}</b> <span className={`chip ${t.durum === 'planlandi' ? 'up' : t.durum === 'reddedildi' ? 'down' : 'n'}`}>{DURUM_TR[t.durum]}</span>
                  <span className="m">
                    {t.ogrenciler.map(name).join(', ')}
                    {t.plan_tarih ? ` · ${trDW(t.plan_tarih)} ${t.plan_ders}. ders` : ''}
                  </span>
                  {t.karar_notu && <span className="m">Rehber öğretmen: {t.karar_notu}</span>}
                </div>
                {t.durum === 'bekliyor' && (
                  <button
                    className="btn sm"
                    onClick={async () => {
                      try {
                        await etutTalepIptal(t.id)
                        await refresh()
                        toast('Talep iptal edildi')
                      } catch (e) {
                        toast((e as Error).message, 'warn')
                      }
                    }}
                  >
                    İptal et
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m">Henüz talebin yok.</p>
        )}
      </section>


      <section className="card et-card">
        <h2 className="sec">Yayınlanan programlar</h2>
        <div className="btns">
          {yayinda.map((g) => (
            <button key={g.id} className={`btn sm${progGun === g.id ? ' pri' : ''}`} onClick={() => setProgGun(progGun === g.id ? null : g.id)}>
              {trDW(g.tarih)} · {KADEME_TR[g.kademe]}
            </button>
          ))}
          {!yayinda.length && <span className="m">Yayınlanmış program yok.</span>}
        </div>
        {progGun && <ProgramOku gun={yayinda.find((g) => g.id === progGun)!} />}
      </section>
    </>
  )
}

function ProgramOku({ gun }: { gun: EtutGun }) {
  const q = useEtutHucreler(gun.id)
  const rows = [...new Set((q.data ?? []).map((h) => h.teacher_name))]
  return (
    <div className="tbl et-tbl">
      <table>
        <thead>
          <tr>
            <th>Öğretmen</th>
            {DERSLER.map((d) => (
              <th key={d}>
                {d}. ders
                <span className="et-th">
                  {gun.saatler[d - 1]?.bas}–{gun.saatler[d - 1]?.bit}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <td>
                <b>{r}</b>
              </td>
              {DERSLER.map((d) => {
                const h = (q.data ?? []).find((x) => x.teacher_name === r && x.ders === d)
                return (
                  <td key={d} className={h && gorevKutusuMu(h) ? 'et-busytd' : h?.tur === 'mesgul' ? `et-busytd ${mesgulRenk(h.aciklama) ?? ''}` : ''}>
                    {!h ? '—' : h.tur === 'mesgul' ? mesgulMetni(h) : `${h.konu}${h.salon ? ` · ${h.salon}` : ''}`}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// =====================================================================================================================
// Veli / öğrenci
// =====================================================================================================================
function AileView() {
  const { s, veli } = useMyStudent()
  const { all, brans, oge } = useOgrenciEtutAkisi(s?.id, veli)
  const today = todayISO()
  if (!s) return <p className="m">Yükleniyor…</p>
  const gelecek = all.filter((x) => x.etut_gunler!.tarih >= today)
  const gecmis = all.filter((x) => x.etut_gunler!.tarih < today).reverse()
  const first = s.full_name.split(' ')[0]
  const gunler = [...new Set(gelecek.map((x) => x.etut_gunler!.tarih))]
  const Row = ({ x }: { x: (typeof all)[number] }) => {
    const sa = hucreSaati(x.etut_gunler!.saatler, { ders: x.ders, aciklama: x.etut_hucreler?.aciklama })
    return (
      <li className="et-item">
        <b>
          {trDW(x.etut_gunler!.tarih)} · {dersEtiketi({ ders: x.ders, aciklama: x.etut_hucreler?.aciklama })} {sa ? `${sa.bas}–${sa.bit}` : ''}
        </b>
        <span className="m">{[x.etut_hucreler?.konu, x.etut_hucreler?.teacher_name, x.etut_hucreler?.salon].filter(Boolean).join(' · ')}</span>
        {x.yoklama && <span className={`chip ${x.yoklama === 'geldi' ? 'up' : 'down'}`}>{x.yoklama === 'geldi' ? 'Katıldı' : 'Katılmadı'}</span>}
      </li>
    )
  }
  return (
    <>
      <header className="page-intro">
        <span className="label">Cumartesi etütleri</span>
        <h1 className="hd">Etüt</h1>
        <p className="m">
          {veli ? `${first} için planlanan Cumartesi etütlerini burada görebilirsiniz.` : 'Senin için planlanan Cumartesi etütleri burada.'}
        </p>
      </header>
      {gunler.map((t) => {
          const l = gelecek.filter((x) => x.etut_gunler!.tarih === t)
          const dersAdlari = [...new Set(l.map((x) => brans(x)).filter(Boolean))]
          return (
            <section key={t} className="card et-card" aria-label={`${trDW(t)} etütleri`}>
              <h2 className="sec" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {t === today ? (veli ? 'Bugünkü etütler' : 'Bugünkü etütlerin') : trDW(t)}
                <span className="chip up">{l.length} etüt</span>
              </h2>
              <p className="m" style={{ fontSize: 13, margin: '-4px 0 12px' }}>
                {[t === today ? trDW(t) : null, dersAdlari.join(', ')].filter(Boolean).join(' · ')}
              </p>
              <GunAkisi tarih={t} ogeler={l.map(oge)} bitti={veli ? 'Bugünkü etütler bitti.' : 'Bugünkü etütlerin bitti. Emeğine sağlık!'} />
            </section>
          )
        })}
      {!gunler.length && (
        <section className="card et-card">
          <h2 className="sec">Yaklaşan etütler</h2>
          <p className="m">{veli ? 'Yaklaşan etüt yok. Program yayınlandığında burada görünür.' : 'Yaklaşan etüdün yok. Program yayınlandığında burada görünür.'}</p>
        </section>
      )}
      {gecmis.length > 0 && (
        <section className="card et-card">
          <h2 className="sec">Geçmiş etütler</h2>
          <ul className="et-list">
            {gecmis.map((x) => (
              <Row key={x.id} x={x} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
