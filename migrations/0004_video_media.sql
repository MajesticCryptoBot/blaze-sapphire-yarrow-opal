alter table telegram_posts add column if not exists video_data bytea;
alter table telegram_posts add column if not exists video_mime_type text;
alter table telegram_posts add column if not exists video_url text;
