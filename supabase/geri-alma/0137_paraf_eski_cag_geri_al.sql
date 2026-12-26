-- 0137 geri alma: Paraf "Eski Çağ Medeniyetleri" soruları önceki MEB çıktısına geri bağlanır (yayın konusu listede kalır, zararsızdır).
update exam_items i set learning_outcome_id = l.id, curriculum_version_id = l.curriculum_version_id, outcome_grade = l.grade, match_method = 'TEXT_MATCH', match_confidence = 0.8
from exams e, exam_format_profiles f, learning_outcomes l
where e.id = i.exam_id and f.id = e.format_id and f.school_id is null and f.code = 'PARAF_SONUC_BELGESI_V1'
  and i.subject_code = 'TAR' and i.match_method = 'MANUAL' and norm_label(i.raw_text) = norm_label('Eski Çağ Medeniyetleri')
  and l.id = (select o.id from learning_outcomes o join curriculum_versions v on v.id = o.curriculum_version_id
    where v.curriculum_type <> 'PDF' and v.active and o.subject_code = 'TAR' and o.grade = 9 and norm_label(o.title) like norm_label('Eski Çağ medeniyetlerinde hukukun') || '%'
    order by v.year_from desc limit 1);
