begin;
revoke select on public.books from anon;
grant select(id,title,author,category,cover_image,format,medium,pages,file_size,description,isbn,year,publisher,tags,is_published,created_at,is_featured,is_popular,is_new,access_type,total_copies,available_copies) on public.books to anon;
notify pgrst,'reload schema';
commit;
