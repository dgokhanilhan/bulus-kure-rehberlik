-- Ayar varsayılanı hızı.
-- ayar_varsayilani() SQL fonksiyonuydu: setting_spec() (her migration'da bir katman eklenen, immutable büyük JSON) sorgu
-- planlanırken sabit olarak hesaplanıyordu; değer ayar_varsayilan tablosundan bulunsa bile her çağrıda 4-10 ms gidiyordu.
-- school_setting() önbelleksiz olduğu için devamsızlık listesi öğrenci başına 15 kez bu bedeli ödüyordu.
-- plpgsql'de setting_spec() yalnız anahtar tabloda yoksa çalışır. Sonuç aynıdır; imza ve yetkiler değişmez.
create or replace function ayar_varsayilani(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  select value into v from ayar_varsayilan where key = p_key;
  if found then return v; end if;
  return setting_spec() -> p_key -> 'default';
end $$;

-- Bildirimler: kural aynı (kişi yalnız kendi bildirimini görür / işaretler; onaysız ya da MFA'sız oturum hiçbirini göremez).
-- auth.uid() ve my_school() alt sorguya alındı: satır başına değil sorgu başına bir kez çalışır, (user_id, created_at) indeksi
-- kullanılır. Önce her dakikalık kontrolde bütün okulun bildirimleri baştan sona taranıyordu.
alter policy notif_own on notifications using (user_id = (select auth.uid()));
alter policy notif_mark on notifications using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy notifications_mfa on notifications using ((select my_school()) is not null) with check ((select my_school()) is not null);
