begin;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','member@example.test'),('22222222-2222-4222-8222-222222222222','admin@example.test');
update public.profiles set role='pustakawan' where email='admin@example.test';
insert into public.books(id,title,author,format,medium,total_copies,available_copies) values('33333333-3333-4333-8333-333333333333','Simulasi','Petugas','PDF','both',1,1);
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.borrow_book('33333333-3333-4333-8333-333333333333');
select public.record_catalog_click('33333333-3333-4333-8333-333333333333','read');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.decide_reservation(id,'approved') from public.reservations;
update public.books set available_copies=1,title='Simulasi edit' where title='Simulasi';
do $$ begin
 if not exists(select 1 from public.books where title='Simulasi edit' and available_copies=0) then raise exception 'Stok salah'; end if;
end $$;
select public.library_report(current_date,current_date+1);
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.extend_loan(id) from public.borrowings;
select public.request_return(id) from public.borrowings;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.return_loan(id) from public.borrowings;
do $$ begin
 if not exists(select 1 from public.books where title='Simulasi edit' and available_copies=1) then raise exception 'Stok kembali salah'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select * from public.catalog_public;
do $$ begin
 if has_column_privilege('anon','public.books','file_url','select') then raise exception 'URL buku masih publik'; end if;
 if not has_column_privilege('anon','public.books','id','select') then raise exception 'Katalog publik tidak dapat dibaca'; end if;
end $$;
rollback;
