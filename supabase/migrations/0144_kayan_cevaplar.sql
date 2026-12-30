-- 0144: Cevap harfine konu metninden harf bulaşan beş ortaokul denemesinin (Ekim–Aralık 2026) onarımı.
-- Uzun konu metninin son harfleri cevap sütununa taşmıştı ("mD", "Cla", "ğC"). Okuyucu 26.12.2026'da düzeltildi (cevapHarfi, #234);
-- ondan önce yüklenen denemelerde anahtar kirli, öğrencinin cevap dizisi de soru sayısından uzun kaldı: sorular konulara kayık bağlanıyordu.
-- Dizi, soru soru şu parçaların art arda eklenmiş hâlidir: doğruysa anahtarın kirli metni, değilse tek harf ya da "_" (boş).
-- Bu yüzden özgün dizi veriden geri kurulur. Soru sayısı, doğru ve boş sayısı kayıttakiyle aynı olan TEK çözüm varsa yazılır;
-- yoksa sonuca dokunulmaz. D/Y/B, net, puan ve konu bağları değişmez. Temiz veride hiçbir satırı değiştirmez (yeniden çalıştırılabilir).

create or replace function pg_temp.kayan_cevap_coz(p_dizi text, p_anahtar text[], p_dogru int, p_bos int)
returns text language sql immutable as $f$
  with recursive yol(i, kalan, dogru, bos, cikti) as (
    select 0, p_dizi, 0, 0, ''
    union
    select y.i + 1, substr(y.kalan, a.uzunluk + 1), y.dogru + a.d, y.bos + a.b, y.cikti || a.harf
    from yol y
    cross join lateral (
      select length(p_anahtar[y.i + 1]) as uzunluk, 1 as d, 0 as b, regexp_replace(p_anahtar[y.i + 1], '[^A-E]', '', 'g') as harf
      where p_anahtar[y.i + 1] <> '' and starts_with(y.kalan, p_anahtar[y.i + 1])
      union all
      select 1, 0, (left(y.kalan, 1) = '_')::int, left(y.kalan, 1)
      where left(y.kalan, 1) ~ '^[a-ex_?]$'
    ) a
    where y.i < cardinality(p_anahtar) and y.dogru + a.d <= p_dogru and y.bos + a.b <= p_bos
  )
  select case when count(distinct cikti) = 1 then min(cikti) end
  from yol where i = cardinality(p_anahtar) and kalan = '' and dogru = p_dogru and bos = p_bos
$f$;

do $$
declare r record; v text; n_dizi int := 0; n_atlanan int := 0; n_anahtar int;
begin
  for r in
    with kirli as (
      select exam_id, section_key, booklet, array_agg(coalesce(correct_answer, '') order by q_no) as anahtar
      from exam_items
      group by 1, 2, 3
      having bool_or(length(correct_answer) > 1)
         and bool_and(correct_answer is null or length(regexp_replace(correct_answer, '[^A-E]', '', 'g')) = 1)
         and min(q_no) = 1 and max(q_no) = count(*)
    )
    select x.exam_id, x.student_id, k.section_key, k.anahtar, x.answers ->> k.section_key as dizi,
           (x.subjects -> k.section_key ->> 'd')::int as d, (x.subjects -> k.section_key ->> 'b')::int as b
    from kirli k
    join exam_results x on x.exam_id = k.exam_id and coalesce(x.source -> 'booklets' ->> k.section_key, 'A') = k.booklet
    where x.answers ->> k.section_key is not null
  loop
    v := pg_temp.kayan_cevap_coz(r.dizi, r.anahtar, r.d, r.b);
    if v is null then
      n_atlanan := n_atlanan + 1;
    elsif v <> r.dizi then
      update exam_results set answers = jsonb_set(answers, array[r.section_key], to_jsonb(v))
      where exam_id = r.exam_id and student_id = r.student_id;
      n_dizi := n_dizi + 1;
    end if;
  end loop;

  update exam_items set correct_answer = regexp_replace(correct_answer, '[^A-E]', '', 'g')
  where length(correct_answer) > 1 and length(regexp_replace(correct_answer, '[^A-E]', '', 'g')) = 1;
  get diagnostics n_anahtar = row_count;
  raise notice '0144: % dizi düzeltildi, % dizi atlandı, % anahtar temizlendi', n_dizi, n_atlanan, n_anahtar;
end $$;
