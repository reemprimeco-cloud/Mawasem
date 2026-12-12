-- pg_net out of the public schema (advisor: extension_in_public). net.http_post keeps working.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
