-- Yüzdelik dilim: yayınevinin öğrenci karnesinde yazan Türkiye (genel) ve il sırası / katılımı sonucun yanında saklanır.
-- YALNIZ EKLEME: puan, net, D/Y/B, cevap ve kazanım alanları okunur ama değiştirilmez. Sütun exam_results satırında olduğu için
-- mevcut RLS, silme ve birleştirme kuralları aynen geçerlidir. Sınıf / okul sırası saklanmaz.
-- Ayrıca LGS okul listesine yüzdelik ekleme (liste ve öğrenci hedefleri silinmeden) ve rapor alt bilgisinin yeni varsayılanı.
-- Geri alma: supabase/geri-alma/0126_yuzdelik_dilim_geri_al.sql

-- derece: {"tr":{"s":4965,"k":23148,"y":21.45},"il":{"s":59,"k":687,"y":8.59},"tek":false}
--   s sıra, k katılım, y yüzde. Belgede yalnız yüzde yazıyorsa s/k null. il yoksa null; tek = ilden yalnız bu okul katılmış.
alter table exam_results add column derece jsonb;

-- Bir dilimi doğrular ve yüzdeyi sunucuda hesaplar; tutarsızsa hata verir.
create function derece_dilim(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare s int; k int; y numeric;
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  s := (p->>'s')::int; k := (p->>'k')::int; y := (p->>'y')::numeric;
  if s is null and k is null then
    if y is null or y <= 0 or y > 100 then raise exception 'Yüzdelik 0–100 arasında olmalı.' using errcode = '22023'; end if;
    return jsonb_build_object('s', null, 'k', null, 'y', round(y, 2));
  end if;
  if s is null or k is null or s < 1 or s > k then raise exception 'Sıra ve katılım tutarsız.' using errcode = '22023'; end if;
  return jsonb_build_object('s', s, 'k', k, 'y', greatest(0.01, round(s * 100.0 / k, 2)));
end $$;
revoke all on function derece_dilim(jsonb) from public, anon, authenticated;

-- p_rows: [{student_id, puan, tr, il, tek}] — puan belgede okunan puandır; kayıtlı puandan farklıysa satır reddedilir
-- (başka öğrencinin ya da başka denemenin yüzdeliği yazılamaz). Hepsi ya da hiçbiri.
create function deneme_yuzdelik_kaydet(p_exam uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare e exams; er exam_results; r jsonb; seen uuid[] := '{}'; sid uuid; v_tr jsonb; v_il jsonb; n int := 0;
begin
  if not is_staff() then raise exception 'Yüzdelik eklemek için rehberlik veya yönetici yetkisi gerekir.' using errcode = '42501'; end if;
  select * into e from exams where id = p_exam and school_id = my_school();
  if e.id is null then raise exception 'Deneme bulunamadı.' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'Kaydedilecek yüzdelik yok.' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    sid := (r->>'student_id')::uuid;
    if sid = any(seen) then raise exception 'Aynı öğrenci iki kez gönderildi.' using errcode = '23505'; end if;
    seen := seen || sid;
    select * into er from exam_results where exam_id = e.id and student_id = sid for update;
    if er.student_id is null then raise exception 'Öğrencinin bu denemede sonucu yok.' using errcode = 'P0002'; end if;
    if r->>'puan' is not null and er.score is not null and abs((r->>'puan')::numeric - er.score) > 0.01 then
      raise exception 'Belgedeki puan kayıtlı puanla uyuşmuyor.' using errcode = '22023';
    end if;
    v_tr := derece_dilim(r->'tr');
    v_il := derece_dilim(r->'il');
    if v_tr is null and v_il is null then raise exception 'Satırda yüzdelik yok.' using errcode = '22023'; end if;
    update exam_results
      set derece = jsonb_build_object('tr', v_tr, 'il', v_il, 'tek', v_il is null and coalesce((r->>'tek')::boolean, false))
      where exam_id = e.id and student_id = sid;
    n := n + 1;
  end loop;
  insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'deneme_yuzdelik', 'exams', e.id, jsonb_build_object('satir', n));
  return n;
end $$;
revoke all on function deneme_yuzdelik_kaydet(uuid, jsonb) from public, anon;
grant execute on function deneme_yuzdelik_kaydet(uuid, jsonb) to authenticated;

-- Okulun yüklediği LGS listesinde yalnız yüzdelik alanını günceller; satır kimlikleri ve öğrenci hedefleri korunur.
create function hedef_yuzdelik_guncelle(p_satirlar jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not is_admin() then raise exception 'Bu işlem için yönetici yetkisi ve iki adımlı doğrulama gerekir.' using errcode = '42501'; end if;
  if jsonb_typeof(p_satirlar) is distinct from 'array' or jsonb_array_length(p_satirlar) not between 1 and 3000 then
    raise exception 'Bir parçada 1–3000 satır gönderilir.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_satirlar) r where r->>'yuzdelik' is null or (r->>'yuzdelik')::numeric <= 0 or (r->>'yuzdelik')::numeric > 100) then
    raise exception 'Yüzdelik 0–100 arasında olmalı.' using errcode = '22023';
  end if;
  update hedef_programlar p set yuzdelik = (r->>'yuzdelik')::numeric
  from jsonb_array_elements(p_satirlar) r
  where p.id = (r->>'id')::uuid and p.school_id = my_school() and p.sinav = 'LGS';
  get diagnostics n = row_count;
  insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'hedef_yuzdelik', 'hedef_programlar', null, jsonb_build_object('satir', n));
  return n;
end $$;
revoke all on function hedef_yuzdelik_guncelle(jsonb) from public, anon;
grant execute on function hedef_yuzdelik_guncelle(jsonb) to authenticated;

-- ---------- Ayar varsayılanı ----------
alter function setting_spec() rename to setting_spec_before_0126;
create function setting_spec() returns jsonb language sql immutable as $$
  select setting_spec_before_0126() || '{
    "rapor.veli_alt_bilgi":{"type":"text","max":300,"default":"Sonuçlar ve yüzdelik dilim yayınevinin sonuç belgesinden alınır; sınıf ve okul sıralaması paylaşılmaz."}
  }'::jsonb
$$;
select ayar_varsayilan_yenile();
