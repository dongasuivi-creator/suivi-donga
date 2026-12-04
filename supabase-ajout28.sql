-- =====================================================================
-- AJOUT 28 : l'IC (Inspecteur Coordinateur, rôle IPD) a les mêmes droits que la Direction départementale
-- Il se connecte par l'entrée « IC, Conseiller pédagogique, Inspecteur » et obtient l'espace complet.
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor > Run. Sans danger si exécuté deux fois.
-- (Pour retirer ce droit plus tard : relancer l'ancienne définition, voir la dernière ligne du fichier.)
-- =====================================================================
create or replace function public.est_direction() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.direction_users d where lower(d.email) = public.email_courant())
      or exists (select 1 from public.encadreurs e
                 where lower(e.email) = public.email_courant() and e.role = 'IPD')
$$;
grant execute on function public.est_direction() to authenticated;

-- Retour à l'état précédent (Direction seule) : remplacer le corps par
--   select exists (select 1 from public.direction_users d where lower(d.email) = public.email_courant())
