-- ============================================================
-- AJOUT 40 — Réponses de l'ancien formulaire Google intégrées au point du département
-- Table points_formulaire : un enregistrement = « ce collège a renseigné cette discipline cette semaine »
-- Accès : Direction / administrateur (écriture et lecture). Sans risque : peut être relancé.
-- ============================================================
create table if not exists public.points_formulaire (
  id bigserial primary key,
  semaine int not null check (semaine between 1 and 45),
  etablissement text not null,
  matiere text not null,
  importe_par text,
  importe_le timestamptz not null default now(),
  unique (semaine, etablissement, matiere)
);
alter table public.points_formulaire enable row level security;
drop policy if exists pf_direction on public.points_formulaire;
create policy pf_direction on public.points_formulaire for all to authenticated
  using (public.est_direction()) with check (public.est_direction());
grant select, insert, update, delete on public.points_formulaire to authenticated;
grant usage, select on sequence public.points_formulaire_id_seq to authenticated;

create or replace function public.point_departement(p_semaine int, p_valides boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.est_direction() or exists (select 1 from public.encadreurs e where lower(e.email) = public.email_courant())) then
    raise exception 'Accès refusé';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('etablissement', t.nom, 'matiere', t.matiere, 'n', t.n, 'src', t.src)), '[]'::jsonb) into r
  from (
    select e.nom, s.matiere, count(*) as n, 'app'::text as src
      from public.soumissions s join public.etablissements e on e.id = s.etablissement_id
     where s.semaine = p_semaine and s.statut <> 'rejete'
       and (not p_valides or s.statut = 'valide')
       and public.ordre_ok(e.id)
     group by e.nom, s.matiere
    union all
    select f.etablissement, f.matiere, 1, 'formulaire'
      from public.points_formulaire f where f.semaine = p_semaine
  ) t;
  return jsonb_build_object('ok', true, 'liste', r);
end $$;
revoke all on function public.point_departement(int, boolean) from public, anon;
grant execute on function public.point_departement(int, boolean) to authenticated;
