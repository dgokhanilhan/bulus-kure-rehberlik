-- 0136 geri alma: yalnız bu şablon/biçimle yüklenmiş deneme yoksa silinir; varsa hiçbir şey silinmez.
do $$
begin
  if exists (select 1 from exams e join exam_templates t on t.id = e.exam_template_id where t.builtin and t.name = '11. Sınıf TYT (Paraf)')
     or exists (select 1 from exams e join exam_format_profiles f on f.id = e.format_id where f.school_id is null and f.code = 'PARAF_SONUC_BELGESI_V1') then
    raise exception 'Bu şablon ya da biçimle yüklenmiş deneme var; önce o denemeler silinmeli.';
  end if;
  delete from exam_template_sections where template_id in (select id from exam_templates where builtin and name = '11. Sınıf TYT (Paraf)');
  delete from exam_templates where builtin and name = '11. Sınıf TYT (Paraf)';
  delete from publisher_formats where format_id in (select id from exam_format_profiles where school_id is null and code = 'PARAF_SONUC_BELGESI_V1');
  delete from exam_format_profiles where school_id is null and code = 'PARAF_SONUC_BELGESI_V1';
end $$;
