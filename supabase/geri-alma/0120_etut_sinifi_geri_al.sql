-- 0120 geri alma: yamalar geri alınır, tablolar ve yardımcı kalkar. Etüt sınıfı hücreleri programda sıradan etüt olarak kalır.
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  -- Dosya CRLF ile açılsa da eşleşsin
  old_text := replace(old_text, chr(13), '');
  new_text := replace(new_text, chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
select pg_temp.patch_function('etut_grup_ekle(jsonb)',
  $x$  -- 0120: etüt sınıfı engel değil; öğretmen ve öğrenciler o saatte etüt sınıfından alınır
  perform etut_sinifi_bosalt(g.id, v_ders, tp.id, array(select (x)::uuid from jsonb_array_elements_text(p->'ogrenciler') x));
$x$, '');
select pg_temp.patch_function('akilli_etut_aktar(uuid,jsonb)', $x$ and coalesce(h.aciklama, '') not like 'Etüt sınıfı (%'$x$, '');
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)',
  $x$
          and not exists (select 1 from etut_hucreler e where e.id = o.hucre_id and e.aciklama like 'Etüt sınıfı (%'))$x$, ')');
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)', $x$ and coalesce(x.aciklama, '') not like 'Etüt sınıfı (%'$x$, '');
select pg_temp.patch_function('etut_sabit_ic(uuid,date,text,jsonb,integer,integer)',
  $x$      perform etut_sinifi_bosalt(g.id, v_saat, v_tid, case when cardinality(v_tps) = 1 then v_ogr else '{}'::uuid[] end);
$x$, '');
drop function if exists etut_sinifi_bosalt(uuid, int, uuid, uuid[]);
drop table if exists etut_sinifi_haric;
drop table if exists etut_sinifi;
