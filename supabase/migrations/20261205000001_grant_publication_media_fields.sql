-- The single-publication form writes both fields for videos and carousels.
-- Existing RLS and publication_media_assets_guard continue to validate each
-- asset's workspace, readiness, type and order.
grant insert (post_type, media_asset_ids) on public.publication_jobs to authenticated;
grant update (post_type, media_asset_ids) on public.publication_jobs to authenticated;
