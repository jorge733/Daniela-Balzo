-- Base de datos del sitio en Supabase (reemplaza Firestore y Firebase Storage).
-- Se ejecuta una vez en Supabase: SQL Editor > New query > pegar todo > Run.
--
-- Quién puede hacer qué (equivalente a firestore.rules y storage.rules):
--   cursos         todos leen los publicados; quien compró, los suyos; Daniela (admin) lee y escribe todo
--   sitio          todos leen (textos, galerías, clases presenciales, talleres); solo Daniela escribe
--   perfiles       cada cuenta lee el suyo y cambia su nombre; Daniela los lee todos
--   accesos        cada cuenta lee sus compras; solo el servidor escribe
--   progreso       cada cuenta lee y guarda su avance
--   inscripciones  y ventas: solo Daniela lee; solo el servidor escribe
--   admins         cada cuenta ve si es admin; se agregan a mano (ver README)
--   archivos       bucket "publico" (portadas/, fotos/) se lee con enlace público;
--                  bucket "privado" (cursos/<id>/...) solo con el enlace temporal de /api/archivo;
--                  solo Daniela sube y borra.
-- El servidor (/api) usa la clave service_role, que no pasa por estas reglas.

-- ---------- Admins ----------

create table public.admins (
  uid uuid primary key references auth.users on delete cascade,
  correo text,
  creado timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "admins: ver si soy admin" on public.admins
  for select to authenticated using (uid = (select auth.uid()));
grant select on public.admins to authenticated;

create function public.es_admin() returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.admins where uid = (select auth.uid())) $$;

-- ---------- Cursos y patrones (los patrones llevan "tipo": "patron") ----------
-- El curso completo va en "datos" (título, precio, lecciones, materiales, fotos...), como en Firestore.

create table public.cursos (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  datos jsonb not null default '{}' check (jsonb_typeof(datos) = 'object'),
  publicado boolean generated always as (coalesce((datos ->> 'publicado')::boolean, false)) stored,
  actualizado timestamptz not null default now()
);

-- Compras: una fila por cuenta y curso.
create table public.accesos (
  uid uuid not null references auth.users on delete cascade,
  curso text not null,
  creado timestamptz not null default now(),
  primary key (uid, curso)
);

create function public.compro(p_curso text) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.accesos where uid = (select auth.uid()) and curso = p_curso) $$;

alter table public.cursos enable row level security;
create policy "cursos: leer publicados, comprados o todos si es admin" on public.cursos
  for select to anon, authenticated using (publicado or public.es_admin() or public.compro(id));
create policy "cursos: admin crea" on public.cursos
  for insert to authenticated with check (public.es_admin());
create policy "cursos: admin cambia" on public.cursos
  for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "cursos: admin borra" on public.cursos
  for delete to authenticated using (public.es_admin());
grant select on public.cursos to anon, authenticated;
grant insert, update, delete on public.cursos to authenticated;

alter table public.accesos enable row level security;
create policy "accesos: ver los propios o todos si es admin" on public.accesos
  for select to authenticated using (uid = (select auth.uid()) or public.es_admin());
grant select on public.accesos to authenticated;

-- ---------- Textos, galerías, clases presenciales y talleres ----------

create table public.sitio (
  id text primary key,
  datos jsonb not null default '{}' check (jsonb_typeof(datos) = 'object'),
  actualizado timestamptz not null default now()
);
alter table public.sitio enable row level security;
create policy "sitio: todos leen" on public.sitio
  for select to anon, authenticated using (true);
create policy "sitio: admin crea" on public.sitio
  for insert to authenticated with check (public.es_admin());
create policy "sitio: admin cambia" on public.sitio
  for update to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.sitio to anon, authenticated;
grant insert, update on public.sitio to authenticated;

-- Agrega o cambia campos de un documento del sitio y quita los de p_quitar (vuelven a su valor original).
-- Corre con los permisos de quien llama: solo Daniela puede.
create function public.sitio_fusionar(p_id text, p_cambios jsonb, p_quitar text[] default '{}')
  returns void language sql security invoker set search_path = ''
  as $$
    insert into public.sitio as s (id, datos) values (p_id, p_cambios - p_quitar)
    on conflict (id) do update set datos = (s.datos || excluded.datos) - p_quitar, actualizado = now()
  $$;
revoke execute on function public.sitio_fusionar from public, anon;
grant execute on function public.sitio_fusionar to authenticated;

-- ---------- Perfiles (nombre y correo de cada cuenta) ----------
-- Se crea solo al registrarse, con el nombre que va en los datos de la cuenta (options.data.nombre).

create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 100),
  correo text,
  creado timestamptz not null default now()
);
alter table public.perfiles enable row level security;
create policy "perfiles: ver el propio o todos si es admin" on public.perfiles
  for select to authenticated using (id = (select auth.uid()) or public.es_admin());
create policy "perfiles: cambiar el nombre propio" on public.perfiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select on public.perfiles to authenticated;
grant update (nombre) on public.perfiles to authenticated;

create function public.crear_perfil() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
  begin
    insert into public.perfiles (id, nombre, correo)
    values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nombre', ''), 100), new.email)
    on conflict (id) do nothing;
    return new;
  end $$;
create trigger crear_perfil after insert on auth.users
  for each row execute function public.crear_perfil();

-- ---------- Avance en los cursos: { <cursoId>: [clases terminadas] } ----------

create table public.progreso (
  uid uuid primary key references auth.users on delete cascade,
  datos jsonb not null default '{}' check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) < 32768),
  actualizado timestamptz not null default now()
);
alter table public.progreso enable row level security;
create policy "progreso: ver el propio" on public.progreso
  for select to authenticated using (uid = (select auth.uid()));
create policy "progreso: crear el propio" on public.progreso
  for insert to authenticated with check (uid = (select auth.uid()));
create policy "progreso: cambiar el propio" on public.progreso
  for update to authenticated using (uid = (select auth.uid())) with check (uid = (select auth.uid()));
grant select, insert, update on public.progreso to authenticated;

create function public.guardar_avance(p_curso text, p_hechas jsonb)
  returns void language sql security invoker set search_path = ''
  as $$
    insert into public.progreso as p (uid, datos) values ((select auth.uid()), jsonb_build_object(p_curso, p_hechas))
    on conflict (uid) do update set datos = p.datos || excluded.datos, actualizado = now()
  $$;
revoke execute on function public.guardar_avance from public, anon;
grant execute on function public.guardar_avance to authenticated;

-- ---------- Inscripciones a clases presenciales y ventas ----------

create table public.inscripciones (
  id uuid primary key default gen_random_uuid(),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'pagada')),
  creada timestamptz not null default now(),
  clase text not null,
  titulo text,
  precio integer,
  volver text,
  nombre text,
  correo text,
  telefono text,
  nota text,
  pago text,
  pagada timestamptz
);
alter table public.inscripciones enable row level security;
create policy "inscripciones: admin lee" on public.inscripciones
  for select to authenticated using (public.es_admin());
grant select on public.inscripciones to authenticated;

-- Una fila por pago aprobado de Mercado Pago (id = id del pago).
create table public.ventas (
  id text primary key,
  fecha timestamptz not null default now(),
  tipo text check (tipo in ('patron', 'presencial')), -- vacío: curso online
  uid uuid references auth.users on delete set null,
  inscripcion uuid references public.inscripciones on delete set null,
  nombre text,
  correo text,
  telefono text,
  nota text,
  curso text,
  titulo text,
  monto numeric,
  neto numeric,
  medio text
);
create index ventas_fecha on public.ventas (fecha desc);
create index ventas_curso on public.ventas (curso);
alter table public.ventas enable row level security;
create policy "ventas: admin lee" on public.ventas
  for select to authenticated using (public.es_admin());
grant select on public.ventas to authenticated;

-- Registra la venta de un curso online o patrón y da el acceso, todo junto.
-- Devuelve true solo si esta llamada la registró (el webhook y la vuelta de Mercado Pago pueden llegar juntos).
create function public.registrar_venta_curso(p_venta jsonb)
  returns boolean language plpgsql security definer set search_path = ''
  as $$
  declare nueva integer;
  begin
    insert into public.ventas (id, tipo, uid, nombre, correo, curso, titulo, monto, neto, medio)
    values (p_venta ->> 'id', p_venta ->> 'tipo', (p_venta ->> 'uid')::uuid, p_venta ->> 'nombre', p_venta ->> 'correo',
            p_venta ->> 'curso', p_venta ->> 'titulo', (p_venta ->> 'monto')::numeric, (p_venta ->> 'neto')::numeric, p_venta ->> 'medio')
    on conflict (id) do nothing;
    get diagnostics nueva = row_count;
    if nueva = 0 then return false; end if;
    insert into public.accesos (uid, curso) values ((p_venta ->> 'uid')::uuid, p_venta ->> 'curso') on conflict do nothing;
    return true;
  end $$;

-- Registra la venta de una clase presencial y marca pagada la inscripción, todo junto.
-- Devuelve { nueva, inscripcion } (nueva = true solo si esta llamada la registró).
create function public.registrar_venta_inscripcion(
  p_pago text, p_inscripcion uuid, p_monto numeric, p_neto numeric, p_medio text, p_correo text
) returns jsonb language plpgsql security definer set search_path = ''
  as $$
  declare
    insc public.inscripciones;
    nueva integer;
  begin
    select * into insc from public.inscripciones where id = p_inscripcion for update;
    if not found then raise exception 'Inscripción no encontrada: %', p_inscripcion; end if;
    insert into public.ventas (id, tipo, inscripcion, nombre, correo, telefono, nota, curso, titulo, monto, neto, medio)
    values (p_pago, 'presencial', p_inscripcion, insc.nombre, coalesce(nullif(insc.correo, ''), p_correo), coalesce(insc.telefono, ''),
            coalesce(insc.nota, ''), insc.clase, insc.titulo, p_monto, p_neto, p_medio)
    on conflict (id) do nothing;
    get diagnostics nueva = row_count;
    if nueva > 0 then
      update public.inscripciones set estado = 'pagada', pago = p_pago, pagada = now() where id = p_inscripcion
        returning * into insc;
    end if;
    return jsonb_build_object('nueva', nueva > 0, 'inscripcion', to_jsonb(insc));
  end $$;

-- Las funciones del servidor no se pueden llamar desde el navegador.
revoke execute on function public.registrar_venta_curso, public.registrar_venta_inscripcion from public, anon, authenticated;
grant execute on function public.registrar_venta_curso, public.registrar_venta_inscripcion to service_role;

-- Cada cambio de un curso o del sitio actualiza su fecha.
create function public.tocar() returns trigger language plpgsql set search_path = ''
  as $$ begin new.actualizado = now(); return new; end $$;
create trigger tocar before update on public.cursos for each row execute function public.tocar();
create trigger tocar before update on public.sitio for each row execute function public.tocar();

-- ---------- Archivos ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('publico', 'publico', true, 10485760, array['image/*']),
  ('privado', 'privado', false, null, null);

create policy "archivos: admin ve" on storage.objects
  for select to authenticated using (bucket_id in ('publico', 'privado') and public.es_admin());
create policy "archivos: admin sube" on storage.objects
  for insert to authenticated with check (bucket_id in ('publico', 'privado') and public.es_admin());
create policy "archivos: admin reemplaza" on storage.objects
  for update to authenticated using (bucket_id in ('publico', 'privado') and public.es_admin());
create policy "archivos: admin borra" on storage.objects
  for delete to authenticated using (bucket_id in ('publico', 'privado') and public.es_admin());
