-- ============================================================
-- AJOUT 39 — Point du département : établissements ayant renseigné, par discipline
-- Accès : Direction et IC (selon leur ordre d'enseignement). Lecture seule, sans risque.
-- ============================================================
create or replace function public.point_departement(p_semaine int, p_valides boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.est_direction() or exists (select 1 from public.encadreurs e where lower(e.email) = public.email_courant())) then
    raise exception 'Accès refusé';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('etablissement', t.nom, 'matiere', t.matiere, 'n', t.n)), '[]'::jsonb) into r
  from (
    select e.nom, s.matiere, count(*) as n
      from public.soumissions s join public.etablissements e on e.id = s.etablissement_id
     where s.semaine = p_semaine and s.statut <> 'rejete'
       and (not p_valides or s.statut = 'valide')
       and public.ordre_ok(e.id)
     group by e.nom, s.matiere
  ) t;
  return jsonb_build_object('ok', true, 'liste', r);
end $$;
revoke all on function public.point_departement(int, boolean) from public, anon;
grant execute on function public.point_departement(int, boolean) to authenticated;
