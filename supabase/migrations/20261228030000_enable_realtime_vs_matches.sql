-- Lets the VS tracker pill update as soon as an opponent posts a match.
-- Existing row-level security still decides who receives each row.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vs_matches'
  ) then
    alter publication supabase_realtime add table public.vs_matches;
  end if;
end $$;
