-- 0122 geri alma: oturum doğrulaması ders numarasına (0121) döner. Önce saatli kayıtlar silinmeli.
delete from etut_denemeler;
create or replace function etut_deneme_oturumlar_gecerli(o jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(o) = 'array' and jsonb_array_length(o) between 1 and 4
     and not exists (
       select 1 from jsonb_array_elements(o) x
        where jsonb_typeof(x) <> 'object'
           or length(btrim(coalesce(x->>'ad', ''))) not between 1 and 30
           or coalesce(x->>'bas', '') !~ '^[1-5]$' or coalesce(x->>'bit', '') !~ '^[1-5]$'
           or (x->>'bas')::int > (x->>'bit')::int
           or jsonb_typeof(coalesce(x->'gozetmen', '{}'::jsonb)) <> 'object')
$$;
