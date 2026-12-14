-- ============================================================================
-- Cambia dos preguntas de "Secretos oscuros" y agrega una a "El más…".
--
--   crush-secreto  -> capturas-del-grupo
--   beso-secreto   -> chat-equivocado
--   + pelon-antes  (después de mas-cuerneado)
--
-- Debe coincidir con src/data/questions.ts (41 preguntas).
-- Los votos de las dos preguntas que se quitan se borran: ya no corresponden
-- a ninguna pregunta.
-- ============================================================================


delete from public.votes
where question_id in ('crush-secreto', 'beso-secreto');

delete from public.text_answers
where question_id in ('crush-secreto', 'beso-secreto');

delete from public.questions
where id in ('crush-secreto', 'beso-secreto');

-- `position` es único: primero se mueven todas fuera del rango para
-- poder renumerar sin choques.
update public.questions set position = position + 1000;

insert into public.questions (id, type, position) values
  ('pelon-antes', 'vote', 2030),
  ('capturas-del-grupo', 'vote', 2031),
  ('chat-equivocado', 'vote', 2035);

update public.questions q
set position = v.position
from (values
  ('boda-tarde', 1),
  ('dormido-antes-12', 2),
  ('apocalipsis-zombie', 3),
  ('dulces-pinata', 4),
  ('viral-tiktok', 5),
  ('mensaje-ex-navidad', 6),
  ('pierde-celular', 7),
  ('contacto-15-anos', 8),
  ('ya-me-voy', 9),
  ('deja-en-visto', 10),
  ('amor-intenso', 11),
  ('mejores-outfits', 12),
  ('mas-alcoholico', 13),
  ('mas-nye', 14),
  ('mas-fresa', 15),
  ('tweet-acaba-con-nosotros', 16),
  ('mejores-nalgas', 17),
  ('mas-lgbt', 18),
  ('mas-punito', 19),
  ('combo-3-qin', 20),
  ('mas-jariosos', 21),
  ('peor-educacion-sexual', 22),
  ('mas-codo', 23),
  ('mas-imprudente', 24),
  ('mas-huevon', 25),
  ('mas-puntual', 26),
  ('sombrero-de-granjero', 27),
  ('mas-papalote', 28),
  ('mas-cuerneado', 29),
  ('pelon-antes', 30),
  ('capturas-del-grupo', 31),
  ('grupo-paralelo', 32),
  ('cuenta-alterna', 33),
  ('revisa-celular', 34),
  ('chat-equivocado', 35),
  ('excusa-falsa', 36),
  ('fuente-chismes', 37),
  ('regresaria-con-ex', 38),
  ('mejor-anecdota', 39),
  ('secreto-anonimo', 40),
  ('prediccion-2027', 41)
) as v(id, position)
where q.id = v.id;

do $$
begin
  if (select count(*) from public.questions) <> 41
     or exists (select 1 from public.questions where position > 41) then
    raise exception 'La renumeración de preguntas no quedó en 1..41';
  end if;
end $$;

