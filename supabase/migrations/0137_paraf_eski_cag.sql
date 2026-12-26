-- 0137: Paraf "Eski Çağ Medeniyetleri" konusu tek bir MEB çıktısına ("Eski Çağ medeniyetlerinde hukukun…") önekten bağlanıyordu.
-- Yayının konusu daha geniştir; soru, denemenin diğer sorularındaki gibi yayının kendi konusuna bağlanır. Konu yayın listesinde
-- durduğu için sonraki Paraf denemeleri de doğrudan ona bağlanır (tam metin önekten önce gelir). Sonuç, net ve puan değişmez.
create temporary table paraf_eski on commit drop as
select i.ctid as satir, i.exam_id, e.name, v.id as surum, v.grade
from exam_items i
join exams e on e.id = i.exam_id
join exam_format_profiles f on f.id = e.format_id and f.school_id is null and f.code = 'PARAF_SONUC_BELGESI_V1'
join curriculum_versions v on v.curriculum_type = 'PDF' and v.school_id = e.school_id and v.publisher_id is not distinct from e.publisher_id
  and v.grade = e.grade and v.subject_code = i.subject_code
where i.subject_code = 'TAR' and i.match_method = 'TEXT_MATCH' and norm_label(i.raw_text) = norm_label('Eski Çağ Medeniyetleri');

insert into learning_outcomes (curriculum_version_id, grade, subject_code, code, title, outcome_type, source_note)
select distinct on (p.surum) p.surum, p.grade, 'TAR', null, 'Eski Çağ Medeniyetleri', 'KAZANIM', 'PDF: ' || p.name || ' · Yönetici ekledi; resmî MEB katalog kaydı değildir.'
from paraf_eski p
where not exists (select 1 from learning_outcomes l where l.curriculum_version_id = p.surum and l.code_norm is null and norm_label(l.title) = norm_label('Eski Çağ Medeniyetleri'));

update exam_items i set learning_outcome_id = l.id, curriculum_version_id = l.curriculum_version_id, outcome_grade = l.grade, match_method = 'MANUAL', match_confidence = 1
from paraf_eski p
join learning_outcomes l on l.curriculum_version_id = p.surum and l.code_norm is null and norm_label(l.title) = norm_label('Eski Çağ Medeniyetleri')
where i.ctid = p.satir and i.exam_id = p.exam_id;
