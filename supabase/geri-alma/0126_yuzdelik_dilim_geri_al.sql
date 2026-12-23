-- 0126 geri alma: yüzdelik dilim sütunu ve fonksiyonları kalkar (okunan yüzdelikler silinir; puan ve netler etkilenmez).
drop function if exists hedef_yuzdelik_guncelle(jsonb);
drop function if exists deneme_yuzdelik_kaydet(uuid, jsonb);
drop function if exists derece_dilim(jsonb);
alter table exam_results drop column if exists derece;
drop function setting_spec();
alter function setting_spec_before_0126() rename to setting_spec;
select ayar_varsayilan_yenile();
