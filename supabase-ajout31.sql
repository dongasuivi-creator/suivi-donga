-- ============================================================
-- AJOUT 31 — L'AE peut choisir un collègue dans la liste du recensement
-- L'AE ne voit que les enseignants qui ont déclaré SON collège, SA discipline,
-- en situation de classe, et qui ne sont pas encore inscrits chez lui.
-- Sans risque : peut être exécuté plusieurs fois. Ne modifie aucune donnée.
-- ============================================================
create or replace function public._norm_alnum(p text) returns text
language sql immutable as $$
  select regexp_replace(upper(translate(coalesce(p,''),
    'ÉÈÊËéèêëÀÂàâÎÏîïÔôÛÙûùÇç', 'EEEEeeeeAAaaIIiiOoUUuuCc')), '[^A-Z0-9]', '', 'g')
$$;

create or replace function public.candidats_recensement(p_etab uuid, p_matiere text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_nom text; r jsonb; v_deja int;
begin
  if not public.est_ae(p_etab, p_matiere) then raise exception 'Accès refusé'; end if;
  select nom into v_nom from public.etablissements where id = p_etab;
  if v_nom is null then return jsonb_build_object('ok', true, 'liste', '[]'::jsonb, 'deja', 0); end if;

  with base as (
    select b.matricule, trim(b.nom) as nom, trim(b.prenoms) as prenoms, b.statut, b.email, b.whatsapp,
           exists (select 1 from public.enseignants e
                   where e.etablissement_id = p_etab and e.matiere = p_matiere and e.actif
                     and (public._norm_alnum(e.matricule) = public._norm_alnum(b.matricule)
                          or (length(regexp_replace(coalesce(b.whatsapp,''),'\D','','g')) >= 8
                              and right(regexp_replace(e.whatsapp,'\D','','g'),8) = right(regexp_replace(b.whatsapp,'\D','','g'),8)))) as deja
    from public.base_enseignants b
    where public._norm_alnum(b.college) = public._norm_alnum(v_nom)
      and public.code_discipline(b.matiere) = p_matiere
      and (coalesce(b.en_classe,'') = '' or b.en_classe ~* '^en situation')
  )
  select coalesce(jsonb_agg(jsonb_build_object('matricule', matricule, 'nom', nom, 'prenoms', prenoms,
           'statut', statut, 'email', email, 'whatsapp', whatsapp) order by nom, prenoms) filter (where not deja), '[]'::jsonb),
         count(*) filter (where deja)
    into r, v_deja from base;
  return jsonb_build_object('ok', true, 'liste', r, 'deja', v_deja);
end $$;

revoke all on function public.candidats_recensement(uuid, text) from public, anon;
grant execute on function public.candidats_recensement(uuid, text) to authenticated;
