-- 0140 geri alma: 11. sınıf varsayılanı, şablon ve iki deneme yeniden AYT.
update exam_type_defaults set exam_type = 'AYT' where school_id is null and grade = 11 and exam_type = 'TYT';
update exam_templates set exam_types = array_prepend('AYT', exam_types)
where builtin and school_id is null and grade = 11 and name = '11. Sınıf Hız TG Deneme' and not 'AYT' = any(exam_types);
update exams set exam_type = 'AYT'
where id in ('1ab39d54-2f8d-4a7e-80c2-5a9721688c86', '02a1c657-f632-455b-bdc2-e9e7cf1ef493') and grade = 11 and exam_type = 'TYT';
