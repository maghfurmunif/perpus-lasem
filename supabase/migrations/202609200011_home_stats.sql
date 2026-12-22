begin;
-- Only aggregate clicks. No identities, file URLs or reader histories.
create table if not exists public.catalog_activity_counts (
  action text primary key check (action in ('read','download')),
  clicks bigint not null default 0 check (clicks >= 0)
);
alter table public.catalog_activity_counts enable row level security;
revoke all on public.catalog_activity_counts from public, anon, authenticated;

create or replace function public.record_catalog_click(p_book_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_action is null or p_action not in ('read','download') then return; end if;
  if not exists (
    select 1 from public.books b where b.id=p_book_id and b.is_published
    and (b.access_type='Akses Terbuka' or exists (
      select 1 from public.borrowings l where l.book_id=b.id and l.borrower_id=auth.uid()
      and l.status <> 'returned'
    ))
  ) then return; end if;
  insert into public.catalog_activity_counts as c(action,clicks) values(p_action,1)
    on conflict(action) do update set clicks=c.clicks+1;
end;
$$;

create or replace function public.home_catalog_stats()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'titles', (select count(*) from public.books where is_published),
    'categories', (select count(*) from public.book_categories),
    'members', (select count(*) from public.profiles where aktif),
    'borrows', (select count(*) from public.borrowings),
    'reads', coalesce((select clicks from public.catalog_activity_counts where action='read'),0),
    'downloads', coalesce((select clicks from public.catalog_activity_counts where action='download'),0),
    'topics', coalesce((select jsonb_agg(topic order by topic.amount desc, topic.name)
      from (select category as name, count(*) as amount from public.books
        where is_published group by category order by count(*) desc,category limit 4) topic),'[]'::jsonb)
  );
$$;
revoke all on function public.home_catalog_stats(), public.record_catalog_click(uuid,text) from public;
grant execute on function public.home_catalog_stats(), public.record_catalog_click(uuid,text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
