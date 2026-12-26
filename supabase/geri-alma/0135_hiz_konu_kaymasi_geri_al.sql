-- 0135 geri alma: sorular yeniden koda göre bağlanır, kesik İngilizce kodları geri yazılır, takma ad kuralı 0035'teki hâline döner.
create temporary table hiz_kayma (kod text, metin text, dogru text) on commit drop;
insert into hiz_kayma values
  ('T.O.7.10', 'Metinler arası karşı',  'T.O.7.9'),
  ('T.O.7.11', 'Metindeki unsurları',   'T.O.7.10'),
  ('T.O.7.13', 'Öyküleyici metinlerd',  'T.O.7.12'),
  ('T.O.7.15', 'Bilgilendirici metin',  'T.O.7.14'),
  ('T.O.7.16', 'Metnin bölümlerini',    'T.O.7.15'),
  ('T.O.7.17', 'Şiirin biçim özellik',  'T.O.7.16'),
  ('T.O.7.18', 'Bilgilendirici metin',  'T.O.7.17'),
  ('T.O.7.19', 'Metindeki söz sanatl',  'T.O.7.18'),
  ('T.O.7.20', 'T.O.7.22. / T.O.7.22.', 'T.O.7.19'),
  ('T.O.7.21', 'Metinden hareketle s',  'T.O.7.20');
update exam_items i set learning_outcome_id = l.id, match_method = 'CODE_EXACT', match_confidence = 1
from exams e, learning_outcomes l, hiz_kayma k
where e.id = i.exam_id and e.grade = 7 and i.subject_code = 'TUR' and i.match_method = 'ALIAS' and k.kod = i.raw_code and norm_label(k.metin) = norm_label(i.raw_text)
  and l.curriculum_version_id = i.curriculum_version_id and l.code = i.raw_code;
delete from learning_outcome_aliases a using hiz_kayma k where a.subject_code = 'TUR' and a.grade = 7 and a.raw_code = k.kod and a.raw_text = k.metin;
-- 5. sınıf İngilizce satırları geri çevrilmez: eski hâlinde aynı koda farklı konular düşüyordu (benzersiz kod kısıtına da takılır).

create or replace function resolve_outcome_in(
  p_subject text, p_vers uuid[], p_code text, p_text text,
  p_school uuid default null, p_publisher uuid default null, p_format uuid default null
) returns table (learning_outcome_id uuid, method text, confidence numeric, curriculum_version_id uuid, outcome_grade smallint)
language plpgsql stable security definer set search_path = public as $$
declare
  vers uuid[] := array(select v.id from curriculum_versions v where v.id=any(p_vers) and (v.school_id is null or (is_approved() and v.school_id=my_school() and v.school_id=p_school and v.publisher_id is not distinct from p_publisher)));
  c text := norm_code(p_code);
  t text := nullif(norm_label(p_text), '');
  n int;
  nd int;
begin
  if coalesce(array_length(vers, 1), 0) = 0 then return; end if;

  -- 1) Onaylı takma ad (aynı okul; yayıncı/biçim eşleşmesi varsa o tercih edilir)
  return query
    select a.learning_outcome_id, 'ALIAS'::text, 1.0::numeric, l.curriculum_version_id, l.grade
    from learning_outcome_aliases a join learning_outcomes l on l.id = a.learning_outcome_id
    where a.school_id = p_school and a.subject_code = p_subject and l.curriculum_version_id = any(vers)
      and ((c is not null and norm_code(a.raw_code) = c) or (t is not null and a.raw_text_norm = t))
    order by (a.publisher_id is not distinct from p_publisher) desc, (a.format_id is not distinct from p_format) desc, a.created_at desc
    limit 1;
  if found then return; end if;

  -- 2) Kod (tam / normalleştirilmiş). Adaylar aynı kod + aynı metinse (sınıftan bağımsız programın sınıflara kopyası, ör. TDE)
  --    tek çıktıdır: en üst sınıftaki alınır. Farklı metinli aynı kod (farklı tema bağlamı) metinle ayrılır; ayrılamazsa çözülmez.
  if c is not null then
    select count(*), count(distinct norm_label(l.title)) into n, nd from learning_outcomes l where l.curriculum_version_id = any(vers) and l.code_norm = c;
    if n >= 1 and nd = 1 then
      return query select l.id, case when l.code = btrim(regexp_replace(p_code, '\.+\s*$', '')) then 'CODE_EXACT' else 'CODE_NORMALIZED' end::text,
                          case when l.code = btrim(regexp_replace(p_code, '\.+\s*$', '')) then 1.0 else 0.97 end::numeric, l.curriculum_version_id, l.grade
        from learning_outcomes l where l.curriculum_version_id = any(vers) and l.code_norm = c order by l.grade desc limit 1;
      return;
    elsif n > 1 and t is not null then
      select count(distinct norm_label(l.title)) into nd from learning_outcomes l where l.curriculum_version_id = any(vers) and l.code_norm = c and norm_label(l.title) like t || '%';
      if nd = 1 then
        return query select l.id, 'CONTEXT_EXACT'::text, 0.95::numeric, l.curriculum_version_id, l.grade
          from learning_outcomes l where l.curriculum_version_id = any(vers) and l.code_norm = c and norm_label(l.title) like t || '%' order by l.grade desc limit 1;
        return;
      end if;
    end if;
  end if;

  -- 3) Metin (tam / önek; önek en az 18 harf). Eşleşenler tek bir kod + metne inmeli (sınıf kopyaları tek sayılır).
  if t is not null then
    select count(distinct coalesce(l.code_norm, l.id::text)) into n from learning_outcomes l where l.curriculum_version_id = any(vers) and norm_label(l.title) = t;
    if n = 1 then
      return query select l.id, 'TEXT_EXACT'::text, 0.95::numeric, l.curriculum_version_id, l.grade
        from learning_outcomes l where l.curriculum_version_id = any(vers) and norm_label(l.title) = t order by l.grade desc limit 1;
      return;
    end if;
    if n = 0 and length(t) >= 18 then
      select count(distinct coalesce(l.code_norm, l.id::text) || '|' || norm_label(l.title)) into n from learning_outcomes l where l.curriculum_version_id = any(vers) and norm_label(l.title) like t || '%';
      if n = 1 then
        return query select l.id, 'TEXT_MATCH'::text, (case when length(t) >= 30 then 0.9 else 0.8 end)::numeric, l.curriculum_version_id, l.grade
          from learning_outcomes l where l.curriculum_version_id = any(vers) and norm_label(l.title) like t || '%' order by l.grade desc limit 1;
        return;
      end if;
    end if;
  end if;
end $$;
