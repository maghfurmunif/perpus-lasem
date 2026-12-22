begin;

create table if not exists public.book_categories (
  name text primary key,
  created_at timestamptz not null default now(),
  constraint category_name_valid check (
    char_length(name) between 1 and 80 and name = btrim(name)
    and name !~ '[[:cntrl:]]|[[:space:]]{2,}' and lower(name) <> 'semua'
  )
);
create unique index if not exists book_categories_name_ci on public.book_categories(lower(name));
alter table public.book_categories enable row level security;
revoke all on public.book_categories from public, anon, authenticated;
grant select on public.book_categories to anon, authenticated;
grant insert(name) on public.book_categories to authenticated;
drop policy if exists category_read on public.book_categories;
create policy category_read on public.book_categories for select to anon,authenticated using(true);
drop policy if exists category_add on public.book_categories;
create policy category_add on public.book_categories for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id=auth.uid()
    and p.aktif and p.role in ('admin','superadmin')));

insert into public.book_categories(name) values
  ('Edukasi'),('Pertanian'),('UMKM'),('Budaya Desa'),('Fiksi & Populer')
on conflict do nothing;
insert into public.book_categories(name)
  select category from public.books union select category from public.book_requests
on conflict do nothing;

alter table public.books drop constraint if exists books_category_check,
  drop constraint if exists books_category_fk,
  add constraint books_category_fk foreign key(category) references public.book_categories(name);
alter table public.book_requests drop constraint if exists book_requests_category_check,
  drop constraint if exists book_requests_category_fk,
  add constraint book_requests_category_fk foreign key(category) references public.book_categories(name);
notify pgrst, 'reload schema';
commit;
