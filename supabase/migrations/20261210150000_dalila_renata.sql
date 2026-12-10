-- ============================================================================
-- Dos opciones más en las boletas: Dalila y Renata.
--   * Renata es participante: tiene token (su link) y vota.
--   * Dalila solo es opción: se puede votar por ella, pero no tiene token,
--     así que no tiene link ni puede votar.
-- Funciona tanto si la migración inicial ya se corrió como si no.
-- ============================================================================

-- Sin token = se puede votar por esa persona, pero no vota.
alter table public.participants alter column token drop not null;

insert into public.participants (id, name, token) values
  (13, 'Dalila', null),
  (14, 'Renata', translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_'));

-- Participación y links: solo quien vota (tiene token).
create or replace function public.participation()
returns table (name text, answered integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, count(v.question_id)::integer
  from public.participants p
  left join public.votes v on v.voter_id = p.id
  where p.token is not null
  group by p.id, p.name
  order by p.id;
$$;

create or replace function public.admin_links()
returns table (name text, token text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, p.token from public.participants p where p.token is not null order by p.id;
$$;

-- `create or replace` conserva los permisos, pero se repiten por claridad.
revoke all on function public.participation(), public.admin_links() from public, anon, authenticated;
grant execute on function public.participation() to anon;
grant execute on function public.admin_links() to service_role;

notify pgrst, 'reload schema';
