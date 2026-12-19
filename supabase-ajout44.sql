-- ============================================================
-- AJOUT 44 — Tableau d'adoption par collège (Direction)
-- À coller dans SQL Editor puis Run. Peut être relancé sans danger. Ne modifie aucune donnée existante.
-- À exécuter APRÈS les ajouts 41, 42 et 43 (utilise envois_formulaire, devoirs_syntheses, rapports_ae).
-- ============================================================
create or replace function public.adoption_colleges(p_semaine int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(x order by x->>'nom'), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'etablissement_id', e.id, 'nom', e.nom, 'commune', e.commune,
      'nb_ens', (select count(*) from public.enseignants en where en.etablissement_id = e.id and en.actif),
      'nb_points', (select count(distinct s.enseignant_id) from public.soumissions s
                     where s.etablissement_id = e.id and s.semaine = p_semaine and s.statut <> 'rejete'),
      'nb_deja', (select count(distinct s.enseignant_id) from public.soumissions s
                   where s.etablissement_id = e.id and s.statut <> 'rejete'),
      'ae', (select coalesce(jsonb_agg(jsonb_build_object('nom', a.nom, 'matiere', a.matiere, 'whatsapp', a.whatsapp) order by a.matiere), '[]'::jsonb)
               from public.affectations a where a.etablissement_id = e.id),
      'devoirs', (select count(*) from public.devoirs_syntheses d where d.etablissement_id = e.id),
      'rapports', (select count(*) from public.rapports_ae q where q.etablissement_id = e.id and q.statut = 'publie'),
      'envois', (select count(*) from public.envois_formulaire f where f.etablissement_id = e.id and f.semaine = p_semaine),
      'besoins', (select count(distinct b.enseignant_id) from public.besoins_enseignants b where b.etablissement_id = e.id)
    ) as x
    from public.etablissements e
    where public.ordre_ok(e.id)
  ) t;
  return jsonb_build_object('ok', true, 'liste', r);
end $$;
revoke all on function public.adoption_colleges(int) from public, anon;
grant execute on function public.adoption_colleges(int) to authenticated;
