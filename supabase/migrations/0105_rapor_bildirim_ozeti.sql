-- Veli raporu bildirimi: "TG-5 gelişim raporu geldi: Ad Soyad" bildirimine, rapor kaydedilirken istemcinin gövdeye yazdığı
-- kısa özet eklenir (ör. "Toplam net 8,34 arttı. Öne çıkan ders: Fen Bilimleri."). Özet yoksa bildirim eskisiyle aynıdır.
-- Yalnız send_report içindeki tek satır değişir (gövde canlıdaki tanımdan alınır; 0020 ve 0041 yamaları korunur).
create or replace function pg_temp.yama(fn regprocedure, a text, b text) returns void language plpgsql as $$
declare src text;
begin
  src := pg_get_functiondef(fn);
  if position(a in src) = 0 then
    if position(b in src) > 0 then return; end if; -- daha önce uygulanmış
    raise exception 'Yama uygulanamadı: % → %', fn, a;
  end if;
  execute replace(src, a, b);
end $$;

select pg_temp.yama(
  'send_report(uuid, boolean, boolean, uuid[])',
  $x$e.name || ' gelişim raporu geldi: ' || s.full_name, jsonb_build_object$x$,
  $x$e.name || ' gelişim raporu geldi: ' || s.full_name || coalesce(' · ' || left(nullif(btrim(r.body->>'bildirim'), ''), 160), ''), jsonb_build_object$x$
);
