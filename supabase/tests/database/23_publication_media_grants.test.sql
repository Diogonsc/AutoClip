begin;
select plan(7);

select ok(has_column_privilege('authenticated', 'public.publication_jobs', 'post_type', 'INSERT'), 'authenticated can insert post type');
select ok(has_column_privilege('authenticated', 'public.publication_jobs', 'media_asset_ids', 'INSERT'), 'authenticated can insert media list');
select ok(has_column_privilege('authenticated', 'public.publication_jobs', 'post_type', 'UPDATE'), 'authenticated can update post type');
select ok(has_column_privilege('authenticated', 'public.publication_jobs', 'media_asset_ids', 'UPDATE'), 'authenticated can update media list');
select ok(not has_column_privilege('anon', 'public.publication_jobs', 'media_asset_ids', 'INSERT'), 'anonymous cannot insert media list');
select ok(not has_column_privilege('authenticated', 'public.publication_jobs', 'created_by', 'UPDATE'), 'author remains immutable to authenticated users');
select ok(exists(select 1 from pg_trigger where tgrelid = 'public.publication_jobs'::regclass and tgname = 'publication_media_assets_guard' and not tgisinternal), 'media validation trigger remains installed');

select * from finish();
rollback;
