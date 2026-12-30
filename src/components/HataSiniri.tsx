// Sayfa düzeyinde hata sınırı: bir sayfa beklenmedik hatayla çökerse uygulamanın tamamı beyaz ekrana düşmez; menü çalışır,
// sayfa "Bu sayfada bir hata oluştu" ve "Sayfayı yenile" gösterir, hata sunucuya kaydedilir (hataKaydi).
import { Component, type ReactNode } from 'react'
import { hataBildir } from '@/lib/hataKaydi'
import { parcaHatasi, parcaYenile } from '@/lib/parcaYenile'

export class HataSiniri extends Component<{ children: ReactNode; sar?: (ileti: ReactNode) => ReactNode }, { hata: Error | null }> {
  state = { hata: null as Error | null }
  static getDerivedStateFromError(hata: Error) {
    return { hata }
  }
  componentDidCatch(hata: Error) {
    hataBildir('cokme', hata)
  }
  render() {
    if (!this.state.hata) return this.props.children
    const ileti = this.ileti(this.state.hata)
    return this.props.sar ? this.props.sar(ileti) : ileti
  }
  ileti(hata: Error) {
    // Yüklenemeyen sayfa parçası aynı sekmede yeniden denenemez (tarayıcı başarısız içe aktarmayı saklar): iki düğme de
    // parçayı önbelleği atlayarak indirip sayfayı yeniler.
    const parca = parcaHatasi(hata)
    const yenile = () => (parca ? void parcaYenile(hata) : location.reload())
    // Yeni yayından sonra eksik sayfa parçası: sayfa kendiliğinden yenileniyor
    if (window.__bkYenileniyor)
      return (
        <p className="m" role="status" style={{ padding: 20 }}>
          <span className="spinner" aria-hidden="true" /> Yeni sürüm yükleniyor…
        </p>
      )
    if (parca && !navigator.onLine)
      return (
        <div className="card issue" role="alert" data-testid="sayfa-hatasi" style={{ padding: 20, margin: 4 }}>
          <b>İnternet bağlantısı yok.</b>
          <p className="m" style={{ fontSize: 14, margin: '6px 0 10px' }}>
            Bu sayfa henüz açılmadığı için bağlantı gerekiyor. Bağlantı gelince “Tekrar dene” düğmesiyle açılır.
          </p>
          <button type="button" className="btn pri" onClick={() => (navigator.onLine ? yenile() : this.forceUpdate())}>
            Tekrar dene
          </button>
        </div>
      )
    return (
      <div className="card issue" role="alert" data-testid="sayfa-hatasi" style={{ padding: 20, margin: 4 }}>
        <b>Bu sayfada bir hata oluştu.</b>
        <p className="m" style={{ fontSize: 14, margin: '6px 0 10px' }}>
          Hata okul yönetimine otomatik bildirildi. Sayfayı yenilemeyi dene; sorun sürerse başka bir sayfadan devam edebilirsin.
        </p>
        <div className="btns">
          <button type="button" className="btn pri" onClick={yenile}>
            Sayfayı yenile
          </button>
          <button type="button" className="btn" onClick={() => (parca ? yenile() : this.setState({ hata: null }))}>
            Tekrar dene
          </button>
        </div>
      </div>
    )
  }
}
