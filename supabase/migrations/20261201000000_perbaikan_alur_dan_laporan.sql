begin;

create or replace function sikantin_private.normalisasi_kategori(p_kategori text) returns text
language sql immutable set search_path = '' as $$
  select case lower(btrim(coalesce(p_kategori, '')))
    when 'makanan' then 'Makanan'
    when 'minuman' then 'Minuman'
    when 'snack' then 'Snack'
    else btrim(coalesce(p_kategori, ''))
  end
$$;
revoke execute on function sikantin_private.normalisasi_kategori(text) from public, anon, authenticated, service_role;

update public.menu
set kategori = sikantin_private.normalisasi_kategori(kategori)
where kategori is distinct from sikantin_private.normalisasi_kategori(kategori);

create or replace function sikantin_private.nilai_ulasan(p_tenants uuid[], p_dari timestamptz, p_status text[])
returns table (id uuid, tenant_id uuid, waktu timestamptz, status text, komentar text,
  aspek numeric[], jumlah_nilai bigint, total_nilai numeric, nilai numeric)
language sql stable set search_path = '' as $$
  select u.id, u.tenant_id, u.waktu, u.responden, u.komentar,
    array_agg(s.nilai order by a.urut), count(s.nilai), sum(s.nilai), avg(s.nilai)
  from sikantin_private.ulasan u
  cross join unnest(sikantin_private.aspek_inti()) with ordinality a(kunci, urut)
  left join sikantin_private.skor_ulasan s on s.ulasan_id = u.id and s.kunci = a.kunci
  where u.tenant_id = any(p_tenants) and u.status = any(p_status)
    and (p_dari is null or u.waktu >= p_dari)
  group by u.id
$$;

create or replace function sikantin_private.nama_pengulas(p_ulasan uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((
    select coalesce(
      nullif(btrim(a.raw_user_meta_data->>'nama'), ''),
      case
        when length(akun.alias) <= 2 then left(akun.alias, 1) || '***'
        else left(akun.alias, 2) || '***' || right(akun.alias, 1)
      end
    )
    from sikantin_private.ulasan u join auth.users a on a.id = u.pelanggan_id
    cross join lateral (select split_part(split_part(a.email, '@', 1), '+', 1) as alias) akun
    where u.id = p_ulasan
  ), 'Pelanggan')
$$;
revoke execute on function sikantin_private.nama_pengulas(uuid) from public, anon, authenticated, service_role;

create or replace function public.sikantin_sesi() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'peran', coalesce(p.peran, 'pelanggan'),
    'tenant_id', p.tenant_id,
    'status', case
      when p.id is not null then null
      when u.raw_user_meta_data->>'status' in ('Mahasiswa','Dosen','Tenaga Kependidikan','Pengunjung')
        then u.raw_user_meta_data->>'status'
      else 'Pengunjung'
    end,
    'nama', case
      when p.id is not null then coalesce(nullif(btrim(u.raw_user_meta_data->>'nama'), ''), p.username)
      else coalesce(nullif(btrim(u.raw_user_meta_data->>'nama'), ''), 'Pelanggan')
    end,
    'identitas', case
      when p.id is not null then p.username
      else u.email
    end
  )
  from auth.users u
  left join sikantin_private.profil p on p.id = u.id
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and coalesce(p.aktif, true)
    and (p.id is not null or (
      coalesce(u.raw_app_meta_data->>'sikantin_staf', 'false') <> 'true'
      and sikantin_private.email_pelanggan(u.email)
    ))
$$;

create or replace function public.sikantin_katalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kampus', (select coalesce(jsonb_agg(jsonb_build_object(
      'kode', k.kode, 'nama', k.nama, 'alamat', k.alamat, 'fasilitas', k.fasilitas
    ) order by k.kode), '[]') from public.kampus k where k.aktif),
    'tenant', (select coalesce(jsonb_agg(jsonb_build_object(
      'slug', t.slug, 'nama', t.nama, 'kampus', k.kode, 'deskripsi', t.deskripsi, 'foto', t.foto,
      'jam_buka', t.jam_buka, 'jam_tutup', t.jam_tutup,
      'menu', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'nama', m.nama, 'kategori', sikantin_private.normalisasi_kategori(m.kategori), 'harga', m.harga, 'deskripsi', m.deskripsi,
        'foto', m.foto, 'tersedia', m.tersedia, 'andalan', m.andalan
      ) order by m.andalan desc, m.nama, m.id), '[]') from public.menu m where m.tenant_id = t.id and m.aktif),
      'statistik', sikantin_private.ringkasan(array[t.id], null, array['tayang']),
      'ulasan', (select coalesce(jsonb_agg(jsonb_build_object(
        'aspek', u.aspek, 'nilai', u.nilai, 'status', u.status, 'komentar', u.komentar, 'waktu', u.waktu,
        'nama_pengulas', case when u.komentar <> '' then sikantin_private.nama_pengulas(u.id) end
      ) order by u.waktu desc), '[]') from (
        select * from sikantin_private.ulasan_tayang(array[t.id], null) order by waktu desc, id limit 30
      ) u)
    ) order by k.kode, t.nama, t.id), '[]')
    from public.tenant t join public.kampus k on k.id = t.kampus_id where t.aktif and k.aktif)
  )
$$;

create or replace function public.sikantin_laporan(p_tenant uuid, p_kampus uuid, p_bulan integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sesi jsonb := public.sikantin_sesi();
  pemilik uuid := (sesi->>'tenant_id')::uuid;
  daftar uuid[];
  dari timestamptz;
begin
  if sesi->>'peran' = 'pemilik' then
    if (p_tenant is not null and p_tenant <> pemilik) or p_kampus is not null then
      raise sqlstate 'PT403' using message = 'Akses ditolak.';
    end if;
    p_tenant := pemilik;
  elsif sesi->>'peran' is distinct from 'admin' then
    raise sqlstate 'PT403' using message = 'Akses ditolak.';
  end if;
  if p_tenant is not null and not exists (select 1 from public.tenant where id = p_tenant and not data_uji) then
    raise sqlstate 'PT404' using message = 'Tenant tidak ditemukan.';
  end if;
  if p_bulan is not null and p_bulan not in (3,6,12) then
    raise sqlstate 'PT422' using message = 'Periode laporan tidak valid.';
  end if;
  if p_bulan is not null then
    dari := (now() at time zone 'Asia/Jakarta' - make_interval(months => p_bulan)) at time zone 'Asia/Jakarta';
  end if;
  select array_agg(t.id) into daftar from public.tenant t
  where not t.data_uji and (p_tenant is null or t.id = p_tenant) and (p_kampus is null or t.kampus_id = p_kampus)
    and (p_tenant is not null or t.aktif or exists (
      select 1 from sikantin_private.ulasan u
      where u.tenant_id = t.id and u.status = 'tayang' and (dari is null or u.waktu >= dari)
    ));

  return (
    with u as materialized (select * from sikantin_private.ulasan_tayang(daftar, dari)),
    per_jam as (
      select extract(hour from waktu at time zone 'Asia/Jakarta')::int jam, count(*) jumlah
      from u group by 1
    ), per_menu as (
      select m.nama, t.nama as tenant, count(*) as jumlah, avg(u.nilai) as nilai
      from u join sikantin_private.ulasan_menu um on um.ulasan_id = u.id
      join public.menu m on m.id = um.menu_id join public.tenant t on t.id = m.tenant_id
      group by m.id, t.id
    ), terakhir as (
      select u.waktu, u.status, u.komentar, u.nilai, t.nama as tenant,
        case when u.komentar <> '' then sikantin_private.nama_pengulas(u.id) end as nama_pengulas
      from u join public.tenant t on t.id = u.tenant_id order by u.waktu desc, u.id limit 100
    )
    select jsonb_build_object(
      'statistik', sikantin_private.ringkasan(daftar, dari),
      'tenant', (select t.nama from public.tenant t where t.id = p_tenant),
      'slug', (select t.slug from public.tenant t where t.id = p_tenant),
      'jam_buka', (select t.jam_buka from public.tenant t where t.id = p_tenant),
      'jam_tutup', (select t.jam_tutup from public.tenant t where t.id = p_tenant),
      'katalog_aktif', (select t.aktif and k.aktif from public.tenant t join public.kampus k on k.id = t.kampus_id where t.id = p_tenant),
      'kampus_nama', (select k.nama from public.kampus k join public.tenant t on t.kampus_id = k.id where t.id = p_tenant),
      'kode_stand', (select d.kode_stand from sikantin_private.detail_tenant d where d.tenant_id = p_tenant),
      'jumlah_menu', (select count(*) from public.menu where aktif and tenant_id = any(daftar)),
      'per_tenant', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'nama', t.nama, 'kampus', k.kode, 'kode_stand', d.kode_stand, 'pemilik', d.nama_pemilik,
        'status_kontrak', d.status_kontrak, 'kontrak_selesai', d.kontrak_selesai,
        'statistik', sikantin_private.ringkasan(array[t.id], dari)
      ) order by t.nama, t.id), '[]') from public.tenant t join public.kampus k on k.id = t.kampus_id
      left join sikantin_private.detail_tenant d on d.tenant_id = t.id
      where t.id = any(daftar) and sesi->>'peran' = 'admin'),
      'jam', (select jsonb_agg(coalesce(j.jumlah, 0) order by g.jam)
        from generate_series(0,23) g(jam) left join per_jam j using (jam)),
      'ulasan', (select coalesce(jsonb_agg(terakhir order by waktu desc), '[]') from terakhir),
      'menu', (select coalesce(jsonb_agg(per_menu order by jumlah desc, nama), '[]') from per_menu)
    )
  );
end
$$;

create or replace function public.sikantin_akun_pemilik_lama(p_email text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  akun_id uuid;
  peran_ada text;
  aktif_ada boolean;
begin
  select u.id, p.peran, p.aktif
    into akun_id, peran_ada, aktif_ada
  from auth.users u
  left join sikantin_private.profil p on p.id = u.id
  where lower(u.email) = lower(btrim(p_email))
  limit 1;

  if akun_id is null then
    return null;
  end if;
  if peran_ada = 'admin' or coalesce(aktif_ada, false) then
    raise sqlstate 'PT409' using message = 'Email ini sudah digunakan akun aktif lain.';
  end if;
  if exists (
    select 1 from auth.users u
    where u.id = akun_id and coalesce(u.raw_app_meta_data->>'sikantin_staf', 'false') <> 'true'
  ) then
    raise sqlstate 'PT409' using message = 'Email ini sudah terdaftar sebagai akun pelanggan.';
  end if;
  return akun_id;
end
$$;
revoke execute on function public.sikantin_akun_pemilik_lama(text) from public, anon, authenticated, service_role;
grant execute on function public.sikantin_akun_pemilik_lama(text) to service_role;

create or replace function public.sikantin_tautkan_pemilik(p_tenant uuid, p_akun uuid, p_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nama_bersih text := lower(btrim(coalesce(p_username, '')));
begin
  perform sikantin_private.wajib_peran('admin');
  if p_akun is null then
    update sikantin_private.profil set aktif = false, tenant_id = null
    where tenant_id = p_tenant and peran = 'pemilik';
    return;
  end if;
  if not exists (select 1 from public.tenant where id = p_tenant and not data_uji) then
    raise sqlstate 'PT404' using message = 'Tenant tidak ditemukan.';
  end if;
  if not exists (select 1 from auth.users where id = p_akun and raw_app_meta_data->>'sikantin_staf' = 'true') then
    raise sqlstate 'PT422' using message = 'Akun pemilik belum disiapkan.';
  end if;
  if exists (select 1 from sikantin_private.profil where tenant_id = p_tenant and aktif and id <> p_akun) then
    raise sqlstate 'PT409' using message = 'Cabut akses pemilik lama sebelum menautkan pemilik baru.';
  end if;
  update sikantin_private.profil
  set username = 'off_' || replace(id::text, '-', '')
  where username = nama_bersih and not aktif and peran = 'pemilik' and id <> p_akun;

  insert into sikantin_private.profil (id, peran, username, tenant_id, aktif)
  values (p_akun, 'pemilik', nama_bersih, p_tenant, true)
  on conflict (id) do update
    set username = excluded.username,
        tenant_id = excluded.tenant_id,
        aktif = true
  where sikantin_private.profil.peran = 'pemilik';
  if not found then
    raise sqlstate 'PT409' using message = 'Akun pengelola tidak dapat diubah menjadi pemilik.';
  end if;
end
$$;

create or replace function public.sikantin_foto_lama(p_modul text, p_id uuid default null, p_posisi integer default null)
returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  hasil text[];
begin
  perform sikantin_private.wajib_peran('admin');
  case p_modul
    when 'slide' then
      select array_agg(substring(foto from 7)) into hasil
      from sikantin_private.slide_beranda
      where posisi = p_posisi and foto ~ '^/foto/[0-9a-f-]+\.(jpg|png|webp)$';
    when 'menu' then
      select array_agg(substring(foto from 7)) into hasil
      from public.menu
      where id = p_id and foto ~ '^/foto/[0-9a-f-]+\.(jpg|png|webp)$';
    when 'tenant' then
      select array_agg(substring(f from 7)) into hasil from (
        select foto as f from public.tenant where id = p_id
        union
        select foto as f from public.menu where tenant_id = p_id and p_posisi = -1
      ) s
      where f ~ '^/foto/[0-9a-f-]+\.(jpg|png|webp)$';
    else
      hasil := array[]::text[];
  end case;
  return coalesce(hasil, array[]::text[]);
end
$$;
revoke execute on function public.sikantin_foto_lama(text,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function public.sikantin_foto_lama(text,uuid,integer) to authenticated;

create or replace function public.sikantin_simpan(p_modul text, p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  hasil uuid := coalesce(p_id, gen_random_uuid());
  kunci_baru text := btrim(p_data->>'kunci');
  revisi integer := 1;
begin
  perform sikantin_private.wajib_peran('admin');
  case p_modul
    when 'kampus' then
      if p_id is not null and not exists (select 1 from public.kampus where id = p_id) then
        raise sqlstate 'PT404' using message = 'Kampus tidak ditemukan.';
      end if;
      insert into public.kampus (id, kode, nama, alamat, jumlah_stand, fasilitas, aktif)
      values (hasil, upper(btrim(p_data->>'kode')), btrim(p_data->>'nama'), coalesce(btrim(p_data->>'alamat'), ''),
        (p_data->>'jumlah_stand')::int, coalesce(btrim(p_data->>'fasilitas'), ''), coalesce((p_data->>'aktif')::boolean, true))
      on conflict (id) do update set kode = excluded.kode, nama = excluded.nama, alamat = excluded.alamat,
        jumlah_stand = excluded.jumlah_stand, fasilitas = excluded.fasilitas, aktif = excluded.aktif;
    when 'tenant' then
      if p_id is not null and not exists (select 1 from public.tenant where id = p_id and not data_uji) then
        raise sqlstate 'PT404' using message = 'Tenant tidak ditemukan.';
      end if;
      insert into public.tenant (id, kampus_id, slug, nama, deskripsi, foto, aktif)
      values (hasil, (p_data->>'kampus_id')::uuid,
        coalesce((select slug from public.tenant where id = p_id), p_data->>'slug'),
        btrim(p_data->>'nama'), coalesce(btrim(p_data->>'deskripsi'), ''), p_data->>'foto',
        coalesce((p_data->>'aktif')::boolean, false))
      on conflict (id) do update set kampus_id = excluded.kampus_id, nama = excluded.nama,
        deskripsi = excluded.deskripsi, foto = coalesce(excluded.foto, tenant.foto), aktif = excluded.aktif;
      if p_data ?| array['jam_buka', 'jam_tutup'] then
        update public.tenant set jam_buka = nullif(p_data->>'jam_buka', '')::time,
          jam_tutup = nullif(p_data->>'jam_tutup', '')::time where id = hasil;
      end if;
      insert into sikantin_private.detail_tenant
        (tenant_id, kode_stand, nama_pemilik, kontak, kontrak_mulai, kontrak_selesai, status_kontrak, mou_nomor)
      values (hasil, coalesce((select d.kode_stand from sikantin_private.detail_tenant d where d.tenant_id = hasil),
        nextval('sikantin_private.nomor_stand_seq')::text), coalesce(btrim(p_data->>'nama_pemilik'), ''),
        nullif(btrim(p_data->>'kontak'), ''), nullif(p_data->>'kontrak_mulai', '')::date,
        nullif(p_data->>'kontrak_selesai', '')::date, coalesce(p_data->>'status_kontrak', 'aktif'), nullif(btrim(p_data->>'mou_nomor'), ''))
      on conflict (tenant_id) do update set nama_pemilik = excluded.nama_pemilik,
        kontak = excluded.kontak, kontrak_mulai = excluded.kontrak_mulai, kontrak_selesai = excluded.kontrak_selesai,
        status_kontrak = excluded.status_kontrak, mou_nomor = excluded.mou_nomor;
    when 'menu' then
      if not exists (select 1 from public.tenant where id = (p_data->>'tenant_id')::uuid and not data_uji) then
        raise sqlstate 'PT404' using message = 'Tenant tidak ditemukan.';
      end if;
      if p_id is not null and not exists (select 1 from public.menu
        where id = p_id and tenant_id = (p_data->>'tenant_id')::uuid) then
        raise sqlstate 'PT422' using message = 'Menu tidak ditemukan pada tenant ini.';
      end if;
      insert into public.menu (id, tenant_id, nama, kategori, harga, deskripsi, foto, tersedia, andalan, aktif)
      values (hasil, (p_data->>'tenant_id')::uuid, btrim(p_data->>'nama'),
        sikantin_private.normalisasi_kategori(p_data->>'kategori'), (p_data->>'harga')::int,
        coalesce(btrim(p_data->>'deskripsi'), ''), p_data->>'foto', coalesce((p_data->>'tersedia')::boolean, true),
        coalesce((p_data->>'andalan')::boolean, false), coalesce((p_data->>'aktif')::boolean, true))
      on conflict (id) do update set nama = excluded.nama, kategori = excluded.kategori, harga = excluded.harga,
        deskripsi = excluded.deskripsi, foto = coalesce(excluded.foto, menu.foto),
        tersedia = excluded.tersedia, andalan = excluded.andalan, aktif = excluded.aktif;
    when 'pertanyaan' then
      if kunci_baru = any(sikantin_private.aspek_inti()) and not coalesce((p_data->>'aktif')::boolean, true) then
        raise sqlstate 'PT409' using message = 'Lima aspek penilaian utama harus tetap aktif.';
      end if;
      perform pg_advisory_xact_lock(hashtextextended('pertanyaan:' || coalesce(kunci_baru, ''), 0));
      if p_id is not null then
        select versi + 1 into revisi from sikantin_private.pertanyaan
          where id = p_id and kunci = kunci_baru
          and versi = (select max(versi) from sikantin_private.pertanyaan where kunci = kunci_baru)
          for update;
        if not found then raise sqlstate 'PT409' using message = 'Muat ulang daftar pertanyaan sebelum mengedit.'; end if;
        update sikantin_private.pertanyaan set aktif = false where id = p_id;
      end if;
      hasil := gen_random_uuid();
      insert into sikantin_private.pertanyaan (id, kunci, label, teks, tipe, urutan, wajib, aktif, versi)
      values (hasil, kunci_baru, btrim(p_data->>'label'), btrim(p_data->>'teks'), p_data->>'tipe',
        (p_data->>'urutan')::int, coalesce((p_data->>'wajib')::boolean, false), coalesce((p_data->>'aktif')::boolean, true), revisi);
    when 'ulasan' then
      if p_data->>'status' not in ('tayang','sembunyi','spam','dihapus') or p_data->>'status' is null then
        raise sqlstate 'PT422' using message = 'Status moderasi tidak valid.';
      end if;
      update sikantin_private.ulasan set status = p_data->>'status' where id = p_id and status <> 'dihapus';
      if not found then raise sqlstate 'PT404' using message = 'Ulasan tidak ditemukan.'; end if;
    else raise sqlstate 'PT404' using message = 'Bagian tidak ditemukan.';
  end case;
  return hasil;
end
$$;

notify pgrst, 'reload schema';

commit;
