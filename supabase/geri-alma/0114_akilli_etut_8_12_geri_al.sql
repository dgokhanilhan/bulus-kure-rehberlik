-- 0114 geri alma: 8. ve 12. sınıf planları önce arşivlenmeli (yoksa kısıt eklenemez).
update etut_planlari set durum = 'arsiv' where grade in (8, 12) and durum <> 'arsiv';
delete from etut_planlari where grade in (8, 12);
alter table etut_planlari drop constraint etut_planlari_grade_check;
alter table etut_planlari add constraint etut_planlari_grade_check check (grade in (5, 6, 7, 9, 10, 11));
-- Hatırlatma fonksiyonunun eski gövdesi için 0113'teki akilli_etut_hatirlat tanımını yeniden çalıştırın.
