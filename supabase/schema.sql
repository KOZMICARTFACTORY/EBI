-- Base d'Ebi : une ligne par note du carnet, lisible par son seul propriétaire.
create table public.docs (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null check (path ~ '^(log|meta)/[A-Za-z0-9_-]{1,64}$'),
  data jsonb not null check (pg_column_size(data) < 65536),
  updated_at timestamptz not null default now(),
  primary key (owner, path)
);
alter table public.docs enable row level security;
revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;
create policy "lire son carnet" on public.docs for select to authenticated using ((select auth.uid()) = owner);
create policy "ajouter a son carnet" on public.docs for insert to authenticated with check ((select auth.uid()) = owner);
create policy "modifier son carnet" on public.docs for update to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "effacer de son carnet" on public.docs for delete to authenticated using ((select auth.uid()) = owner);
create function public.docs_touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
revoke execute on function public.docs_touch() from public, anon, authenticated;
create trigger docs_touch before update on public.docs for each row execute function public.docs_touch();

-- Photos : un dossier privé par personne.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg','image/png','image/webp']);
create policy "voir ses photos" on storage.objects for select to authenticated using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ajouter ses photos" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "effacer ses photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
