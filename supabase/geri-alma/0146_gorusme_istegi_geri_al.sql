-- 0146 geri alma: veli görüşme istekleri ve görüşmelerdeki öğretmen bilgisi SİLİNİR (planlanmış görüşmeler durur). Önce veriyi yedekle.
-- Site kodu da geri alınmalı (Görüşmeler sayfası ve Bugün bu tabloyu okur).
drop function gorusme_istegi_kapat(uuid, text);
drop function gorusme_istegi_planla(uuid, timestamptz, text);
drop function gorusme_istegi_geri_cek(uuid);
drop function gorusme_iste(uuid, uuid, text, int[], text, text, text);
drop trigger meetings_ogretmen_bildir on meetings;
drop function meetings_ogretmen_bildir();
drop policy meetings_ogretmen on meetings;
create or replace function guard_meeting_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_staff() then return new; end if;
  if (new.id, new.student_id, new.with_whom, new.starts_at, new.note, new.canceled_at, new.created_by, new.created_at, new.durum)
     is distinct from
     (old.id, old.student_id, old.with_whom, old.starts_at, old.note, old.canceled_at, old.created_by, old.created_at, old.durum) then
    raise exception 'Görüşmede yalnız yanıt verilebilir' using errcode = '42501';
  end if;
  new.replied_by := auth.uid();
  return new;
end $$;
drop table gorusme_istegi;
drop table rehber_sinif;
alter table meetings drop column teacher_id;
