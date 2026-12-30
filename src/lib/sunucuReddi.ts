/**
 * Sunucunun bilerek verdiği ret (yetki yok, kodun süresi doldu…) yükleme hatası değildir: sayfa kendi iletisini gösterir,
 * tekrar denemek bir şey değiştirmez. P0001: "raise exception" ile yazılan ileti.
 */
export function sunucuReddi(e: unknown): boolean {
  const { code, message } = (e ?? {}) as { code?: string; message?: string }
  return code === '42501' || code === 'P0001' || /yetki|permission denied|row-level security/i.test(message ?? '')
}
