-- 0121 geri alma: etut_kaydet yaması geri alınır, tablo kalkar. Deneme hücreleri programda sıradan etüt/meşgul olarak kalır.
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$        if eski_yoklama->k is null and coalesce(h->>'aciklama', '') like 'Deneme yoklaması%'
           and eski_deneme ? ((h->>'ders') || '|' || st.id) then
          eski_yoklama := eski_yoklama || jsonb_build_object(k, eski_deneme->((h->>'ders') || '|' || st.id));
        end if;
$x$, '');
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$    -- 0121: deneme yoklaması (öğretmenden bağımsız)
    select coalesce(jsonb_object_agg(o.ders || '|' || o.student_id, jsonb_build_object('y', o.yoklama, 'by', o.yoklama_by, 'at', o.yoklama_at)), '{}')
      into eski_deneme
      from etut_ogrenciler o join etut_hucreler h4 on h4.id = o.hucre_id
     where o.gun_id = v_id and o.yoklama is not null and h4.aciklama like 'Deneme yoklaması%';
$x$, '');
select pg_temp.patch_function('etut_kaydet(uuid,jsonb)',
  $x$  eski_deneme jsonb := '{}';
$x$, '');
drop table if exists etut_denemeler;
drop function if exists etut_deneme_oturumlar_gecerli(jsonb);
