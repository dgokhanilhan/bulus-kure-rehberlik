-- 0136: Paraf lise sonuç belgesi biçimi ve 11. sınıf TYT şablonu.
-- Öğrenci başına iki sayfa (sonuç + konu tablosu); soru → konu bağını okuma motoru öğrencilerin sonuçlarından çözer (genel.mjs PARAF).
-- Soru sayıları ve net kuralı örnek karnedeki 16 öğrencinin tamamında doğrulandı (D+Y+B = soru sayısı, 4 yanlış 1 doğru).
-- YALNIZ EKLEME, tekrar çalıştırılabilir.
insert into exam_format_profiles (code, name, parser_family, supported_grades, supported_exam_types, detect, status, builtin, notes)
select 'PARAF_SONUC_BELGESI_V1', 'Paraf lise sonuç belgesi', 'PARAF', '{9,10,11,12}'::smallint[], '{TYT,YKS,GENEL,KURUMSAL}'::text[],
       '{"headers":["Ders / Test","Puan Türü"],"keywords":["Cevap Anahtarı","Öğr.No"]}'::jsonb, 'aktif', true,
       'Sonuç sayfası + konu tablosu sayfası. TYT düzeni 11. sınıf örneğiyle doğrulandı; AYT örneği yok.'
where not exists (select 1 from exam_format_profiles where school_id is null and code = 'PARAF_SONUC_BELGESI_V1');

insert into publisher_formats (publisher_id, format_id)
select p.id, f.id from publishers p join exam_format_profiles f on f.school_id is null and f.code = 'PARAF_SONUC_BELGESI_V1'
where p.school_id is null and p.name = 'Paraf Yayınları'
on conflict do nothing;

do $$
declare t uuid;
begin
  if exists (select 1 from exam_templates where builtin and name = '11. Sınıf TYT (Paraf)') then return; end if;
  insert into exam_templates (name, grade, exam_types, publisher_id, format_id, wrong_per_correct, builtin, source_note)
  select '11. Sınıf TYT (Paraf)', 11, '{TYT}', p.id, f.id, 4, true, 'Paraf 11. sınıf 1. oturum Türkiye geneli (2026–2027), 16 öğrenci'
  from publishers p, exam_format_profiles f
  where p.school_id is null and p.name = 'Paraf Yayınları' and f.school_id is null and f.code = 'PARAF_SONUC_BELGESI_V1' returning id into t;
  if t is null then raise exception 'Paraf Yayınları kaydı bulunamadı'; end if;
  -- TYT "Türkçe" testi lise Türk Dili ve Edebiyatı programını ölçer: konu TDE kataloğunda aranır (12. sınıf TYT şablonuyla aynı)
  insert into exam_template_sections (template_id, key, subject_code, label, question_count, sort, outcome_grades, outcome_subject) values
    (t, 'TUR', 'TUR', 'Türkçe', 40, 1, '{9,10,11}', 'TDE'), (t, 'TAR', 'TAR', 'Tarih', 5, 2, '{9,10,11}', null),
    (t, 'COG', 'COG', 'Coğrafya', 5, 3, '{9,10,11}', null), (t, 'FEL', 'FEL', 'Felsefe', 5, 4, '{10,11}', null),
    (t, 'DIN', 'DIN', 'Din Kültürü', 5, 5, '{9,10,11}', null), (t, 'MAT', 'MAT', 'Matematik', 40, 6, '{9,10,11}', null),
    (t, 'FIZ', 'FIZ', 'Fizik', 7, 7, '{9,10,11}', null), (t, 'KIM', 'KIM', 'Kimya', 7, 8, '{9,10,11}', null),
    (t, 'BIY', 'BIY', 'Biyoloji', 6, 9, '{9,10,11}', null);
end $$;
