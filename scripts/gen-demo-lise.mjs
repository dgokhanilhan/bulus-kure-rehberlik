// Deneme ortamı (demo.buluskurementor.com) için dolu dolu LİSE verisi: 12/A · SAY, 12/B · EA, 11/A · SAY.
// Bütün isimler uydurmadır. Tarihler current_date'e göredir. seed.sql ve ek-kademeler.sql'den SONRA uygulanır; tekrar çalıştırılabilir.
// Kullanım: node scripts/gen-demo-lise.mjs > supabase/demo/lise.sql
const SCHOOL = '00000000-0000-4000-8000-000000000001'
const REHBER = '00000000-0000-4000-8003-000000000002'
const id = (g, n) => `00000000-0000-4000-${g}-${String(n).padStart(12, '0')}`
const S = (n) => id(8001, n), X = (n) => id(8002, n), U = (n) => id(8003, n), K = (n) => id(8060, n)
const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const j = (v) => `${q(JSON.stringify(v))}::jsonb`
const gun = (n) => `(current_date + ${n})`
const an = (n, s) => `((current_date + ${n}) + time '${s}') at time zone 'Europe/Istanbul'`
const out = []
const sql = (s) => out.push(s)

// ---- sınıflar ve öğrenciler (ilk öğrenci demo hesabı olan öğrencidir; g: başlangıç düzeyi)
const SINIF = [
  { ad: '12/A', g: 12, s: 'A', track: 'SAY', no: 12100, ogr: [['Defne Korkmaz', 0.58], ['Alp Ersoy', 0.72], ['Ceren Tuna', 0.5], ['Mete Güler', 0.4], ['Yağmur Sezer', 0.62], ['Bora Akın', 0.34], ['Selin Uysal', 0.55], ['Tuna Bilgin', 0.46]] },
  { ad: '12/B', g: 12, s: 'B', track: 'EA', no: 12200, ogr: [['Emir Taşkın', 0.5], ['Lara Önal', 0.6], ['Kuzey Aydoğan', 0.38], ['Azra Çetin', 0.54], ['Doruk Yaman', 0.42], ['Melis Erkan', 0.48]] },
  { ad: '11/A', g: 11, s: 'A', track: 'SAY', no: 11100, ogr: [['İpek Soylu', 0.55], ['Rüzgâr Dinç', 0.66], ['Naz Ekinci', 0.44], ['Umut Karaca', 0.36], ['Derin Aksu', 0.6], ['Çınar Özgür', 0.5]] },
]
const CLS = (c) => `(select id from classes where school_id = ${q(SCHOOL)} and grade = ${c.g} and section = ${q(c.s)} limit 1)`
const CRS = (d) => `(select id from courses where school_id = ${q(SCHOOL)} and name = ${q(d)} limit 1)`
for (const c of SINIF) c.ogr = c.ogr.map(([ad, p], i) => ({ ad, p, no: c.no + i + 1, id: S(c.no + i + 1), c, i }))
const HEP = SINIF.flatMap((c) => c.ogr)
const ANA = SINIF.map((c) => c.ogr[0])

const OGRT = [
  ['tde', 'Leyla Ekin', 'edebiyat', 'Türk Dili ve Edebiyatı'], ['mat', 'Cansu Yalçın', 'matematik.lise', 'Matematik'], ['fiz', 'Barış Uçar', 'fizik', 'Fizik'], ['kim', 'Sevgi Ateş', 'kimya', 'Kimya'],
  ['biy', 'Melek Duru', 'biyoloji', 'Biyoloji'], ['tar', 'Orhan Keskin', 'tarih', 'Tarih'], ['cog', 'Ayten Gök', 'cografya', 'Coğrafya'], ['fel', 'Volkan Işıl', 'felsefe', 'Felsefe'],
].map(([k, ad, e, b], i) => ({ k, ad, email: `${e}@buluskure.k12.tr`, b, id: U(300 + i), pass: 'Ogretmen123!' }))
const T = Object.fromEntries(OGRT.map((t) => [t.k, t]))
const AILE = [
  { ad: 'Hande Korkmaz', email: 'hande.korkmaz@ornek.com', cocuk: ANA[0], rel: 'Anne' },
  { ad: 'Serkan Taşkın', email: 'serkan.taskin@ornek.com', cocuk: ANA[1], rel: 'Baba' },
  { ad: 'Nevin Soylu', email: 'nevin.soylu@ornek.com', cocuk: ANA[2], rel: 'Anne' },
].map((v, i) => ({ ...v, id: U(320 + i) }))
const OGRH = ['defne.korkmaz', 'emir.taskin', 'ipek.soylu'].map((e, i) => ({ email: `${e}@ornek.com`, o: ANA[i], id: U(330 + i) }))

sql(`-- Yalnız DENEME ORTAMI (staging) içindir. Üretim: node scripts/gen-demo-lise.mjs > supabase/demo/lise.sql
-- 11 ve 12. sınıf demo öğrencileri, veli / öğrenci hesapları ve dolu örnek veri. Uydurma isimler; demo şifreler.
begin;
-- Tekrar çalıştırılabilir: önceki lise demosu kaldırılır
delete from exams where id between ${q(X(500))} and ${q(X(599))};
delete from homework where id between ${q(K(1))} and ${q(K(999))} or id between ${q(K(4000))} and ${q(K(4199))};
delete from tasks where id between ${q(K(4000))} and ${q(K(4199))};
delete from meetings where id between ${q(K(4000))} and ${q(K(4199))};
delete from notes where id between ${q(K(4000))} and ${q(K(4199))};
delete from announcements where id between ${q(K(1000))} and ${q(K(1099))};
delete from calendar_events where id between ${q(K(1100))} and ${q(K(1199))};
delete from yaklasan_denemeler where id between ${q(K(1200))} and ${q(K(1299))};
delete from conversations where id between ${q(K(1300))} and ${q(K(1399))};
delete from timetable where id between ${q(K(2000))} and ${q(K(2999))};
update profiles set student_id = null where id between ${q(U(300))} and ${q(U(399))};
update classes set homeroom_teacher_id = null where homeroom_teacher_id between ${q(U(300))} and ${q(U(399))};
delete from students where id between ${q(S(11100))} and ${q(S(12299))};
delete from auth.users where id between ${q(U(300))} and ${q(U(399))};`)
sql(`insert into classes (school_id, grade, section, track) values ${SINIF.map((c) => `(${q(SCHOOL)}, ${c.g}, ${q(c.s)}, ${q(c.track)})`).join(', ')} on conflict do nothing;`)
for (const c of SINIF) sql(`update classes set track = ${q(c.track)} where id = ${CLS(c)};`)
sql(`insert into students (id, school_id, full_name, class_name, class_id, school_no) values\n${HEP.map((o) => `  (${q(o.id)}, ${q(SCHOOL)}, ${q(o.ad)}, (select name from classes where id = ${CLS(o.c)}), ${CLS(o.c)}, '${o.no}')`).join(',\n')};`)

// ---- hesaplar
function hesap(u, meta, pass) {
  sql(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', ${q(u.id)}, 'authenticated', 'authenticated', ${q(u.email)}, extensions.crypt(${q(pass)}, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, ${j({ school: 'bulus-kure', ...meta })}, now() - interval '90 days', now() - interval '90 days', '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), ${q(u.id)}, ${q(u.id)}, ${j({ sub: u.id, email: u.email, email_verified: true })}, 'email', now(), now(), now());`)
}
for (const t of OGRT) hesap(t, { full_name: t.ad, role: 'ogretmen', branch: t.b }, t.pass)
for (const v of AILE) hesap(v, { full_name: v.ad, role: 'veli', declared: { childName: v.cocuk.ad, childClass: `${v.cocuk.c.ad} · ${v.cocuk.c.track}`, relation: v.rel } }, 'Veli1234!')
for (const h of OGRH) hesap({ ...h }, { full_name: h.o.ad, role: 'ogrenci', declared: { className: `${h.o.c.ad} · ${h.o.c.track}`, schoolNo: String(h.o.no) } }, 'Ogrenci123!')
sql(`update profiles set status = 'approved', approved_at = now() - interval '89 days', acik_riza_version = 'ACIK-RIZA-1.0', acik_riza_at = now() where id between ${q(U(300))} and ${q(U(399))};`)
for (const v of AILE) sql(`insert into parent_links (parent_id, student_id, relation) values (${q(v.id)}, ${q(v.cocuk.id)}, ${q(v.rel)}) on conflict do nothing;`)
for (const h of OGRH) sql(`update profiles set student_id = ${q(h.o.id)} where id = ${q(h.id)};`)
SINIF.forEach((c, i) => sql(`update classes set homeroom_teacher_id = ${q([T.fiz, T.tar, T.kim][i].id)} where id = ${CLS(c)};`))

// ---- ders programı (öğretmen çakışmasız, açgözlü)
const PLAN = {
  SAY: [['Matematik', 8, 'mat'], ['Fizik', 5, 'fiz'], ['Kimya', 5, 'kim'], ['Biyoloji', 5, 'biy'], ['Türk Dili ve Edebiyatı', 5, 'tde'], ['Tarih', 2, 'tar'], ['Coğrafya', 2, 'cog'], ['Felsefe', 2, 'fel'], ['Rehberlik ve Yönlendirme', 1, null]],
  EA: [['Matematik', 8, 'mat'], ['Türk Dili ve Edebiyatı', 9, 'tde'], ['Tarih', 6, 'tar'], ['Coğrafya', 5, 'cog'], ['Felsefe', 4, 'fel'], ['Fizik', 1, 'fiz'], ['Kimya', 1, 'kim'], ['Rehberlik ve Yönlendirme', 1, null]],
}
const dolu = new Set(), program = []
for (const c of SINIF) {
  const kalan = PLAN[c.track].map((x) => [...x])
  for (let p = 1; p <= 7; p++) for (let g = 1; g <= 5; g++) {
    const aday = kalan.filter((x) => x[1] > 0 && !dolu.has(`${x[2]}|${g}|${p}`) && program.filter((y) => y.c === c && y.g === g && y.d === x[0]).length < 2).sort((a, b) => b[1] - a[1])[0]
    if (!aday) continue
    aday[1]--
    if (aday[2]) dolu.add(`${aday[2]}|${g}|${p}`)
    program.push({ c, g, p, d: aday[0], t: aday[2] })
  }
}
sql(`insert into timetable (id, school_id, class_id, weekday, period, subject, teacher_id, course_id) values\n${program.map((x, i) => `  (${q(K(2000 + i))}, ${q(SCHOOL)}, ${CLS(x.c)}, ${x.g}, ${x.p}, ${q(x.d)}, ${q(x.t ? T[x.t].id : REHBER)}, ${CRS(x.d)})`).join(',\n')}\non conflict do nothing;`)
const atama = [...new Map(program.map((x) => [`${x.c.ad}|${x.d}`, x])).values()]
sql(`insert into teaching_assignments (school_id, class_id, course_id, teacher_id) values\n${atama.map((x) => `  (${q(SCHOOL)}, ${CLS(x.c)}, ${CRS(x.d)}, ${q(x.t ? T[x.t].id : REHBER)})`).join(',\n')}\non conflict do nothing;`)

// ---- denemeler: soruların kazanımı katalogdan, cevaplar ve netler öğrencinin düzeyine göre (belirlenimci) üretilir
const DEN = [
  { n: 500, ad: 'TYT Türkiye Geneli 1', g: 12, tip: 'YKS', part: 'TYT', yay: 'Örnek Yayınları', d: -77, k: 18420 },
  { n: 501, ad: 'TYT Türkiye Geneli 2', g: 12, tip: 'YKS', part: 'TYT', yay: 'Örnek Yayınları', d: -56, k: 21360 },
  { n: 502, ad: 'AYT Türkiye Geneli 1', g: 12, tip: 'YKS', part: 'AYT', yay: 'Örnek Yayınları', d: -42, k: 15240 },
  { n: 503, ad: 'TYT Türkiye Geneli 3', g: 12, tip: 'YKS', part: 'TYT', yay: 'Örnek Yayınları', d: -28, k: 19875 },
  { n: 504, ad: 'AYT Türkiye Geneli 2', g: 12, tip: 'YKS', part: 'AYT', yay: 'Örnek Yayınları', d: -14, k: 14680 },
  { n: 505, ad: 'TYT Türkiye Geneli 4', g: 12, tip: 'YKS', part: 'TYT', yay: 'Örnek Yayınları', d: -5, k: 22410 },
  { n: 510, ad: '11. Sınıf AYT Denemesi 1', g: 11, tip: 'AYT', part: null, yay: 'Örnek Yayınları', d: -70, k: 9640 },
  { n: 511, ad: '11. Sınıf AYT Denemesi 2', g: 11, tip: 'AYT', part: null, yay: 'Örnek Yayınları', d: -49, k: 10210 },
  { n: 512, ad: '11. Sınıf AYT Denemesi 3', g: 11, tip: 'AYT', part: null, yay: 'Örnek Yayınları', d: -28, k: 9980 },
  { n: 513, ad: '11. Sınıf AYT Denemesi 4', g: 11, tip: 'AYT', part: null, yay: 'Örnek Yayınları', d: -7, k: 11350 },
]
sql(`insert into exams (id, school_id, name, publisher, exam_date, published_at, published_by, grade, exam_type, yks_part, exam_template_id, status) values\n${DEN.map((e) => `  (${q(X(e.n))}, ${q(SCHOOL)}, ${q(e.ad)}, ${q(e.yay)}, ${gun(e.d)}, ${an(e.d + 2, '16:00')}, ${q(REHBER)}, ${e.g}, ${q(e.tip)}, ${q(e.part)}, (select t.id from exam_templates t where t.builtin and t.grade = ${e.g} and ${q(e.part ?? 'AYT')} = any(t.exam_types) order by t.name limit 1), 'yayinda')`).join(',\n')};
create function pg_temp.rs(t text) returns double precision language sql immutable as $$ select ('x' || substr(md5(t), 1, 8))::bit(32)::bigint / 4294967296.0 $$;
insert into exam_items (exam_id, section_key, q_no, subject_code, correct_answer, outcome_grade, curriculum_version_id, learning_outcome_id, match_method, match_confidence, booklet)
select e.id, s.key, n, s.subject_code, substr('ABCDE', 1 + floor(pg_temp.rs(e.id || s.key || n) * 5)::int, 1), o.grade, o.curriculum_version_id, o.id, case when o.id is null then 'UNRESOLVED' else 'CODE_EXACT' end, case when o.id is null then null else 1 end, 'A'
from exams e join exam_template_sections s on s.template_id = e.exam_template_id
cross join lateral generate_series(1, s.question_count) n
left join lateral (
  -- Bölüm başına az sayıda konu: tekrar eden hatalar görülebilsin
  select z.* from (select lo.*, row_number() over (order by md5(lo.id::text || s.key)) sira from learning_outcomes lo join curriculum_versions v on v.id = lo.curriculum_version_id
    where lo.active and v.curriculum_type = 'LEGACY' and lo.outcome_type = 'KAZANIM' and lo.subject_code = coalesce(s.outcome_subject, s.subject_code) and lo.grade = any(coalesce(s.outcome_grades, array[e.grade]))) z
  where z.sira = 1 + (n * 7 + ascii(substr(e.name, length(e.name)))) % 18 limit 1) o on true
where e.id between ${q(X(500))} and ${q(X(599))};`)
const DUZEY = HEP.map((o) => `(${q(o.id)}::uuid, ${o.c.g}, '${o.c.track}', ${o.p})`)
sql(`create temp table lise_duzey on commit drop as select * from (values ${DUZEY.join(', ')}) v(sid, g, alan, p);
create temp table lise_cevap on commit drop as
select i.exam_id, d.sid, i.section_key, i.q_no, i.correct_answer, e.exam_type, e.yks_part, d.alan,
  case when i.section_key = 'FEL2' then '_'
       when r1 < b.p then i.correct_answer
       when r1 < b.p + (1 - b.p) * 0.55 then lower(substr('ABCDE', 1 + (strpos('ABCDE', i.correct_answer) + floor(r2 * 4)::int) % 5, 1))
       else '_' end c
from exam_items i join exams e on e.id = i.exam_id join lise_duzey d on d.g = e.grade
cross join lateral (select pg_temp.rs(d.sid::text || i.exam_id || i.section_key || i.q_no) r1, pg_temp.rs('y' || d.sid || i.exam_id || i.section_key || i.q_no) r2) r
-- Düzey zamanla artar; alan dışı bölümler ve öğrencinin "zor" konuları düşer
cross join lateral (select greatest(0.04, least(0.95, d.p + (current_date + 85 - e.exam_date) * -0.0 + (85 - (current_date - e.exam_date)) * 0.0021
    + case when i.section_key in ('TUR', 'TDE') then 0.1 when i.section_key = 'FIZ' then -0.06 else 0 end
    - case when d.alan = 'SAY' and left(i.section_key, 3) in ('TAR', 'COG', 'FEL') and coalesce(e.yks_part, 'AYT') = 'AYT' then 0.38 when d.alan = 'EA' and i.section_key in ('FIZ', 'KIM', 'BIY') then 0.42 else 0 end
    - case when pg_temp.rs(d.sid::text || coalesce(i.learning_outcome_id::text, '')) < 0.22 then 0.3 else 0 end)) p) b
where e.id between ${q(X(500))} and ${q(X(599))} and not (e.name like '%Geneli 2' and e.yks_part = 'TYT' and d.sid = ${q(HEP[5].id)});
create temp table lise_ders on commit drop as
select exam_id, sid, section_key, string_agg(c, '' order by q_no) cevap, count(*) filter (where c = upper(c) and c <> '_') d, count(*) filter (where c <> upper(c)) y, count(*) filter (where c = '_') b, count(*) n
from lise_cevap group by 1, 2, 3;
create temp table lise_sonuc on commit drop as
select l.exam_id, l.sid, e.yks_part, e.exam_type, z.alan,
  jsonb_object_agg(section_key, case when section_key = 'FEL2' then '{"na": true}'::jsonb else jsonb_build_object('d', d, 'y', y, 'b', b, 'net', round(d - y / 4.0, 2)) end) subjects,
  jsonb_object_agg(section_key, cevap) answers,
  sum(d - y / 4.0) filter (where section_key <> 'FEL2') net, sum(n) filter (where section_key <> 'FEL2') soru,
  coalesce(sum(d - y / 4.0) filter (where section_key = 'MAT'), 0) m,
  coalesce(sum(d - y / 4.0) filter (where section_key in ('FIZ', 'KIM', 'BIY')), 0) f,
  coalesce(sum(d - y / 4.0) filter (where section_key in ('TDE', 'TAR', 'TAR1', 'COG', 'COG1')), 0) ea,
  coalesce(sum(d - y / 4.0) filter (where section_key not in ('MAT', 'FIZ', 'KIM', 'BIY', 'FEL2')), 0) soz
from lise_ders l join exams e on e.id = l.exam_id join lise_duzey z on z.sid = l.sid group by 1, 2, 3, 4, 5;
insert into exam_results (exam_id, student_id, score, subjects, answers, outcomes_ok, source, total_net, success_pct, derece)
select exam_id, sid, tyt, subjects, answers, true,
  jsonb_build_object('format', 'DEMO', 'booklets', (select jsonb_object_agg(k, 'A') from jsonb_object_keys(subjects) k),
    'scores', case when tyt is not null then jsonb_build_object('SAY', tyt) else jsonb_build_object('SAY', say, 'EA', eap, 'SOZ', sozp) end),
  round(net, 2), round(100 * net / soru, 2),
  jsonb_build_object('tr', jsonb_build_object('s', s, 'k', k, 'y', round(s * 100.0 / k, 2)),
                     'il', jsonb_build_object('s', greatest(1, round(s * 0.012)), 'k', round(k * 0.0135), 'y', round(greatest(1, round(s * 0.012)) * 100.0 / round(k * 0.0135), 2)), 'tek', false)
    || case when tyt is null then jsonb_build_object('pt', alan) else '{}'::jsonb end
from (
  select r.*, kk.k, greatest(1, round(kk.k * power(1 - (coalesce(tyt, case when alan = 'EA' then eap else say end) - 100) / 420.0, 2.4)))::int s
  from (select x.*, case when x.yks_part = 'TYT' then round(100 + net * 3.33, 3) end tyt,
          round(least(500, 100 + (m * 3 + f * 3) * 80.0 / 60.0), 3) say, round(least(500, 100 + (m * 3 + ea * 3) * 80.0 / 60.0), 3) eap, round(least(500, 100 + soz * 3.6), 3) sozp from lise_sonuc x) r
  join (values ${DEN.map((e) => `(${q(X(e.n))}::uuid, ${e.k})`).join(', ')}) kk(eid, k) on kk.eid = r.exam_id
) y;`)
sql(`insert into yaklasan_denemeler (id, school_id, name, exam_date, grade, publisher, created_by) values
  (${q(K(1200))}, ${q(SCHOOL)}, 'AYT Türkiye Geneli 3', ${gun(9)}, 12, 'Örnek Yayınları', ${q(REHBER)}),
  (${q(K(1201))}, ${q(SCHOOL)}, 'TYT Türkiye Geneli 5', ${gun(23)}, 12, 'Örnek Yayınları', ${q(REHBER)}),
  (${q(K(1202))}, ${q(SCHOOL)}, '11. Sınıf AYT Denemesi 5', ${gun(16)}, 11, 'Örnek Yayınları', ${q(REHBER)});`)

// ---- hedefler: ÖSYM 2026 listesinden (yerleşik); ikisi öğretmenin, biri ailenin eklediği
const HEDEF = [
  [ANA[0], [['SAY', 'Bilgisayar Mühendisliği', 'Ankara'], ['SAY', 'Eczacılık', 'Eskişehir'], ['SAY', 'Fizyoterapi ve Rehabilitasyon', 'Zonguldak'], ['TYT', 'Bilgisayar Programcılığı', 'Bartın']]],
  [ANA[1], [['EA', 'Hukuk', 'Ankara'], ['EA', 'İşletme', 'Bartın'], ['EA', 'Psikoloji', 'Bolu']]],
  [ANA[2], [['SAY', 'Mimarlık', 'Ankara'], ['SAY', 'Hemşirelik', 'Bartın'], ['SAY', 'Diş Hekimliği', 'Zonguldak']]],
]
for (const [i, [o, l]] of HEDEF.entries()) {
  l.forEach(([tur, prog, il], n) =>
    sql(`insert into ogrenci_hedefleri (school_id, student_id, program_id) select ${q(SCHOOL)}, ${q(o.id)}, id from hedef_programlar where school_id is null and sinav = 'YKS' and yil = 2026 and puan_turu = '${tur}' and il = ${q(il)} and program like ${q(prog + '%')} and basari_sirasi is not null and kontenjan >= 20 order by length(program), basari_sirasi limit 1 on conflict do nothing;`))
  sql(`update ogrenci_hedefleri set created_by = ${q(REHBER)} where student_id = ${q(o.id)};`)
  sql(`update ogrenci_hedefleri set created_by = ${q(i === 1 ? OGRH[i].id : AILE[i].id)} where id = (select h.id from ogrenci_hedefleri h join hedef_programlar p on p.id = h.program_id where h.student_id = ${q(o.id)} and p.program like ${q(l[1][1] + '%')} limit 1);`)
}

// ---- görevler
const GOREV = [
  [0, 'MAT', 'Türev: maksimum ve minimum problemleri', 40, 26, 3, -3, 'Her gün 10 soru; çözemediklerini işaretle.'], [0, 'FIZ', 'Çembersel hareket', 25, 0, 6, -1, 'Önce konu özetini oku.'], [0, 'KIM', 'Kimyasal tepkimelerde denge', 30, 30, -2, -9, null],
  [0, 'TUR', 'Paragraf: 20 dakikada 20 soru', 100, 100, -6, -13, null], [0, 'BIY', 'Fotosentez ve kemosentez', 20, 8, 5, -2, null],
  [1, 'MAT', 'TYT problemler: yaş ve işçi', 50, 34, 4, -3, 'Süre tutarak çöz.'], [1, 'TDE', 'Cumhuriyet dönemi şiiri', 30, 30, -3, -10, null], [1, 'TAR', 'Kurtuluş Savaşı hazırlık dönemi', 25, 10, 5, -2, null], [1, 'COG', 'Türkiye’de nüfus ve yerleşme', 20, 20, -1, -8, null],
  [2, 'MAT', 'Trigonometrik fonksiyonlar', 40, 22, 4, -3, 'Birim çemberi çizerek başla.'], [2, 'FIZ', 'Newton’un hareket yasaları', 30, 30, -2, -9, null], [2, 'KIM', 'Gazlar: ideal gaz denklemi', 25, 5, 6, -1, null], [2, 'BIY', 'Sinir sistemi', 20, 20, -5, -12, null],
]
const gorevSat = GOREV.map(([a, d, t, n, c, son, ol, not], i) => `  (${q(K(3000 + i))}, ${q(ANA[a].id)}, '${d}', ${q(t)}, ${n}, ${c}, ${gun(son)}, false, true, ${q(not)}, ${q(REHBER)}, ${an(ol, '15:20')}, ${c >= n ? an(son - 1, '20:10') : 'null'})`)
sql(`insert into tasks (id, student_id, subject, topic, question_count, solved, due_date, weekly, parent_visible, note, created_by, created_at, completed_at) values\n${gorevSat.join(',\n')};`)
sql(`insert into konu_calisma (student_id, konu, calisti_at) values ${ANA.flatMap((o) => [`(${q(o.id)}, 'Türev', ${an(-1, '20:30')})`, `(${q(o.id)}, 'Paragraf', ${an(-3, '19:30')})`]).join(', ')} on conflict do nothing;`)

// ---- görüşmeler, kararlar, notlar
ANA.forEach((o, i) => {
  const v = AILE[i].id, m = (n) => K(3100 + i * 10 + n)
  sql(`insert into meetings (id, student_id, with_whom, starts_at, note, reply, replied_by, created_by, created_at) values
  (${q(m(0))}, ${q(o.id)}, 'veli', ${an(3, '14:10')}, 'Deneme sonuçları ve üniversite hedefleri', 'ok', ${q(v)}, ${q(REHBER)}, ${an(-3, '11:00')}),
  (${q(m(1))}, ${q(o.id)}, 'ogrenci', ${an(5, '12:35')}, 'Haftalık çalışma planı', null, null, ${q(REHBER)}, ${an(-1, '11:00')}),
  (${q(m(2))}, ${q(o.id)}, 'ikisi', ${an(-20, '15:00')}, 'Dönem hedefleri ve sınav takvimi', 'ok', ${q(v)}, ${q(REHBER)}, ${an(-26, '11:00')});
insert into gorusme_karar (school_id, student_id, meeting_id, metin, durum, created_by, created_at) values
  (${q(SCHOOL)}, ${q(o.id)}, ${q(m(2))}, 'Hafta içi her gün 90 dakika planlı çalışma', 'yapildi', ${q(REHBER)}, ${an(-20, '15:40')}),
  (${q(SCHOOL)}, ${q(o.id)}, ${q(m(2))}, 'Her denemeden sonra yanlış analizi', 'acik', ${q(REHBER)}, ${an(-20, '15:41')});`)
  sql(`insert into notes (student_id, author_id, visibility, body, created_at) values
  (${q(o.id)}, ${q(REHBER)}, 'veli', ${q(`${o.ad.split(' ')[0]} bu hafta çalışma planına düzenli uydu; emeği için teşekkür ederiz.`)}, ${an(-2, '14:00')}),
  (${q(o.id)}, ${q(T.mat.id)}, 'veli', 'Derste soru çözümüne istekle katılıyor. Evde kısa ama düzenli tekrar yeterli olur.', ${an(-6, '14:00')}),
  (${q(o.id)}, ${q(T.mat.id)}, 'ogretmen', 'Konuyu kavrıyor; denemede süre yönetimi üzerinde duralım.', ${an(-8, '14:00')});`)
})

// ---- raporlar (son iki deneme)
const RAPOR = [
  { ex: [505, 504], genel: 'Defne, son denemelerde netlerini adım adım yükseltti. TYT’de Türkçe ve matematik birlikte ilerliyor.', guclu: 'Türkçede paragraf sorularında ve matematikte temel konularda güçlü.', gelisim: 'Fizikte çembersel hareket ve matematikte türev problemleri tekrar edilirse netler hızla artar.', oneriler: 'Her gün 10 türev sorusu\nHaftada iki kez 20 dakikalık paragraf çalışması\nDeneme sonrası yanlış analizi' },
  { ex: [505, 504], genel: 'Emir, son denemede hedeflediği puana biraz daha yaklaştı. Edebiyat ve tarih netleri istikrarlı.', guclu: 'Edebiyat ve tarih sorularında düzenli bir yükseliş var.', gelisim: 'TYT matematikte problem sorularında süreyi iyi kullanmak netleri artıracak.', oneriler: 'Günde 15 problem sorusu\nHaftada bir tarih tekrar testi\nHedef bölümlerin tabanlarını birlikte incelemek' },
  { ex: [513, 512], genel: 'İpek, 11. sınıf denemelerinde kendi sonuçlarını düzenli olarak geliştiriyor.', guclu: 'Biyoloji ve matematikte konuları iyi kavramış.', gelisim: 'Fizikte kuvvet ve hareket konularının tekrarı yararlı olur.', oneriler: 'Haftada üç gün fizik soru çözümü\nTrigonometri özet kartları\nPazar günü haftalık tekrar' },
]
RAPOR.forEach((r, i) => r.ex.forEach((e, n) => {
  const rid = K(3200 + i * 10 + n), o = ANA[i]
  sql(`insert into reports (id, type, student_id, exam_id, body, ai_generated, status, sent_to_parent, sent_to_student, created_by, sent_at) values (${q(rid)}, 'veli', ${q(o.id)}, ${q(X(e))}, ${j({ genel: r.genel, guclu: r.guclu, gelisim: r.gelisim, oneriler: r.oneriler, mentor: 'Emeğin için teşekkürler; planına sadık kaldıkça hedefine yaklaşıyorsun.', ai: false })}, false, 'sent', true, true, ${q(REHBER)}, ${an(DEN.find((x) => x.n === e).d + 3, '17:30')});
insert into report_recipients (report_id, user_id) values (${q(rid)}, ${q(AILE[i].id)}), (${q(rid)}, ${q(OGRH[i].id)});`)
}))

// ---- ödevler
const ODEV = { Matematik: [['Türev testi 4', 'mat'], ['Limit ve süreklilik özeti', 'mat'], ['Problemler: 30 soru', 'mat']], 'Türk Dili ve Edebiyatı': [['Roman incelemesi: ilk 100 sayfa', 'tde'], ['Paragraf testi 12', 'tde']], Fizik: [['Atışlar soru kâğıdı', 'fiz']], Kimya: [['Gazlar çalışma kâğıdı', 'kim']], Tarih: [['Kurtuluş Savaşı kronolojisi', 'tar']] }
let h = 0
for (const c of SINIF) for (const [d, l] of Object.entries(ODEV)) l.forEach(([t, k], i) => {
  const hid = K(++h), ver = -2 - i * 6, son = ver + 5
  sql(`insert into homework (id, school_id, class_id, course_id, teacher_id, title, description, assigned_on, due_on, created_at) values (${q(hid)}, ${q(SCHOOL)}, ${CLS(c)}, ${CRS(d)}, ${q(T[k].id)}, ${q(t)}, 'Çözüm adımlarını deftere yaz; takıldığın soruyu işaretle.', ${gun(ver)}, ${gun(son)}, ${an(ver, '12:40')});`)
  if (son < 0) sql(`update homework_students set status = case when pg_temp.rs(student_id::text || homework_id) < 0.78 then 'yapti' when pg_temp.rs(student_id::text || homework_id) < 0.92 then 'eksik' else 'yapmadi' end, checked_by = ${q(T[k].id)}, checked_at = ${an(son + 1, '13:00')} where homework_id = ${q(hid)};`)
})

// ---- yoklama, takvim, duyuru, mesaj
sql(`insert into attendance (school_id, student_id, day, status, note, created_by)
select ${q(SCHOOL)}, s.id, g::date, case when pg_temp.rs(s.id::text || g) < 0.012 then 'devamsiz' when pg_temp.rs(s.id::text || g) < 0.024 then 'gec' else 'izinli' end, null, ${q(REHBER)}
from students s cross join generate_series(current_date - 60, current_date - 1, interval '1 day') g
where s.id between ${q(S(11100))} and ${q(S(12299))} and extract(isodow from g) <= 5 and pg_temp.rs(s.id::text || g) < 0.032 on conflict do nothing;`)
const ev = [
  ['AYT Türkiye Geneli 3', 'deneme', 9, 9, '10:00', '13:00', 'Okul binası', 12, 'A'], ['TYT Türkiye Geneli 5', 'deneme', 23, 23, '10:15', '13:00', 'Okul binası', 12, 'A'], ['Matematik 2. yazılı', 'yazili', 4, 4, '10:10', '10:50', null, 12, 'A'],
  ['AYT Türkiye Geneli 3', 'deneme', 9, 9, '10:00', '13:00', 'Okul binası', 12, 'B'], ['Edebiyat 2. yazılı', 'yazili', 6, 6, '11:00', '11:40', null, 12, 'B'], ['Fizik 2. yazılı', 'yazili', 5, 5, '09:20', '10:00', null, 11, 'A'],
]
sql(`insert into calendar_events (id, school_id, title, type, starts_on, ends_on, starts_at, ends_at, location, target, level, class_id, audience, created_by) values
${ev.map(([t, ty, a, b, s1, s2, y, g, s], i) => `  (${q(K(1100 + i))}, ${q(SCHOOL)}, ${q(t)}, '${ty}', ${gun(a)}, ${gun(b)}, '${s1}', '${s2}', ${q(y)}, 'sinif', null, ${CLS({ g, s })}, '{veli,ogrenci,ogretmen}', ${q(REHBER)})`).join(',\n')},
  (${q(K(1150))}, ${q(SCHOOL)}, 'Mezunlarla kariyer günü', 'diger', ${gun(12)}, ${gun(12)}, '13:20', '14:50', 'Konferans salonu', 'kademe', 'lise', null, '{veli,ogrenci,ogretmen}', ${q(REHBER)});`)
sql(`insert into announcements (id, school_id, title, body, scope, level, audience, created_by, author_name, created_at) values
  (${q(K(1000))}, ${q(SCHOOL)}, 'Üniversite tanıtım günleri', 'Lise öğrencilerimiz için üniversite tanıtım günleri başvuruları rehberlik servisinde.', 'kademe', 'lise', '{veli,ogrenci}', ${q(REHBER)}, 'Selin Aksoy', ${an(-4, '10:00')}),
  (${q(K(1001))}, ${q(SCHOOL)}, 'YKS deneme takvimi', 'Bu dönemin TYT ve AYT denemeleri takvime eklendi. Öğrencilerimizin sınav günü 09:45’te okulda olmaları gerekir.', 'kademe', 'lise', '{veli,ogrenci}', ${q(REHBER)}, 'Selin Aksoy', ${an(-9, '10:00')});`)
const SOHBET = [
  ['Merhaba hocam, Defne türev konusunda zorlandığını söylüyor. Evde nasıl destek olabiliriz?', 'Merhaba, her gün 10 soruluk kısa tekrarlar çok işe yarar. Görevlerine ekledik, birlikte takip edebiliriz.', 'Çok teşekkürler, takip ediyoruz.'],
  ['Merhaba hocam, Emir problem sorularında süreyi yetiştiremiyor.', 'Merhaba, süre tutarak günde 15 soru çözmesi iyi olur. Çarşamba etüdünde birlikte bakacağız.', 'Teşekkür ederiz.'],
  ['Merhaba, İpek trigonometriye hangi kaynaktan çalışsın?', 'Merhaba, derste dağıttığım özet yeterli; ardından görevindeki 40 soruyu çözebilir.', 'Teşekkürler hocam.'],
]
SOHBET.forEach((l, i) => {
  const cid = K(1300 + i), v = AILE[i].id
  sql(`insert into conversations (id, school_id, student_id, parent_id, teacher_id, created_at, last_at) values (${q(cid)}, ${q(SCHOOL)}, ${q(ANA[i].id)}, ${q(v)}, ${q(T.mat.id)}, ${an(-3, '19:12')}, ${an(-2, '08:10')});
insert into messages (conversation_id, sender_id, body, created_at, read_at) values (${q(cid)}, ${q(v)}, ${q(l[0])}, ${an(-3, '19:12')}, ${an(-3, '19:40')}), (${q(cid)}, ${q(T.mat.id)}, ${q(l[1])}, ${an(-3, '20:05')}, ${an(-3, '21:00')}), (${q(cid)}, ${q(v)}, ${q(l[2])}, ${an(-2, '08:10')}, ${an(-2, '09:00')});`)
})

// ---- diğer demo hesapları (5–8. sınıf): güncel tarih, yüzdelik, görev, görüşme, not, ödev ve yemek. Öğrenci yoksa satır eklenmez.
const MAT = U(3)
const DIGER = [
  { sid: S(1184), veli: U(6), ad: 'Elif', cls: '8/A', g: [['MAT', 'Üslü ifadeler: yeni nesil sorular', 40, 24], ['TUR', 'Paragrafta ana düşünce', 50, 50], ['FEN', 'DNA ve genetik kod', 25, 10]] },
  { sid: S(1201), veli: U(8), ad: 'Kerem', cls: '8/B', g: [['MAT', 'Kareköklü ifadeler', 40, 18], ['FEN', 'Basınç', 25, 25], ['ING', 'Teen life: kelime çalışması', 20, 12]] },
  { sid: S(7101), veli: U(104), ad: 'Nil', cls: '7/A', g: [['MAT', 'Rasyonel sayılarla işlemler', 30, 18], ['TUR', 'Söz sanatları', 25, 25], ['FEN', 'Kuvvet ve enerji', 20, 6]] },
  { sid: S(6101), veli: U(102), ad: 'Duru', cls: '6/A', g: [['MAT', 'Kesirlerle işlemler', 30, 21], ['TUR', 'Sözcükte anlam', 25, 25], ['SOS', 'Yeryüzünde yaşam', 15, 5]] },
  { sid: S(5101), veli: U(100), ad: 'Ada', cls: '5/A', g: [['MAT', 'Doğal sayılar ve problemler', 25, 17], ['TUR', 'Okuduğunu anlama', 20, 20], ['ING', 'Hello: kelime kartları', 15, 9]] },
]
sql(`-- 5–8. sınıf demo hesapları: denemelerin sonuncusu birkaç gün önceye gelir (hepsi aynı gün sayısı kadar kayar)
update exams e set exam_date = e.exam_date + (current_date - 4 - m.son), published_at = e.published_at + make_interval(days => current_date - 4 - m.son)
from (select max(exam_date) son from exams where id between ${q(X(1))} and ${q(X(5))}) m where e.id between ${q(X(1))} and ${q(X(5))} and m.son < current_date - 4;
update exam_results r set derece = jsonb_build_object(
    'tr', jsonb_build_object('s', x.s, 'k', x.k, 'y', round(x.s * 100.0 / x.k, 2)),
    'il', jsonb_build_object('s', x.si, 'k', x.ki, 'y', round(x.si * 100.0 / x.ki, 2)), 'tek', false)
from (
  select y.*, greatest(1, round(y.ki * power(1 - y.o, 1.75)))::int si from (
    select r.exam_id, r.student_id, e.k, round(e.k * 0.0135)::int ki, e.o0 o, greatest(1, round(e.k * power(1 - e.o0, 1.6)))::int s
    from exam_results r cross join lateral (
      select 9000 + (pg_temp.rs(e.id::text) * 14000)::int k, least(0.995, greatest(0.03, coalesce((r.score - 100) / 400.0, r.success_pct / 100.0))) o0
      from exams e where e.id = r.exam_id and e.grade between 5 and 10) e
    where r.derece is null and (r.score is not null or r.success_pct is not null)) y
) x where x.exam_id = r.exam_id and x.student_id = r.student_id;`)
const YEMEK = ['Mercimek çorbası, tavuk sote, bulgur pilavı, ayran', 'Ezogelin çorbası, etli kuru fasulye, pirinç pilavı, turşu', 'Yayla çorbası, fırın köfte, patates püresi, mevsim salata', 'Domates çorbası, sebzeli tavuk, makarna, yoğurt', 'Tarhana çorbası, karnıyarık, pirinç pilavı, cacık', 'Şehriye çorbası, etli nohut, bulgur pilavı, meyve', 'Sebze çorbası, ızgara köfte, piyaz, ayran']
sql(`insert into meals (school_id, day, meal, items)
select ${q(SCHOOL)}, g::date, 'ogle', (array[${YEMEK.map(q).join(', ')}])[1 + (g::date - date '2026-01-01') % ${YEMEK.length}]
from generate_series(current_date - 14, current_date + 45, interval '1 day') g
where extract(isodow from g) <= 5 and not exists (select 1 from meals m where m.school_id = ${q(SCHOOL)} and m.day = g::date and m.meal = 'ogle');`)
DIGER.forEach((d, i) => {
  const var_ = `from students where id = ${q(d.sid)}`
  const kimlik = (n) => q(K(4000 + i * 20 + n))
  d.g.forEach(([ders, konu, n, c], k) =>
    sql(`insert into tasks (id, student_id, subject, topic, question_count, solved, due_date, weekly, parent_visible, created_by, created_at, completed_at) select ${kimlik(k)}, id, '${ders}', ${q(konu)}, ${n}, ${c}, ${gun(c >= n ? -2 : 3 + k)}, false, true, ${q(REHBER)}, ${an(c >= n ? -9 : -2, '15:20')}, ${c >= n ? an(-3, '20:10') : 'null'} ${var_};`))
  sql(`insert into meetings (id, student_id, with_whom, starts_at, note, reply, replied_by, created_by, created_at) select ${kimlik(5)}, id, 'veli', ${an(4, '15:10')}, 'Dönem değerlendirmesi', 'ok', ${q(d.veli)}, ${q(REHBER)}, ${an(-2, '11:00')} ${var_};`)
  sql(`insert into notes (id, student_id, author_id, visibility, body, created_at) select ${kimlik(6)}, id, ${q(REHBER)}, 'veli', ${q(`${d.ad} bu hafta çalışma planına düzenli uydu; emeği için teşekkür ederiz.`)}, ${an(-1, '14:00')} ${var_};`)
  ;[['Matematik', 'Soru bankası: 2 test', -1, 4, 7], ['Matematik', 'Konu özeti çıkarma', -7, -3, 8]].forEach(([ders, ad, v, son, n]) =>
    sql(`insert into homework (id, school_id, class_id, course_id, teacher_id, title, description, assigned_on, due_on, created_at) select ${kimlik(n)}, ${q(SCHOOL)}, class_id, ${CRS(ders)}, ${q(MAT)}, ${q(ad)}, 'Çözüm adımlarını deftere yaz.', ${gun(v)}, ${gun(son)}, ${an(v, '12:40')} ${var_};`))
  sql(`update homework_students set status = case when pg_temp.rs(student_id::text || homework_id) < 0.8 then 'yapti' else 'eksik' end, checked_by = ${q(MAT)}, checked_at = ${an(-2, '13:00')} where homework_id = ${kimlik(8)};`)
})
for (const [sid, veli, liste] of [[S(1184), U(6), [['Bartın', 1], ['Ankara', 3]]], [S(1201), U(8), [['Bartın', 2]]]])
  for (const [il, sira] of liste)
    sql(`insert into ogrenci_hedefleri (school_id, student_id, program_id) select ${q(SCHOOL)}, s.id, p.id from students s, (select id from hedef_programlar where sinav = 'LGS' and il = ${q(il)} order by taban_puan desc offset ${sira - 1} limit 1) p where s.id = ${q(sid)} and not exists (select 1 from ogrenci_hedefleri h where h.student_id = s.id having count(*) >= ${liste.length}) on conflict do nothing;`)
sql(`update calendar_events set title = 'Yılbaşı tatili', starts_on = date_trunc('year', current_date + interval '1 year')::date, ends_on = date_trunc('year', current_date + interval '1 year')::date
where school_id = ${q(SCHOOL)} and type = 'tatil' and title = 'Cumhuriyet Bayramı' and to_char(starts_on, 'MM-DD') <> '10-29';`)
sql('commit;')
process.stdout.write(out.join('\n') + '\n')
