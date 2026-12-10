-- ============================================================================
-- Premios "Exceso de Entusiasmo 2026" — esquema inicial
--
-- Modelo de seguridad:
--   * RLS habilitado en todas las tablas y SIN políticas: `anon` y
--     `authenticated` no pueden leer ni escribir ninguna tabla directamente.
--   * El navegador solo puede ejecutar 4 funciones (get_ballot, submit_vote,
--     submit_text_answer, participation). Todas son SECURITY DEFINER con
--     search_path vacío.
--   * Las funciones admin_* solo las puede ejecutar `service_role`, y solo
--     las llaman las funciones serverless de /api. Ninguna regresa quién votó
--     por quién ni quién escribió qué.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ----------------------------------------------------------------------------
-- Tablas
-- ----------------------------------------------------------------------------

create table public.participants (
  id    smallint primary key,
  name  text not null unique,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{12,}$')
);

-- Tokens de 12 caracteres (72 bits aleatorios), base64 "URL-safe".
insert into public.participants (id, name, token)
select v.id, v.name, translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_')
from (values
  (1, 'Aaron'), (2, 'Alonso'), (3, 'Ana Pau'), (4, 'Carlitos'),
  (5, 'Fercho'), (6, 'Hector'), (7, 'Joserra'), (8, 'Majo'),
  (9, 'Pau'), (10, 'Richie'), (11, 'Xoch'), (12, 'Vega')
) as v(id, name);

-- Lista blanca de preguntas. Debe coincidir con src/data/questions.ts.
create table public.questions (
  id       text primary key,
  type     text not null check (type in ('vote', 'text')),
  position smallint not null unique
);

insert into public.questions (position, id, type) values
  -- ¿Quién es más probable que…?
  (1, 'boda-tarde', 'vote'),
  (2, 'dormido-antes-12', 'vote'),
  (3, 'apocalipsis-zombie', 'vote'),
  (4, 'dulces-pinata', 'vote'),
  (5, 'viral-tiktok', 'vote'),
  (6, 'mensaje-ex-navidad', 'vote'),
  (7, 'pierde-celular', 'vote'),
  (8, 'contacto-15-anos', 'vote'),
  (9, 'ya-me-voy', 'vote'),
  -- Este año
  (10, 'deja-en-visto', 'vote'),
  (11, 'amor-intenso', 'vote'),
  -- El más…
  (12, 'mejores-outfits', 'vote'),
  (13, 'mas-alcoholico', 'vote'),
  (14, 'mas-nye', 'vote'),
  (15, 'mas-fresa', 'vote'),
  (16, 'tweet-acaba-con-nosotros', 'vote'),
  (17, 'mejores-nalgas', 'vote'),
  (18, 'mas-lgbt', 'vote'),
  (19, 'mas-punito', 'vote'),
  (20, 'combo-3-qin', 'vote'),
  (21, 'mas-jariosos', 'vote'),
  (22, 'peor-educacion-sexual', 'vote'),
  (23, 'mas-codo', 'vote'),
  (24, 'mas-imprudente', 'vote'),
  (25, 'mas-huevon', 'vote'),
  (26, 'mas-puntual', 'vote'),
  (27, 'sombrero-de-granjero', 'vote'),
  (28, 'mas-papalote', 'vote'),
  (29, 'mas-cuerneado', 'vote'),
  -- Secretos oscuros
  (30, 'crush-secreto', 'vote'),
  (31, 'grupo-paralelo', 'vote'),
  (32, 'cuenta-alterna', 'vote'),
  (33, 'revisa-celular', 'vote'),
  (34, 'beso-secreto', 'vote'),
  (35, 'excusa-falsa', 'vote'),
  (36, 'fuente-chismes', 'vote'),
  (37, 'regresaria-con-ex', 'vote'),
  -- Micrófono abierto (respuesta libre)
  (38, 'mejor-anecdota', 'text'),
  (39, 'secreto-anonimo', 'text'),
  (40, 'prediccion-2027', 'text');

create table public.votes (
  voter_id    smallint not null references public.participants (id) on delete cascade,
  question_id text not null references public.questions (id),
  nominee_id  smallint not null references public.participants (id) on delete cascade,
  updated_at  timestamptz not null default now(),
  primary key (voter_id, question_id)
);

create table public.text_answers (
  -- UUID v4 aleatorio: es el único identificador que sale de la base de datos.
  id          uuid not null default gen_random_uuid() unique,
  voter_id    smallint not null references public.participants (id) on delete cascade,
  question_id text not null references public.questions (id),
  body        text not null check (char_length(body) between 1 and 500),
  hidden      boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (voter_id, question_id)
);

create table public.settings (
  id               boolean primary key default true check (id),
  voting_closes_at timestamptz not null
);

-- ┌──────────────────────────────────────────────────────────────────────────┐
-- │ ⚠️  CIERRE DE LA VOTACIÓN — AJÚSTALO AQUÍ                                 │
-- │ Por default: domingo 13 de diciembre de 2026, 20:00 hora de CDMX.         │
-- │ Para cambiarlo después de correr la migración:                            │
-- │   update public.settings                                                  │
-- │      set voting_closes_at = '2026-12-13 20:00 America/Mexico_City';       │
-- └──────────────────────────────────────────────────────────────────────────┘
insert into public.settings (voting_closes_at)
values ('2026-12-13 20:00 America/Mexico_City');

-- ----------------------------------------------------------------------------
-- Cerrar el acceso directo a las tablas
-- ----------------------------------------------------------------------------

alter table public.participants enable row level security;
alter table public.questions    enable row level security;
alter table public.votes        enable row level security;
alter table public.text_answers enable row level security;
alter table public.settings     enable row level security;

revoke all on public.participants, public.questions, public.votes,
              public.text_answers, public.settings
  from public, anon, authenticated;

-- service_role (solo servidor) sí puede leer y escribir: lo usa
-- `npm run test:db`. Explícito porque los proyectos nuevos de Supabase ya no
-- siempre lo dan por default.
grant usage on schema public to anon, service_role;
grant select, insert, update, delete
  on public.participants, public.questions, public.votes,
     public.text_answers, public.settings
  to service_role;

-- ----------------------------------------------------------------------------
-- RPC públicas (anon)
-- Errores: 'invalid_token' (SQLSTATE 28000), 'voting_closed' (P0001),
--          'invalid_question' / 'invalid_nominee' (22023), 'answer_too_long' (22001)
-- ----------------------------------------------------------------------------

create function public.get_ballot(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_voter  public.participants%rowtype;
  v_closes timestamptz;
begin
  select * into v_voter from public.participants where token = p_token;
  if not found then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  select s.voting_closes_at into v_closes from public.settings s;

  return json_build_object(
    'voter', json_build_object('id', v_voter.id, 'name', v_voter.name),
    'participants', (
      select json_agg(json_build_object('id', p.id, 'name', p.name) order by p.id)
      from public.participants p
    ),
    'votes', coalesce((
      select json_agg(json_build_object('question_id', v.question_id, 'nominee_id', v.nominee_id))
      from public.votes v
      where v.voter_id = v_voter.id
    ), '[]'::json),
    'text_answers', coalesce((
      select json_agg(json_build_object('question_id', t.question_id, 'body', t.body))
      from public.text_answers t
      where t.voter_id = v_voter.id
    ), '[]'::json),
    'voting_closes_at', v_closes,
    'is_open', now() < v_closes,
    'server_now', now()
  );
end;
$$;

create function public.submit_vote(p_token text, p_question_id text, p_nominee_id smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voter_id smallint;
begin
  select id into v_voter_id from public.participants where token = p_token;
  if v_voter_id is null then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  if not (now() < (select s.voting_closes_at from public.settings s)) then
    raise exception 'voting_closed';
  end if;

  if not exists (select 1 from public.questions q where q.id = p_question_id and q.type = 'vote') then
    raise exception 'invalid_question' using errcode = '22023';
  end if;

  if not exists (select 1 from public.participants p where p.id = p_nominee_id) then
    raise exception 'invalid_nominee' using errcode = '22023';
  end if;

  insert into public.votes (voter_id, question_id, nominee_id)
  values (v_voter_id, p_question_id, p_nominee_id)
  on conflict (voter_id, question_id)
  do update set nominee_id = excluded.nominee_id, updated_at = now();
end;
$$;

create function public.submit_text_answer(p_token text, p_question_id text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voter_id smallint;
  v_body     text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  select id into v_voter_id from public.participants where token = p_token;
  if v_voter_id is null then
    raise exception 'invalid_token' using errcode = '28000';
  end if;

  if not (now() < (select s.voting_closes_at from public.settings s)) then
    raise exception 'voting_closed';
  end if;

  if not exists (select 1 from public.questions q where q.id = p_question_id and q.type = 'text') then
    raise exception 'invalid_question' using errcode = '22023';
  end if;

  -- Vacío (o solo espacios) = borrar la respuesta.
  if v_body = '' then
    delete from public.text_answers
    where voter_id = v_voter_id and question_id = p_question_id;
    return;
  end if;

  if char_length(v_body) > 500 then
    raise exception 'answer_too_long' using errcode = '22001';
  end if;

  insert into public.text_answers (voter_id, question_id, body)
  values (v_voter_id, p_question_id, v_body)
  on conflict (voter_id, question_id)
  do update set body = excluded.body, updated_at = now();
end;
$$;

-- Solo cuenta preguntas de VOTO. Las respuestas abiertas quedan fuera a
-- propósito: si contaran, se podría deducir quién escribió algo (por ejemplo,
-- si solo una persona contestó el secreto anónimo).
create function public.participation()
returns table (name text, answered integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, count(v.question_id)::integer
  from public.participants p
  left join public.votes v on v.voter_id = p.id
  group by p.id, p.name
  order by p.id;
$$;

-- ----------------------------------------------------------------------------
-- RPC de administración (solo service_role, desde /api)
-- ----------------------------------------------------------------------------

-- Totales por pregunta y nominado. Nunca incluye al votante.
create function public.admin_vote_totals()
returns table (question_id text, nominee text, votes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select v.question_id, p.name, count(*)::integer
  from public.votes v
  join public.participants p on p.id = v.nominee_id
  group by v.question_id, p.name;
$$;

-- Respuestas abiertas sin autor (ni voter_id, ni fechas).
create function public.admin_text_answers()
returns table (id uuid, question_id text, body text, hidden boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.question_id, t.body, t.hidden
  from public.text_answers t
  order by random();
$$;

create function public.admin_set_answer_hidden(p_id uuid, p_hidden boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.text_answers set hidden = p_hidden where id = p_id;
  return found;
end;
$$;

create function public.admin_links()
returns table (name text, token text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, p.token from public.participants p order by p.id;
$$;

-- ----------------------------------------------------------------------------
-- Permisos de ejecución
-- ----------------------------------------------------------------------------

revoke all on function
  public.get_ballot(text),
  public.submit_vote(text, text, smallint),
  public.submit_text_answer(text, text, text),
  public.participation(),
  public.admin_vote_totals(),
  public.admin_text_answers(),
  public.admin_set_answer_hidden(uuid, boolean),
  public.admin_links()
from public, anon, authenticated;

grant execute on function
  public.get_ballot(text),
  public.submit_vote(text, text, smallint),
  public.submit_text_answer(text, text, text),
  public.participation()
to anon;

grant execute on function
  public.admin_vote_totals(),
  public.admin_text_answers(),
  public.admin_set_answer_hidden(uuid, boolean),
  public.admin_links()
to service_role;

notify pgrst, 'reload schema';
