-- 0109 geri alma: attendance_notify 0080 hâline döner (pilot dışı sınıfta yalnız gelmedi / geç geldi, düzeltme bildirimi yok).
-- 0109'un yoklama_bildirim'e eklediği satırlar zararsızdır (pilot dışı sınıfta okunmaz); istenirse silinebilir.
create or replace function attendance_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare s students; label text;
begin
  if tg_op = 'UPDATE' and old.status = new.status and old.day = new.day then return null; end if;
  if tg_op in ('UPDATE', 'DELETE') and yoklama_pilot(old.student_id) then
    perform yoklama_degisti(old.student_id, old.day);
  end if;
  if tg_op = 'DELETE' then return null; end if;
  if yoklama_pilot(new.student_id) then
    if tg_op = 'INSERT' or old.day <> new.day or old.student_id <> new.student_id then perform yoklama_degisti(new.student_id, new.day); end if;
    return null;
  end if;
  if new.status not in ('devamsiz', 'gec') then return null; end if;
  select * into s from students where id = new.student_id;
  label := case new.status when 'devamsiz' then 'okula gelmedi' else 'okula geç geldi' end;
  perform notify_many(array(select parent_accounts(s.id)) || array(select student_accounts(s.id)),
    s.full_name || ' ' || to_char(new.day, 'DD.MM.YYYY') || ' günü ' || label || '.',
    jsonb_build_object('page', 'okul'));
  return null;
end $$;
