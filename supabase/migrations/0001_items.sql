-- Üks rida = üks ülesanne, KPI või märge. Iga kasutaja näeb ainult oma ridu.
create table public.items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  col text not null check (col in ('todos', 'kpis', 'notes')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data jsonb check (octet_length(data::text) < 400000),
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, col, id)
);
create index items_pull on public.items (user_id, updated_at, col, id);

alter table public.items enable row level security;
create policy "own rows read" on public.items for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows insert" on public.items for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own rows update" on public.items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;

-- Pesastatud objektid ühendatakse, kõik muu asendatakse. Sama reegel on failis public/db.js (merge).
create function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(b) <> 'object' then return b; end if;
  if a is null or jsonb_typeof(a) <> 'object' then a := '{}'::jsonb; end if;
  return a || coalesce((select jsonb_object_agg(e.key, public.jsonb_deep_merge(a -> e.key, e.value)) from jsonb_each(b) e), '{}'::jsonb);
end $$;

-- Muudatused saadetakse toimingutena, mitte tervete kirjetena: nii ei kirjuta kaks seadet teineteise linnukesi üle.
create function public.apply_ops(p_ops jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare o jsonb; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then raise exception 'bad ops' using errcode = '22023'; end if;
  for o in select value from jsonb_array_elements(p_ops) loop
    if o ->> 'op' = 'set' then
      insert into public.items as i (user_id, col, id, data) values (uid, o ->> 'col', o ->> 'id', o -> 'data')
      on conflict (user_id, col, id) do update set data = excluded.data, deleted = false, updated_at = clock_timestamp();
    elsif o ->> 'op' = 'update' then
      update public.items i set data = public.jsonb_deep_merge(i.data, o -> 'data'), updated_at = clock_timestamp()
      where i.user_id = uid and i.col = o ->> 'col' and i.id = o ->> 'id' and not i.deleted;
    elsif o ->> 'op' = 'delete' then
      update public.items i set data = null, deleted = true, updated_at = clock_timestamp()
      where i.user_id = uid and i.col = o ->> 'col' and i.id = o ->> 'id';
    else raise exception 'bad op' using errcode = '22023';
    end if;
  end loop;
end $$;

create function public.pull_items(p_since timestamptz, p_offset int default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'rows', coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb))
  from (select col, id, data, deleted from public.items
        where user_id = (select auth.uid()) and updated_at > p_since
        order by updated_at, col, id limit 200 offset greatest(p_offset, 0)) r;
$$;
revoke execute on function public.apply_ops(jsonb), public.pull_items(timestamptz, int), public.jsonb_deep_merge(jsonb, jsonb) from public, anon;
grant execute on function public.apply_ops(jsonb), public.pull_items(timestamptz, int), public.jsonb_deep_merge(jsonb, jsonb) to authenticated;
