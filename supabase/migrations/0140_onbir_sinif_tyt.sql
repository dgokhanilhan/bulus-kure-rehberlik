-- 0140: 11. sınıfın 120 soruluk, tek oturumlu denemeleri TYT türündedir (AYT 160 sorudur).
-- D/Y/B/net/kazanım verisine dokunulmaz; exams üzerindeki hatırlatma tetikleyicisi yalnız status değişince çalışır (bildirim gitmez).

-- 1) Excel ve elle girişte 11. sınıfın genel varsayılanı (PDF'te tür soru sayısından çıkarılır)
update exam_type_defaults set exam_type = 'TYT', yks_part = null where school_id is null and grade = 11 and exam_type = 'AYT';

-- 2) 120 soruluk yerleşik 11. sınıf şablonu AYT için önerilmez
update exam_templates set exam_types = array_remove(exam_types, 'AYT')
where builtin and school_id is null and grade = 11 and name = '11. Sınıf Hız TG Deneme' and 'TYT' = any(exam_types);

-- 3) AYT diye kaydedilmiş iki deneme (yalnız bütün karneleri en fazla 120 soruysa; başka ortamda bu kayıtlar yoktur)
update exams e set exam_type = 'TYT'
where e.id in ('1ab39d54-2f8d-4a7e-80c2-5a9721688c86', '02a1c657-f632-455b-bdc2-e9e7cf1ef493')
  and e.grade = 11 and e.exam_type = 'AYT'
  and (select max(n) from (select sum((v->>'d')::int + (v->>'y')::int + (v->>'b')::int) n
       from exam_results r cross join lateral jsonb_each(r.subjects) x(k, v) where r.exam_id = e.id group by r.student_id) t) = 120;
