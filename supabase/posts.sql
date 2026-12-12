-- 게시판 글 테이블
-- 붙여넣는 곳: Supabase 대시보드 → SQL Editor → New query
-- 아래 전체를 붙여넣은 뒤 Run 을 누르세요.
-- 이미 만들어 둔 테이블을 지우고 다시 만들고 싶으면, 맨 아래 주석을 참고하세요.

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_email text not null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  constraint posts_title_length check (char_length(title) between 1 and 80),
  constraint posts_content_length check (char_length(content) between 1 and 4000),
  constraint posts_author_email_length check (char_length(author_email) between 3 and 320)
);

create index if not exists posts_created_at_idx
  on public.posts (created_at desc);

-- 글을 저장할 때 작성자 정보는 브라우저가 아니라 서버가 채웁니다.
-- 그래서 다른 사람 이메일로 글을 올릴 수 없습니다.
create or replace function public.set_post_author()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다';
  end if;

  new.user_id := auth.uid();
  new.author_email := coalesce(auth.jwt() ->> 'email', '');
  new.title := trim(new.title);
  new.content := trim(new.content);
  new.created_at := now();

  if new.author_email = '' then
    raise exception '이메일 정보를 찾을 수 없습니다';
  end if;

  return new;
end;
$$;

drop trigger if exists posts_set_author on public.posts;
create trigger posts_set_author
  before insert on public.posts
  for each row
  execute function public.set_post_author();

alter table public.posts enable row level security;

drop policy if exists "posts_select_all" on public.posts;
create policy "posts_select_all"
  on public.posts
  for select
  to anon, authenticated
  using (true);

drop policy if exists "posts_insert_authenticated" on public.posts;
create policy "posts_insert_authenticated"
  on public.posts
  for insert
  to authenticated
  with check (auth.uid() is not null);

-- 수정(update)과 삭제(delete) 정책은 만들지 않습니다.
-- RLS가 켜져 있으면 정책이 없는 작업은 거부됩니다.

revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert on public.posts to authenticated;

-- 테이블을 처음부터 다시 만들고 싶을 때만, 아래 두 줄을 주석 해제하고 먼저 실행하세요.
-- drop trigger if exists posts_set_author on public.posts;
-- drop table if exists public.posts;
