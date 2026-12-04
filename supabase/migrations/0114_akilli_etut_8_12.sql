-- 0114 · Akıllı Etüt 8. (LGS) ve 12. (YKS) sınıflara açılır.
-- Yalnız sınıf listesi genişler: plan tablosundaki izinli sınıflar ve deneme yayımı hatırlatması. Başka davranış değişmez.
alter table etut_planlari drop constraint etut_planlari_grade_check;
alter table etut_planlari add constraint etut_planlari_grade_check check (grade between 5 and 12);

-- Gövde 0113'ten; değişen yalnız sınıf koşulu (8 ve 12 dahil, LGS dışlaması kalktı)
create or replace function akilli_etut_hatirlat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.status = 'yayinda' and (tg_op = 'INSERT' or old.status is distinct from 'yayinda')
       and new.grade between 5 and 12
       and coalesce((select (s.value)::text::boolean from school_settings s where s.school_id = new.school_id and s.key = 'modul.etut'), true)
       and not exists (select 1 from notifications n where n.type = 'etut' and n.link->>'exam' = new.id::text) then
      insert into notifications (user_id, text, link, type)
      select p.id,
             'Akıllı Etüt: ' || new.grade || '. sınıflarda yeni deneme yayımlandı (' || coalesce(new.short_name, new.name) || '). Etüt önerisi hazır.',
             jsonb_build_object('page', 'etut', 'tab', 'akilli', 'exam', new.id), 'etut'
        from profiles p
       where p.school_id = new.school_id and p.status = 'approved'
         and (p.role = 'admin' or has_role(p.id, 'admin') or (has_role(p.id, 'ogretmen') and p.branch = 'Rehberlik'));
    end if;
  exception when others then
    null; -- hatırlatma yayını asla engellemez
  end;
  return new;
end $$;
revoke all on function akilli_etut_hatirlat() from public, anon, authenticated;
