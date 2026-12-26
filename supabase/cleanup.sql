-- Sletter reservasjoner 90 dager etter besøket, hver natt.
-- Siden lover gjestene dette, så kjør denne filen også.
create extension if not exists pg_cron;
select cron.schedule('slett-gamle-reservasjoner', '15 3 * * *',
  $$delete from public.reservations where day < current_date - 90$$);
