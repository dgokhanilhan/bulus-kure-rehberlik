-- 0115 geri alma: ana öğretmen tablosu kalkar; akilli_etut_aktar için 0113'teki gövde yeniden çalıştırılmalı
-- (create function → create or replace function). Konusuna sınıf eklenmiş etütler eski hâline döner:
update etut_hucreler h set konu = regexp_replace(h.konu, '^\d+\. sınıflar · ', '')
  from etut_gunler g where g.id = h.gun_id and h.aciklama ~ '^Akıllı Etüt · ' and h.konu ~ '^\d+\. sınıflar · Pekiştirme · ';
drop table if exists etut_ana_ogretmen;
