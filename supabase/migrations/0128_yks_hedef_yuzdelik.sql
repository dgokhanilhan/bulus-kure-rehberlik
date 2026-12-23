-- YKS hedefleri: başarı sırası ve yüzdelik dilim, ön lisans (TYT) programları, aile listesinde puan türü süzgeci.
-- Ayrıca lise karnelerinde Türkiye sırasının hangi puana göre verildiği (derece.pt) saklanır.
-- Puan, net ve D/Y/B alanlarına dokunmaz. Geri alma: supabase/geri-alma/0128_yks_hedef_yuzdelik_geri_al.sql

alter table hedef_programlar add column basari_sirasi integer check (basari_sirasi > 0);
alter table hedef_programlar drop constraint hedef_programlar_puan_turu_check;
alter table hedef_programlar add constraint hedef_programlar_puan_turu_check check (puan_turu in ('SAY', 'EA', 'SOZ', 'DIL', 'TYT'));

-- ---------- Aile fonksiyonları ----------
drop function aile_hedef_listesi(uuid);
create function aile_hedef_listesi(p_student uuid)
returns table (id uuid, sinav text, yil int, kurum text, il text, ilce text, birim text, program text, puan_turu text,
               taban_puan numeric, yuzdelik numeric, basari_sirasi int, kontenjan int, ekleyen text, silinebilir boolean)
language sql stable security definer set search_path = public as $$
  select h.id, p.sinav, p.yil::int, p.kurum, p.il, p.ilce, p.birim, p.program, p.puan_turu, p.taban_puan::numeric, p.yuzdelik::numeric, p.basari_sirasi, p.kontenjan,
         case when pr.role in ('veli', 'ogrenci') then pr.role::text else 'ogretmen' end,
         coalesce(pr.role in ('veli', 'ogrenci'), false)
  from ogrenci_hedefleri h
  join hedef_programlar p on p.id = h.program_id
  left join profiles pr on pr.id = h.created_by
  where h.student_id = p_student and aile_erisimi(p_student)
  order by h.created_at
$$;

-- p_tur: YKS puan türü. Büyük illerde (İstanbul) bütün türler birlikte 1500 satırı aşıyordu; türe göre istenince liste tam gelir.
drop function aile_hedef_secenekleri(uuid, text, text, text);
create function aile_hedef_secenekleri(p_student uuid, p_sinav text, p_il text, p_ara text, p_tur text default null)
returns table (id uuid, yil int, kurum text, il text, ilce text, birim text, program text, puan_turu text, taban_puan numeric, yuzdelik numeric, basari_sirasi int)
language sql stable security definer set search_path = public as $$
  with gorunur as (
    select p.* from hedef_programlar p
    where p.sinav = p_sinav and (p.school_id is null or p.school_id = (select school_id from students where id = p_student))
      and (p_tur is null or p.puan_turu = p_tur)
  ), son as (select max(yil) y from gorunur)
  select g.id, g.yil::int, g.kurum, g.il, g.ilce, g.birim, g.program, g.puan_turu, g.taban_puan::numeric, g.yuzdelik::numeric, g.basari_sirasi
  from gorunur g, son
  where aile_erisimi(p_student) and g.yil = son.y
    and (nullif(btrim(coalesce(p_il, '')), '') is null or g.il = p_il)
    and (nullif(btrim(coalesce(p_ara, '')), '') is null
         or hedef_ara_norm(g.kurum || ' ' || coalesce(g.program, '') || ' ' || coalesce(g.ilce, '')) like '%' || hedef_ara_norm(btrim(p_ara)) || '%')
    and (nullif(btrim(coalesce(p_il, '')), '') is not null or char_length(btrim(coalesce(p_ara, ''))) >= 3)
  order by g.taban_puan desc nulls last
  limit 2500
$$;

drop function aile_hedef_iller(uuid, text);
create function aile_hedef_iller(p_student uuid, p_sinav text, p_tur text default null)
returns table (il text, adet int, yil int)
language sql stable security definer set search_path = public as $$
  with gorunur as (
    select p.il, p.yil from hedef_programlar p
    where p.sinav = p_sinav and p.il is not null and (p.school_id is null or p.school_id = (select school_id from students where id = p_student))
      and (p_tur is null or p.puan_turu = p_tur)
  ), son as (select max(yil) y from gorunur)
  select g.il, count(*)::int, max(g.yil)::int from gorunur g, son
  where aile_erisimi(p_student) and g.yil = son.y
  group by g.il order by g.il
$$;
revoke all on function aile_hedef_listesi(uuid) from public, anon;
revoke all on function aile_hedef_secenekleri(uuid, text, text, text, text) from public, anon;
revoke all on function aile_hedef_iller(uuid, text, text) from public, anon;
grant execute on function aile_hedef_listesi(uuid) to authenticated;
grant execute on function aile_hedef_secenekleri(uuid, text, text, text, text) to authenticated;
grant execute on function aile_hedef_iller(uuid, text, text) to authenticated;

-- ---------- Yüzdelik kaydı: derece.pt ----------
-- pt: Türkiye sırası belgede tek bir alan puanına göreyse o alan (ör. "SAY"); yoksa anahtar hiç yazılmaz. Gövde 0126 ile aynıdır.
create or replace function deneme_yuzdelik_kaydet(p_exam uuid, p_rows jsonb) returns integer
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
    if r->>'pt' is not null and r->>'pt' not in ('SAY', 'EA', 'SOZ', 'DIL') then raise exception 'Puan türü geçersiz.' using errcode = '22023'; end if;
    v_tr := derece_dilim(r->'tr');
    v_il := derece_dilim(r->'il');
    if v_tr is null and v_il is null then raise exception 'Satırda yüzdelik yok.' using errcode = '22023'; end if;
    update exam_results
      set derece = jsonb_build_object('tr', v_tr, 'il', v_il, 'tek', v_il is null and coalesce((r->>'tek')::boolean, false))
                   || case when r->>'pt' is null then '{}'::jsonb else jsonb_build_object('pt', r->>'pt') end
      where exam_id = e.id and student_id = sid;
    n := n + 1;
  end loop;
  insert into audit_log (user_id, action, entity, entity_id, meta) values (auth.uid(), 'deneme_yuzdelik', 'exams', e.id, jsonb_build_object('satir', n));
  return n;
end $$;
