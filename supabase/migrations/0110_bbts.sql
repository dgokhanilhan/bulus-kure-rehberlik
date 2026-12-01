-- 0110: Branş Başarı Takip Sistemi (BBTS). Yöneticiler Hız Yayınları denemelerinde (kurumsal ve Türkiye geneli) her kademede
-- dersin okul ortalamasının denemeden denemeye nasıl değiştiğini izler.
--
-- Ders ortalamaları her zaman exam_results'tan hesaplanır (bu tabloda kopyası yok). Bu tablo yalnız:
--   * hangi denemenin takibe girdiğini (dahil) ve serisini (kurumsal / tg) yöneticinin seçimiyle tutar;
--     satırı olmayan deneme, yayını Hız Yayınları ise takiptedir (kural arayüzde: lib/bbts.ts).
--   * yayının gönderdiği kurum / okul karnesinden okunan özet bilgiyi (karne) saklar: kurum puanı, ilçe / il / Türkiye
--     sırası ve ortalaması, ders ders kurum ortalaması ve Türkiye sırası. Karne PDF'i tarayıcıda okunur, PDF saklanmaz.
-- Öğrenci verisi yok: karne kurumun toplu sonucudur. Yalnız yönetici okur ve yazar (RLS).
-- Geri alma: supabase/geri-alma/0110_bbts_geri_al.sql

create table bbts_deneme (
  exam_id uuid primary key references exams(id) on delete cascade,
  school_id uuid not null references schools(id),
  dahil boolean not null default true,
  seri text check (seri in ('kurumsal', 'tg')),                      -- null: deneme adından anlaşılır
  karne jsonb check (karne is null or (jsonb_typeof(karne) = 'object' and pg_column_size(karne) < 32000)),
  karne_dosya text check (karne_dosya is null or char_length(karne_dosya) between 1 and 200),
  karne_sha256 text check (karne_sha256 is null or karne_sha256 ~ '^[0-9a-f]{64}$'),
  karne_at timestamptz,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index bbts_deneme_school on bbts_deneme (school_id);

-- Okul, denemenin okulundan gelir; kim / ne zaman sunucuda yazılır.
create function bbts_deneme_damga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select school_id into new.school_id from exams where id = new.exam_id;
  if new.school_id is null then raise exception 'Deneme bulunamadı.' using errcode = 'P0002'; end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  if new.karne is null then
    new.karne_dosya := null; new.karne_sha256 := null; new.karne_at := null;
  elsif tg_op = 'INSERT' or old.karne is distinct from new.karne then
    new.karne_at := now();
  end if;
  return new;
end $$;
create trigger bbts_deneme_damga before insert or update on bbts_deneme for each row execute function bbts_deneme_damga();
create trigger audit_bbts_deneme after insert or update or delete on bbts_deneme for each row execute function audit_row();

alter table bbts_deneme enable row level security;
revoke all on bbts_deneme from anon, authenticated;
grant select, insert, update, delete on bbts_deneme to authenticated;
create policy bbts_yonetici on bbts_deneme for all to authenticated
  using (is_admin() and school_id = my_school())
  with check (is_admin() and school_id = my_school());
