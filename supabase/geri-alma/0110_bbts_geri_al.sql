-- 0110 geri alma: BBTS tablosu ve tetikleyicisi kaldırılır. Denemeler ve sonuçlar etkilenmez (ortalamalar exam_results'tan hesaplanır).
drop table if exists bbts_deneme;
drop function if exists bbts_deneme_damga();
