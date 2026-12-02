-- =====================================================================
-- AJOUT 25 : annuaire du personnel (Direction départementale et IC/CCIP)
-- Toutes les personnes enregistrées : enseignants, AE, censeurs, directeurs, CP, inspecteurs, IC.
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor > Run. Sans danger si exécuté deux fois.
-- =====================================================================
create or replace function public.annuaire_personnel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ok boolean; r jsonb;
begin
  ok := public.est_direction()
        or exists (select 1 from public.encadreurs e
                   where lower(e.email) = public.email_courant() and e.role = 'IPD');
  if not ok then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.etablissement, x.nom), '[]'::jsonb) into r from (
    select 'ENSEIGNANT'::text as role, en.nom, en.matiere, et.nom as etablissement, et.commune,
           en.matricule, en.whatsapp, en.email
      from public.enseignants en join public.etablissements et on et.id = en.etablissement_id
     where en.actif
    union all
    select 'AE', a.nom, a.matiere, et.nom, et.commune, null, a.whatsapp, a.email
      from public.affectations a join public.etablissements et on et.id = a.etablissement_id
    union all
    select c.role, c.nom, null, et.nom, et.commune, null, c.whatsapp, c.email
      from public.censeurs c join public.etablissements et on et.id = c.etablissement_id
    union all
    select e.role, e.nom, e.matiere, null, e.commune, null, null, e.email
      from public.encadreurs e
  ) x;
  return r;
end $$;
revoke execute on function public.annuaire_personnel() from public, anon;
grant execute on function public.annuaire_personnel() to authenticated;
