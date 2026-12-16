-- El servidor (/api y los scripts) usa la clave secreta, que entra como el rol service_role.
-- Ese rol no pasa por las reglas de acceso, pero igual necesita permiso sobre cada tabla:
-- el proyecto se creó sin "Grant API access to new tables automatically".
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
