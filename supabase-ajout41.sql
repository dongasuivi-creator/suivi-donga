-- ============================================================
-- AJOUT 41 — Suivi des envois au formulaire du département
-- Enregistre qui a envoyé le point (AE ou Direction), pour éviter les doublons
-- et permettre à la Direction d'envoyer seulement les points manquants.
-- Sans risque : peut être exécuté plusieurs fois. Ne modifie aucune donnée existante.
-- ============================================================
create table if not exists public.envois_formulaire (
  id uuid primary key default gen_random_uuid(),
  semaine int not null check (semaine between 1 and 45),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  envoye_par text not null check (envoye_par in ('ae','direction')),
  contact text,
  envoye_le timestamptz not null default now(),
  unique (semaine, etablissement_id, matiere)
);
alter table public.envois_formulaire enable row level security;
-- aucun accès direct : tout passe par les fonctions ci-dessous

create or replace function public.enregistrer_envoi(p_semaine int, p_etab uuid, p_matiere text, p_contact text, p_par text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_par not in ('ae','direction') then raise exception 'Valeur invalide'; end if;
  if not (public.est_direction() or exists (select 1 from public.affectations a
          where lower(a.email) = public.email_courant() and a.etablissement_id = p_etab and a.matiere = p_matiere)) then
    raise exception 'Accès refusé';
  end if;
  insert into public.envois_formulaire (semaine, etablissement_id, matiere, envoye_par, contact)
  values (p_semaine, p_etab, p_matiere, p_par, nullif(p_contact, ''))
  on conflict (semaine, etablissement_id, matiere)
  do update set envoye_par = excluded.envoye_par, contact = excluded.contact, envoye_le = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.envoi_statut(p_semaine int, p_etab uuid, p_matiere text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  if not (public.est_direction() or exists (select 1 from public.affectations a
          where lower(a.email) = public.email_courant() and a.etablissement_id = p_etab and a.matiere = p_matiere)) then
    raise exception 'Accès refusé';
  end if;
  select envoye_par, envoye_le into r from public.envois_formulaire
   where semaine = p_semaine and etablissement_id = p_etab and matiere = p_matiere;
  if not found then return jsonb_build_object('ok', true, 'existe', false); end if;
  return jsonb_build_object('ok', true, 'existe', true, 'par', r.envoye_par, 'le', r.envoye_le);
end $$;

-- Direction : collèges ayant des points validés mais aucun envoi enregistré
create or replace function public.envois_a_faire(p_semaine int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'etablissement_id', t.eid, 'nom', t.nom, 'commune', t.commune, 'matiere', t.matiere, 'n', t.n,
      'ae_nom', t.ae_nom, 'ae_whatsapp', t.ae_wa) order by t.nom, t.matiere), '[]'::jsonb) into r
  from (
    select e.id as eid, e.nom, e.commune, s.matiere, count(*) as n,
           (select a.nom from public.affectations a where a.etablissement_id = e.id and a.matiere = s.matiere order by a.nom limit 1) as ae_nom,
           (select a.whatsapp from public.affectations a where a.etablissement_id = e.id and a.matiere = s.matiere and coalesce(a.whatsapp,'') <> '' order by a.nom limit 1) as ae_wa
      from public.soumissions s join public.etablissements e on e.id = s.etablissement_id
     where s.semaine = p_semaine and s.statut = 'valide' and public.ordre_ok(e.id)
       and not exists (select 1 from public.envois_formulaire f
                        where f.semaine = p_semaine and f.etablissement_id = e.id and f.matiere = s.matiere)
     group by e.id, e.nom, e.commune, s.matiere
  ) t;
  return jsonb_build_object('ok', true, 'liste', r);
end $$;

revoke all on function public.enregistrer_envoi(int, uuid, text, text, text) from public, anon;
revoke all on function public.envoi_statut(int, uuid, text) from public, anon;
revoke all on function public.envois_a_faire(int) from public, anon;
grant execute on function public.enregistrer_envoi(int, uuid, text, text, text) to authenticated;
grant execute on function public.envoi_statut(int, uuid, text) to authenticated;
grant execute on function public.envois_a_faire(int) to authenticated;
