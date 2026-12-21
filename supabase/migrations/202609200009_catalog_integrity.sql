begin;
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
    set isbn = isbn_value, title = trim(row_data->>'title'),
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
      insert into public.books (
        title, author, category, format, access_type, pages, file_size,
        description, isbn, year, publisher, cover_image, file_url, tags,
        total_copies, available_copies, is_featured, is_popular, is_new
      ) values (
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
