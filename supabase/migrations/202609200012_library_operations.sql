begin;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and aktif and role in ('admin','superadmin','pustakawan'))
$$;
drop policy if exists category_add on public.book_categories;
create policy category_add on public.book_categories for insert to authenticated with check(public.is_admin());

alter table public.books
 add column if not exists published_at timestamptz,
 add column if not exists published_by uuid references public.profiles on delete set null,
 add column if not exists updated_by uuid references public.profiles on delete set null,
 add column if not exists deleted_at timestamptz,
 add column if not exists medium text check(medium in ('digital','physical','both'));
update public.books b set medium=case when format='Buku Fisik' then 'physical'
 when exists(select 1 from public.borrowings l where l.book_id=b.id and l.status<>'returned') then 'both' else 'digital' end where medium is null;

create table if not exists public.staff_log(
 id uuid primary key default gen_random_uuid(), actor uuid default auth.uid(), action text not null,
 subject text not null, created_at timestamptz default now());
alter table public.staff_log enable row level security;
revoke all on public.staff_log from public,anon,authenticated;
grant select on public.staff_log to authenticated;
create policy staff_log_read on public.staff_log for select using(public.is_superadmin());
create function public.catalog_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare outstanding int; verb text;
begin
 if pg_trigger_depth()>1 then return new; end if;
 new.medium:=coalesce(new.medium,case when new.format='Buku Fisik' then 'physical' else 'digital' end);
 if new.format='Buku Fisik' then new.medium:='physical'; end if;
 if new.medium='physical' and new.format<>'Buku Fisik' then new.medium:='digital'; end if;
 if new.deleted_at is not null then new.is_published:=false; end if;
 if tg_op='INSERT' then new.created_by:=auth.uid(); verb:='Tambah buku';
 else
  new.created_by:=old.created_by;
  verb:=case when old.deleted_at is null and new.deleted_at is not null then 'Arsipkan' when old.deleted_at is not null and new.deleted_at is null then 'Pulihkan' when old.is_published<>new.is_published then 'Ubah publikasi' else 'Edit buku' end;
 end if;
 if new.is_published and (tg_op='INSERT' or not old.is_published) then new.published_at:=now();new.published_by:=auth.uid();end if;
 new.updated_by:=auth.uid();
 select count(*) into outstanding from public.borrowings where book_id=new.id and status<>'returned';
 if outstanding>0 and (new.deleted_at is not null or new.medium='digital' or new.total_copies<outstanding) then
   raise exception 'Masih ada pinjaman aktif. Periksa sirkulasi.'; end if;
 if new.medium='digital' then new.available_copies:=0;
 elsif tg_op='INSERT' or new.total_copies<>old.total_copies or old.medium='digital' then new.available_copies:=new.total_copies-outstanding;
 else new.available_copies:=least(old.available_copies,new.total_copies-outstanding); end if;
 if new.isbn is not null and trim(new.isbn)<>'' then
   perform pg_advisory_xact_lock(hashtextextended(regexp_replace(upper(new.isbn),'[[:space:]-]','','g'),2));
   if exists(select 1 from public.books where id<>new.id and regexp_replace(upper(isbn),'[[:space:]-]','','g')=regexp_replace(upper(new.isbn),'[[:space:]-]','','g')) then
     raise unique_violation using message='ISBN sudah digunakan'; end if;
 end if;
 insert into public.staff_log(action,subject) values(verb,new.title);
 return new;
end $$;
create trigger catalog_guard before update or insert on public.books for each row execute function public.catalog_guard();
revoke delete on public.books from authenticated;
drop policy if exists books_read on public.books;
create policy books_read on public.books for select using(is_published and deleted_at is null and (auth.uid() is null or public.is_member_active()) or public.is_admin());
create view public.catalog_public with (security_invoker=true) as
select id,title,author,category,cover_image,format,medium,pages,file_size,description,isbn,year,publisher,tags,is_published,created_at,is_featured,is_popular,is_new,access_type,total_copies,available_copies,
 lower(concat_ws(' ',title,author,category,isbn,publisher,description,array_to_string(tags,' '))) as search_text
from public.books where is_published;
grant select on public.catalog_public to anon,authenticated;

create table if not exists public.book_follows(user_id uuid references public.profiles on delete cascade, book_id uuid references public.books on delete cascade, primary key(user_id,book_id));
create table if not exists public.reading_progress(user_id uuid references public.profiles on delete cascade,book_id uuid references public.books on delete cascade,chapter integer default 0,progress integer default 0,updated_at timestamptz default now(),primary key(user_id,book_id));
alter table public.reading_progress add column if not exists cfi text default '', add column if not exists notes text default '', add column if not exists marks integer[] default '{}';
alter table public.book_follows enable row level security;
alter table public.reading_progress enable row level security;
revoke all on public.reading_progress,public.book_follows from anon,public;
grant select,insert,update,delete on public.reading_progress,public.book_follows to authenticated;
create policy own_reading on public.reading_progress for all to authenticated using(user_id=auth.uid() and public.is_member_active()) with check(user_id=auth.uid() and public.is_member_active());
create policy own_follows on public.book_follows for all to authenticated using(user_id=auth.uid() and public.is_member_active()) with check(user_id=auth.uid() and public.is_member_active());

create table public.reservations(
 id uuid primary key default gen_random_uuid(), book_id uuid not null references public.books, member_id uuid not null references public.profiles,
 created_at timestamptz default now(), status text not null default 'pending' check(status in ('pending','approved','cancelled','rejected')),
 decided_by uuid, decided_at timestamptz);
create unique index pending_reservation on public.reservations(book_id,member_id) where status='pending';
alter table public.reservations enable row level security;
revoke all on public.reservations from public,anon,authenticated;
grant select on public.reservations to authenticated;
create policy reservation_read on public.reservations for select using(member_id=auth.uid() or public.is_admin());
create or replace function public.borrow_book(p_book_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.is_member_active() then raise exception 'Akun tidak aktif'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if not exists(select 1 from public.books where id=p_book_id and is_published and medium in ('physical','both')) then raise exception 'Tidak ada edisi fisik'; end if;
 if exists(select 1 from public.borrowings where borrower_id=auth.uid() and book_id=p_book_id and status<>'returned') then raise exception 'Masih dipinjam'; end if;
 if (select count(*) from public.borrowings where borrower_id=auth.uid() and status<>'returned')+
    (select count(*) from public.reservations where member_id=auth.uid() and status='pending')>=3 then raise exception 'Batas 3 pinjaman dan reservasi'; end if;
 insert into public.reservations(book_id,member_id) values(p_book_id,auth.uid()) returning id into result;
 return result;
end $$;
create function public.decide_reservation(p_id uuid,p_choice text) returns void language plpgsql security definer set search_path='' as $$
declare r public.reservations;
begin
 select * into r from public.reservations where id=p_id and status='pending' for update;
 if not found then raise exception 'Reservasi sudah diproses'; end if;
 if p_choice='cancelled' and auth.uid()=r.member_id then null;
 elsif public.is_admin() and p_choice in ('approved','rejected') then
   if p_choice='approved' then
     perform pg_advisory_xact_lock(hashtextextended(r.member_id::text,0));
     if not exists(select 1 from public.profiles where id=r.member_id and aktif) or not exists(select 1 from public.books where id=r.book_id and is_published and medium<>'digital' for update)
       then raise exception 'Buku atau anggota tidak aktif'; end if;
     if exists(select 1 from public.reservations where book_id=r.book_id and status='pending' and (created_at,id)<(r.created_at,r.id)) then raise exception 'Dahulukan antrean sebelumnya'; end if;
     if (select count(*) from public.borrowings where borrower_id=r.member_id and status<>'returned')>=3 then raise exception 'Batas 3 buku'; end if;
     insert into public.borrowings(book_id,borrower_id,due_date) values(r.book_id,r.member_id,(now() at time zone 'Asia/Jakarta')::date+14);
   end if;
   insert into public.staff_log(action,subject) select 'Reservasi '||p_choice,title from public.books where id=r.book_id;
 else raise exception 'Tidak diizinkan';end if;
 update public.reservations set status=p_choice,decided_by=auth.uid(),decided_at=now() where id=r.id;
end $$;
alter table public.borrowings add column if not exists return_requested_at timestamptz;
create function public.request_return(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.borrowings set return_requested_at=now() where id=p_id and borrower_id=auth.uid() and status<>'returned' and public.is_member_active();
 if not found then raise exception 'Pinjaman tidak tersedia'; end if;
end $$;

create function public.set_account_active(p_id uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare person public.profiles;
begin
 select * into person from public.profiles where id=p_id for update;
 if not found or not public.is_admin() or p_id=auth.uid() or person.role='superadmin' or (person.role<>'anggota' and not public.is_superadmin()) then raise exception 'Tidak diizinkan'; end if;
 update public.profiles set aktif=p_active where id=p_id;
 insert into public.staff_log(action,subject) values(case when p_active then 'Aktifkan akun' else 'Nonaktifkan akun' end,person.nama_lengkap);
end $$;

create table public.activity_daily(day date, book_id uuid, action text, amount bigint default 0,primary key(day,book_id,action));
alter table public.activity_daily enable row level security;
revoke all on public.activity_daily from public,anon,authenticated;
create or replace function public.record_catalog_click(p_book_id uuid,p_action text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_member_active() or p_action is null or p_action not in ('read','download') or not exists(select 1 from public.books where id=p_book_id and medium<>'physical' and is_published) then return; end if;
 insert into public.catalog_activity_counts as c values(p_action,1) on conflict(action) do update set clicks=c.clicks+1;
 insert into public.activity_daily as a values((now() at time zone 'Asia/Jakarta')::date,p_book_id,p_action,1) on conflict(day,book_id,action) do update set amount=a.amount+1;
end $$;
create table public.visit_daily(day date primary key,amount bigint default 0);
alter table public.visit_daily enable row level security;
revoke all on public.visit_daily from public,anon,authenticated;
create function public.record_visit() returns void language sql security definer set search_path='' as $$
 insert into public.visit_daily as v values((now() at time zone 'Asia/Jakarta')::date,1) on conflict(day) do update set amount=v.amount+1;
$$;
grant execute on function public.record_visit() to anon,authenticated;

create function public.library_report(p_start date,p_end date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare lo timestamptz:=p_start::timestamp at time zone 'Asia/Jakarta'; hi timestamptz:=p_end::timestamp at time zone 'Asia/Jakarta';
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and aktif and role in ('admin','superadmin','pustakawan','kepala_desa')) then raise exception 'Tidak diizinkan'; end if;
 if p_end<=p_start or p_end-p_start>366 then raise exception 'Periode tidak valid';end if;
 return jsonb_build_object(
 'Koleksi',(select jsonb_agg(t) from (select category as kategori, count(*) as judul,count(*) filter(where medium<>'physical') as digital,sum(case when medium<>'digital' then total_copies else 0 end) as fisik,count(*) filter(where created_at>=lo and created_at<hi) as tambahan from public.books where deleted_at is null group by category order by 2 desc)t),
 'Anggota',(select jsonb_agg(t) from (select role as peran,count(*) as total,count(*) filter(where aktif) as aktif,count(*) filter(where created_at>=lo and created_at<hi) as baru from public.profiles group by role)t),
 'Sirkulasi',(select jsonb_agg(t) from (select count(*) filter(where borrow_date>=lo and borrow_date<hi) as pinjam,count(*) filter(where returned_at>=lo and returned_at<hi) as kembali,count(*) filter(where borrow_date<hi and (returned_at is null or returned_at>=hi) and due_date<p_end) as terlambat from public.borrowings)t),
 'Harian',(select jsonb_agg(t) from (select d::date as tanggal,coalesce(max(v.amount),0) as kunjungan,coalesce(sum(a.amount) filter(where action='read'),0) as baca,coalesce(sum(a.amount) filter(where action='download'),0) as unduh from generate_series(p_start::timestamp,(p_end-1)::timestamp,interval '1 day') d left join public.activity_daily a on a.day=d::date left join public.visit_daily v on v.day=d::date group by d order by d)t),
 'Popularitas',(select jsonb_agg(t) from (select b.title as judul,b.category as kategori,sum(a.amount) as klik from public.activity_daily a join public.books b on a.book_id=b.id where a.day>=p_start and a.day<p_end group by b.id order by 3 desc limit 20)t),
 'Petugas',(select jsonb_agg(t) from (select p.nama_lengkap as petugas,l.action as kegiatan,count(*) as jumlah from public.staff_log l join public.profiles p on l.actor=p.id where l.created_at>=lo and l.created_at<hi group by p.id,l.action order by 3 desc)t));
end $$;
revoke all on function public.set_account_active(uuid,boolean),public.request_return(uuid),public.decide_reservation(uuid,text),public.library_report(date,date) from public,anon;
grant execute on function public.set_account_active(uuid,boolean),public.request_return(uuid),public.decide_reservation(uuid,text),public.library_report(date,date) to authenticated;
create or replace function public.import_catalog(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  row_data jsonb;
  row_count integer := 0;
  isbn_value text;
  target_id uuid;
  matches uuid[];
  processed uuid[] := '{}';
  outstanding integer;
  total_copies_value integer;
  available_copies_value integer;
begin
  if not public.is_superadmin() then
    raise exception 'Hanya superadmin boleh impor masal';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then
    raise exception 'Jumlah baris tidak valid';
  end if;

  -- Serialize imports with stock changes. Never infer identity from a title alone.
  lock table public.books in share row exclusive mode;
  for row_data in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(row_data) <> 'object'
      or coalesce(trim(row_data->>'title'), '') = ''
      or coalesce(trim(row_data->>'author'), '') = '' then
      raise exception 'Setiap baris harus memiliki judul dan penulis';
    end if;

    if coalesce(row_data->>'total_copies', '') !~ '^-?\d+$'
      or coalesce(row_data->>'available_copies', '') !~ '^-?\d+$' then
      raise exception 'Stok harus berupa bilangan bulat';
    end if;

    total_copies_value := (row_data->>'total_copies')::integer;
    available_copies_value := (row_data->>'available_copies')::integer;
    if total_copies_value < 0
      or available_copies_value < 0
      or available_copies_value > total_copies_value then
      raise exception 'Stok tidak valid';
    end if;

    isbn_value := nullif(trim(row_data->>'isbn'), '');
    target_id := nullif(trim(row_data->>'id'), '')::uuid;
    if target_id is not null then
      if not exists(select 1 from public.books where id = target_id) then
        raise exception 'ID buku tidak ditemukan pada baris %', row_count+2;
      end if;
    else
      select array_agg(id) into matches from public.books
       where (isbn_value is not null and isbn = isbn_value)
          or (isbn_value is null and nullif(trim(isbn),'') is null
              and lower(trim(title)) = lower(trim(row_data->>'title'))
              and lower(trim(author)) = lower(trim(row_data->>'author'))
              and format::text = coalesce(nullif(row_data->>'format',''),'PDF')
              and year = coalesce(nullif(row_data->>'year','')::int,extract(year from current_date)::int)
              and lower(trim(coalesce(publisher,''))) = lower(trim(coalesce(row_data->>'publisher',''))));
      if cardinality(matches)>1 then
        raise exception 'Identitas buku ambigu pada baris %. Gunakan ID katalog.',row_count+2;
      end if;
      target_id := matches[1];
    end if;

    if target_id = any(processed) then
      raise exception 'Buku berulang pada baris %',row_count+2;
    end if;
    select count(*) into outstanding from public.borrowings
      where book_id = target_id and status <> 'returned';
    if total_copies_value < outstanding then
      raise exception 'Total stok lebih kecil dari jumlah pinjaman pada baris %',row_count+2;
    end if;
    available_copies_value := least(available_copies_value,total_copies_value-outstanding);
    update public.books
    set medium=coalesce(nullif(row_data->>'medium',''),medium), isbn = isbn_value, title = trim(row_data->>'title'),
        author = trim(row_data->>'author'),
        category = coalesce(nullif(row_data->>'category', ''), 'Edukasi'),
        format = coalesce(nullif(row_data->>'format', ''), 'PDF'),
        access_type = coalesce(nullif(row_data->>'access_type', ''), 'Akses Terbuka'),
        pages = coalesce(nullif(row_data->>'pages', '')::integer, 0),
        file_size = coalesce(row_data->>'file_size', '-'),
        description = coalesce(row_data->>'description', ''),
        year = coalesce(nullif(row_data->>'year', '')::integer, extract(year from current_date)::integer),
        publisher = coalesce(row_data->>'publisher', 'Perpustakaan Lasem Sidayu'),
        cover_image = nullif(row_data->>'cover_image', ''),
        file_url = nullif(row_data->>'file_url', ''),
        tags = array(select jsonb_array_elements_text(coalesce(row_data->'tags', '[]'::jsonb))),
        total_copies = total_copies_value,
        available_copies = available_copies_value,
        is_featured = coalesce((row_data->>'is_featured')::boolean, false),
        is_popular = coalesce((row_data->>'is_popular')::boolean, false),
        is_new = coalesce((row_data->>'is_new')::boolean, true),
        updated_at = now()
    where id = target_id;

    if not found then
      insert into public.books (medium,
        title, author, category, format, access_type, pages, file_size,
        description, isbn, year, publisher, cover_image, file_url, tags,
        total_copies, available_copies, is_featured, is_popular, is_new
      ) values (nullif(row_data->>'medium',''),
        trim(row_data->>'title'), trim(row_data->>'author'),
        coalesce(nullif(row_data->>'category', ''), 'Edukasi'),
        coalesce(nullif(row_data->>'format', ''), 'PDF'),
        coalesce(nullif(row_data->>'access_type', ''), 'Akses Terbuka'),
        coalesce(nullif(row_data->>'pages', '')::integer, 0),
        coalesce(row_data->>'file_size', '-'), coalesce(row_data->>'description', ''),
        isbn_value, coalesce(nullif(row_data->>'year', '')::integer, extract(year from current_date)::integer),
        coalesce(row_data->>'publisher', 'Perpustakaan Lasem Sidayu'),
        nullif(row_data->>'cover_image', ''), nullif(row_data->>'file_url', ''),
        array(select jsonb_array_elements_text(coalesce(row_data->'tags', '[]'::jsonb))),
        total_copies_value, available_copies_value,
        coalesce((row_data->>'is_featured')::boolean, false),
        coalesce((row_data->>'is_popular')::boolean, false),
        coalesce((row_data->>'is_new')::boolean, true)
      ) returning id into target_id;
    end if;
    processed := array_append(processed,target_id);
    row_count := row_count + 1;
  end loop;

  return row_count;
end;
$$;

revoke all on function public.import_catalog(jsonb) from public, anon;
grant execute on function public.import_catalog(jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
