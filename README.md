# Premios «Exceso de Entusiasmo 2026» ✦

Votación para la posada del **domingo 13 de diciembre de 2026**: 13 amigos que votan, 38 premios por voto y 3 preguntas abiertas (41 en total). En cada premio hay 14 opciones: los 13 más Dalila, por quien se puede votar aunque ella no vota.

- `/v/<token>`: la boleta de cada persona. Se guarda sola en cuanto eliges a alguien.
- `/admin`: los 13 links (copiar o mandar por WhatsApp), quién ya terminó y la moderación de las respuestas abiertas.
- `/revelacion`: lo que se proyecta en la posada.

Stack: Vite + React + TypeScript + Tailwind v4, Supabase (Postgres + RPC) y Vercel (sitio estático + 3 funciones en `/api`).

---

## Puesta en marcha

### 1. Crear el proyecto en Supabase

1. En [supabase.com/dashboard](https://supabase.com/dashboard), crea un proyecto nuevo. La región más cercana es `us-east-1` o `us-west-1`.
2. En **Project Settings → API**, copia estos tres valores:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / public** (o la *Publishable key*) → `VITE_SUPABASE_ANON_KEY`
   - **service_role** (o la *Secret key*) → `SUPABASE_SERVICE_ROLE_KEY`. **Nunca** la pongas en el navegador ni en una variable que empiece con `VITE_`.

### 2. Correr las migraciones

Son tres archivos en `supabase/migrations/` y van en este orden:

1. `20261210120000_init.sql`: tablas, los 12 participantes originales con su token aleatorio, la lista blanca de las 40 preguntas, RLS sin políticas y las funciones RPC.
2. `20261210150000_dalila_renata.sql`: agrega a Renata (con token y link) y a Dalila (sin token: aparece como opción, pero no vota).
3. `20261214004500_preguntas_sin_besos.sql`: cambia `crush-secreto` y `beso-secreto` por `capturas-del-grupo` y `chat-equivocado`, y agrega `pelon-antes` (41 preguntas).

Antes de correrlas, revisa la hora de cierre en `supabase/migrations/20261210120000_init.sql`. Está marcada con `⚠️ CIERRE DE LA VOTACIÓN`. Por default es el **13 de diciembre a las 20:00, hora de CDMX**.

Hay dos formas de correrlas:

- **SQL Editor (sin instalar nada):** en el dashboard ve a **SQL Editor → New query**, pega el primer archivo completo y dale **Run**. Luego haz lo mismo con el segundo. Si ya habías corrido `init`, corre solo el segundo.
- **CLI** (aplica las que falten, en orden):
  ```bash
  supabase link --project-ref <tu-project-ref>
  supabase db push
  ```

Para cambiar el cierre después de correrlas:

```sql
update public.settings set voting_closes_at = '2026-12-13 20:00 America/Mexico_City';
```

### 3. Obtener los tokens

En el SQL Editor:

```sql
select name, token from participants where token is not null order by id;
```

Salen 13. Dalila no tiene token, a propósito.

El link de cada quien es `https://<tu-dominio>/v/<token>`. No hace falta armarlos a mano: después del deploy, `/admin` los muestra con botón de copiar y de WhatsApp.

> Los tokens funcionan como contraseñas: quien tenga el link vota como esa persona. Mándalos por privado, uno a uno.

### 4. Configurar las variables de entorno en Vercel

En **Vercel → tu proyecto → Settings → Environment Variables** agrega:

| Variable | Valor | Notas |
|---|---|---|
| `VITE_SUPABASE_URL` | Project URL | Pública (va en el bundle). |
| `VITE_SUPABASE_ANON_KEY` | anon / publishable key | Pública por diseño: solo puede llamar las 4 RPC de votación. |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key | Márcala como **Sensitive**. Solo la usan las funciones de `/api`. |
| `ADMIN_PASSWORD` | una contraseña larga | Márcala como **Sensitive**. Protege `/admin`, `/revelacion` y `/api/*`. |

Las variables `VITE_*` se incrustan al compilar. Si las cambias, vuelve a desplegar.

### 5. Desplegar

Opción A, desde GitHub: sube el repo y en Vercel haz **Add New → Project → Import**. Detecta Vite solo; `vercel.json` ya trae el build, el rewrite de SPA (que no toca `/api/*`) y los headers.

Opción B, con la CLI:

```bash
npm i -g vercel
vercel link
vercel --prod
```

Después del deploy:

1. Abre `https://<tu-dominio>/admin`, entra con `ADMIN_PASSWORD` y revisa que salgan los 13 links.
2. Abre tu propio link en el celular, vota algo y recarga: el voto debe seguir ahí.
3. Manda los links (botón **WhatsApp** en `/admin`). La vista previa usa `og-image.jpg` con URL absoluta, que se arma sola con el dominio de producción de Vercel.

---

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # y llena los valores
npm run dev                  # http://localhost:5173 (incluye /api local)
```

Para un Supabase local necesitas Docker (o Podman) y la CLI: `supabase start` aplica la migración sola. `supabase status` muestra la URL y las llaves.

### Verificación

```bash
npm run build          # tsc + vite build, sin errores ni warnings
npm run check:bundle   # busca la service role key y ADMIN_PASSWORD dentro de dist/
npm run test:db        # prueba de punta a punta contra el Supabase de .env.local
```

`npm run test:db` crea un participante temporal (id 99) y lo borra al final con todo lo suyo, así que no toca las boletas reales. Mueve la hora de cierre unos segundos para probarla y luego la restaura. Aun así, córrelo **antes** de repartir los links. Verifica lo siguiente:

- Votar con un token válido funciona; un token inválido se rechaza.
- Editar un voto lo sobrescribe (una sola fila por pregunta).
- Después de `voting_closes_at` no se puede votar ni escribir.
- Con la anon key no se puede hacer `select` sobre `votes` (ni sobre ninguna otra tabla), ni llamar las funciones `admin_*`.
- Una respuesta abierta se guarda, se edita y, si se vacía, se borra la fila. Más de 500 caracteres se rechaza.
- `/api/results` exige `x-admin-password` y su JSON no contiene `voter_id`, tokens ni fechas. Cada respuesta trae solo `{id, body, hidden}`, con un `id` UUID v4 aleatorio.
- `/api/hide-answer` oculta y vuelve a mostrar una respuesta.
- Las 41 preguntas de la base de datos coinciden con `src/data/questions.ts`.

Los screenshots están en [`docs/screenshots/`](docs/screenshots/) y usan datos de prueba locales.

---

## En la posada: modo revelación

Abre `/revelacion` en la compu conectada al proyector (o entra desde `/admin` → **Entrar al modo revelación**).

| Acción | Teclas |
|---|---|
| Siguiente | `→`, `espacio`, `Enter` o tocar la pantalla |
| Anterior | `←` |
| Mostrar u ocultar el top 3 | `T` |
| Pantalla completa | `F` (se activa sola al avanzar desde la portada) |
| Sonido (redoble y platillo) | `M` |
| Inicio / final | `Home` / `End` |

Secuencia por premio: **pregunta → «Y el premio es para…»** (redoble de 2.6 s, no se puede saltar) **→ ganador** con confeti y número de votos **→ top 3** (opcional). Si hay empate, salen todos los empatados.

Al final viene **Micrófono abierto**: una respuesta a la vez, como carta leída en voz alta. Las respuestas ocultas en `/admin` se saltan. En el secreto anónimo aparece «¿De quién es?» antes de cada respuesta y espera un tap. El autor nunca se revela.

Si la pestaña se recarga, retoma en el mismo paso y con el mismo orden de respuestas. El botón ⟳ de la barra vuelve a traer los resultados sin perder el lugar.

---

## Seguridad y privacidad

- **RLS en todas las tablas y sin políticas.** `anon` no puede leer ni escribir ninguna tabla. El navegador solo ejecuta `get_ballot`, `submit_vote`, `submit_text_answer` y `participation`. Todas son `SECURITY DEFINER` con `search_path` vacío y validan token, cierre y lista blanca de preguntas.
- **La service role key solo vive en `/api`.** El cliente no la importa y `npm run check:bundle` lo verifica sobre `dist/`.
- **Los resultados son solo agregados.** `admin_vote_totals()` agrupa por nominado. Ninguna función regresa quién votó por quién.
- **Respuestas abiertas sin autor.** `admin_text_answers()` regresa solo `id`, `question_id`, `body` y `hidden`. `/api/results` las baraja y copia únicamente `{id, body, hidden}`.
- **`participation()` cuenta solo los votos.** Si contara las respuestas abiertas, se podría deducir quién escribió un secreto (por ejemplo, si solo una persona lo contestó).

**Límites, para ser claros:** el anonimato es frente a la app, no frente a quien administra la base de datos. Quien tenga acceso al dashboard de Supabase puede cruzar `text_answers.voter_id` con `participants`. Además, `get_ballot` le regresa a cada token sus propias respuestas (para poder editarlas), así que quien tenga el link de alguien puede ver lo que esa persona escribió. El organizador tiene todos los links: la promesa de no mirar depende de él.

---

## Estructura

```
src/data/questions.ts          Las 41 preguntas (id estable = lo que se guarda en la DB)
src/pages/BallotPage.tsx       Boleta /v/:token
src/hooks/useBallot.ts         Guardado optimista de votos y texto con debounce de 800 ms
src/pages/AdminPage.tsx        /admin
src/pages/RevealPage.tsx       /revelacion
src/styles/posada.css          Estilos del borrador original (copiados tal cual)
src/styles/app.css             Estilos nuevos (texto, admin, revelación)
api/                           Funciones de Vercel: results, hide-answer, links
supabase/migrations/           Esquema, seed, RLS y RPC (+ Dalila y Renata)
scripts/test-db.ts             Prueba de punta a punta
```
