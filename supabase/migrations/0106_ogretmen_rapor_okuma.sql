-- Raporlar sayfası, öğretmen görünümü: branş öğretmeni derse girdiği öğrencilerin GÖNDERİLMİŞ veli raporlarını yalnız
-- okur ve PDF'ini indirir. Düzenleme / gönderme yok: yazma yetkisi yalnız reports_staff (yönetici + rehber) politikasında.
-- Kısıtlayıcı politikalar (okul sınırı, LGS modülü, aile/öğretmen ayarları) aynen geçerlidir; taslaklar görünmez.
create policy reports_teacher_veli on public.reports for select
  using (type = 'veli' and status = 'sent' and is_teacher() and can_see_student(student_id));

-- Rehber öğretmen yorumu veliye gönderilen metnin parçasıdır: gönderilmiş veli raporunda, öğrenciyi görebilen öğretmen de
-- okur (veli ne gördüyse öğretmen de onu görür). Gövde canlıdaki son tanımdan alınmıştır; yalnız son koşul eklendi.
create or replace function public.report_rehber(p_report uuid)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
declare r reports;
begin
  select * into r from reports where id = p_report;
  if r.id is null or r.rehber_enc is null then return null; end if;
  if (is_staff() and can_see_student(r.student_id))
     or (r.type = 'veli' and r.status = 'sent' and ((r.sent_to_parent and is_parent_of(r.student_id)) or (r.sent_to_student and is_student_self(r.student_id))))
     or (r.type = 'veli' and r.status = 'sent' and is_teacher() and can_see_student(r.student_id)) then
    return extensions.pgp_sym_decrypt(r.rehber_enc, notes_key());
  end if;
  return null;
end $function$;
