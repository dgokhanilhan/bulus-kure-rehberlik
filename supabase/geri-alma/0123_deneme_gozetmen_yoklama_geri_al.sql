-- 0123 geri alma: deneme yoklamasını yine yalnız hücrenin öğretmeni (1. oturum gözetmeni) alır.
create or replace function etut_hucre_benim(p_hucre uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from etut_hucreler where id = p_hucre and teacher_id = auth.uid())
$$;
create or replace function pg_temp.patch_function(sig text, old_text text, new_text text) returns void language plpgsql as $$
declare def text;
begin
  def := replace(pg_get_functiondef(sig::regprocedure), chr(13), '');
  if position(old_text in def) = 0 then raise exception 'Beklenen fonksiyon metni yok: %', sig; end if;
  execute replace(def, old_text, new_text);
end $$;
select pg_temp.patch_function('etut_yoklama(uuid,uuid,text)',
  $x$((h.teacher_id = auth.uid() or etut_deneme_gozetmeni(h.id)) and is_teacher()$x$, $x$(h.teacher_id = auth.uid() and is_teacher()$x$);
select pg_temp.patch_function('etut_yoklama(uuid,uuid,text)',
  $x$'Yoklamayı etüdün öğretmeni, denemenin gözetmeni ya da rehber öğretmen girer.'$x$, $x$'Yoklamayı etüdün öğretmeni ya da rehber öğretmen girer.'$x$);
drop function if exists etut_deneme_gozetmen_hucreleri();
drop function if exists etut_deneme_gozetmeni(uuid);
