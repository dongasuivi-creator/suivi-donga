-- ============================================================
-- AJOUT 32 — Numéros WhatsApp : remettre le 0 manquant (1971… -> 01971…)
-- Les tableurs enlèvent le 0 initial : 0197890952 devient 197890952.
-- Ce script corrige les numéros déjà enregistrés. Sans risque, peut être exécuté plusieurs fois.
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array['enseignants','affectations','censeurs','base_enseignants'] loop
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name='whatsapp') then
      begin
        execute format($f$update public.%I set whatsapp = '0' || regexp_replace(whatsapp,'\D','','g')
                          where regexp_replace(whatsapp,'\D','','g') ~ '^1[0-9]{8}$'$f$, t);
      exception when unique_violation then
        raise notice 'Table % : un numéro corrigé existe déjà pour une autre ligne ; ligne(s) laissée(s) telle(s) quelle(s)', t;
      end;
    end if;
  end loop;
end $$;
