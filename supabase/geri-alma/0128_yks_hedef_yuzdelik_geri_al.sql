-- 0128 geri alma. Önce 0130 ve 0129 geri alınmış olmalı (TYT satırı kalmamalı). Okunmuş derece.pt anahtarı zararsızdır, kalır.
drop function aile_hedef_listesi(uuid);
drop function aile_hedef_secenekleri(uuid, text, text, text, text);
drop function aile_hedef_iller(uuid, text, text);
-- Bu üç fonksiyonun ve deneme_yuzdelik_kaydet'in önceki gövdeleri: 0095_aile_hedef_secimi.sql ve 0126_yuzdelik_dilim.sql (yeniden çalıştırılır).
alter table hedef_programlar drop constraint hedef_programlar_puan_turu_check;
alter table hedef_programlar add constraint hedef_programlar_puan_turu_check check (puan_turu in ('SAY', 'EA', 'SOZ', 'DIL'));
alter table hedef_programlar drop column basari_sirasi;
