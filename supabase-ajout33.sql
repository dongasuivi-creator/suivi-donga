-- ============================================================
-- AJOUT 33 — Pilotage par commune, journal des modifications, sauvegardes automatiques,
--            classes des enseignants visibles par le Censeur
-- Sans risque : peut être exécuté plusieurs fois. Ne supprime aucune donnée existante.
-- Prérequis : ajouts 29 et 30 déjà exécutés.
-- ============================================================

-- ---------- 0. Les classes des enseignants sont aussi visibles par le Censeur du collège
drop policy if exists cle_lecture on public.classes_enseignant;
create policy cle_lecture on public.classes_enseignant for select to authenticated
  using (public.est_direction() or public.est_ae(etablissement_id, matiere)
         or public.est_directeur(etablissement_id) or public.est_censeur(etablissement_id));

-- ---------- 1. Pilotage : situation de chaque collège pour une semaine
create or replace function public.pilotage_colleges(p_semaine int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.est_direction() or exists (select 1 from public.encadreurs e where lower(e.email) = public.email_courant())) then
    raise exception 'Accès refusé';
  end if;
  select coalesce(jsonb_agg(x order by x->>'commune', x->>'etablissement'), '[]'::jsonb) into r
  from (
    select jsonb_build_object(
      'etablissement', e.nom,
      'commune', coalesce(nullif(trim(e.commune),''), 'Non renseignée'),
      'nb_ae',  (select count(*) from public.affectations a where a.etablissement_id = e.id),
      'nb_dir', (select count(*) from public.censeurs c where c.etablissement_id = e.id),
      'nb_ens', (select count(*) from public.enseignants n where n.etablissement_id = e.id and n.actif),
      'nb_ens_envoye', (select count(distinct s.enseignant_id) from public.soumissions s
                         where s.etablissement_id = e.id and s.semaine = p_semaine and s.statut <> 'rejete'),
      'nb_points', (select count(*) from public.soumissions s where s.etablissement_id = e.id and s.semaine = p_semaine and s.statut <> 'rejete'),
      'nb_valides', (select count(*) from public.soumissions s where s.etablissement_id = e.id and s.semaine = p_semaine and s.statut = 'valide'),
      'nb_attente', (select count(*) from public.soumissions s where s.etablissement_id = e.id and s.semaine = p_semaine and s.statut = 'en_attente')
    ) as x
    from public.etablissements e
    where public.ordre_ok(e.id)
  ) t;
  return jsonb_build_object('ok', true, 'liste', r);
end $$;
revoke all on function public.pilotage_colleges(int) from public, anon;
grant execute on function public.pilotage_colleges(int) to authenticated;

-- ---------- 2. Journal des modifications (qui a envoyé, corrigé, validé, supprimé)
create table if not exists public.journal_modifs (
  id bigserial primary key,
  quand timestamptz not null default now(),
  auteur text not null,
  action text not null,
  detail text not null default '',
  etablissement_id uuid references public.etablissements(id) on delete cascade,
  matiere text,
  semaine int,
  enseignant text,
  classe text
);
create index if not exists journal_etab_idx on public.journal_modifs (etablissement_id, matiere, quand desc);
alter table public.journal_modifs enable row level security;
drop policy if exists jr_lecture on public.journal_modifs;
create policy jr_lecture on public.journal_modifs for select to authenticated
  using (public.est_direction() or public.est_ae(etablissement_id, matiere)
         or public.est_directeur(etablissement_id) or public.est_censeur(etablissement_id));
drop policy if exists ordre_cloison on public.journal_modifs;
create policy ordre_cloison on public.journal_modifs as restrictive for all to authenticated
  using (etablissement_id is null or public.ordre_ok(etablissement_id)) with check (etablissement_id is null or public.ordre_ok(etablissement_id));
revoke all on public.journal_modifs from anon, authenticated;
grant select on public.journal_modifs to authenticated;

create or replace function public.journal_soumission() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_aut text := coalesce(nullif(public.email_courant(),''), 'Enseignant'); n_ens text; v_cls text; v_row public.soumissions;
begin
  v_row := case when tg_op = 'DELETE' then old else new end;
  select nom into n_ens from public.enseignants where id = v_row.enseignant_id;
  v_cls := coalesce(v_row.classe_formulaire,'') || case when coalesce(v_row.division,'') <> '' then ' ' || v_row.division else '' end;
  if tg_op = 'INSERT' then
    insert into public.journal_modifs(auteur, action, detail, etablissement_id, matiere, semaine, enseignant, classe)
    values (case when new.saisi_par = 'ae' then v_aut else 'Enseignant' end,
            case when new.saisi_par = 'ae' then 'Saisie par l''AE' else 'Envoi' end,
            'Réalisé ' || coalesce(new.taux_realise::text,'?') || ' % / prévu ' || coalesce(new.taux_prevu::text,'?') || ' %',
            new.etablissement_id, new.matiere, new.semaine, n_ens, v_cls);
  elsif tg_op = 'UPDATE' then
    if new.statut is distinct from old.statut then
      insert into public.journal_modifs(auteur, action, detail, etablissement_id, matiere, semaine, enseignant, classe)
      values (v_aut, case new.statut when 'valide' then 'Validation' when 'rejete' then 'Rejet' else 'Remise à valider' end,
              old.statut || ' → ' || new.statut, new.etablissement_id, new.matiere, new.semaine, n_ens, v_cls);
    end if;
    if new.taux_realise is distinct from old.taux_realise or new.taux_prevu is distinct from old.taux_prevu or new.motif is distinct from old.motif then
      insert into public.journal_modifs(auteur, action, detail, etablissement_id, matiere, semaine, enseignant, classe)
      values (v_aut, case when v_aut = 'Enseignant' then 'Renvoi' else 'Correction' end,
              'Réalisé ' || coalesce(old.taux_realise::text,'?') || ' → ' || coalesce(new.taux_realise::text,'?') || ' %',
              new.etablissement_id, new.matiere, new.semaine, n_ens, v_cls);
    end if;
  else
    insert into public.journal_modifs(auteur, action, detail, etablissement_id, matiere, semaine, enseignant, classe)
    values (v_aut, 'Suppression', 'Point supprimé', old.etablissement_id, old.matiere, old.semaine, n_ens, v_cls);
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists journal_soumission on public.soumissions;
create trigger journal_soumission after insert or update or delete on public.soumissions
  for each row execute function public.journal_soumission();

-- ---------- 3. Sauvegardes automatiques (une par semaine, les 6 dernières sont gardées)
create table if not exists public.sauvegardes_auto (
  id bigserial primary key,
  cree_le timestamptz not null default now(),
  resume jsonb not null default '{}'::jsonb,
  contenu jsonb not null
);
alter table public.sauvegardes_auto enable row level security;
revoke all on public.sauvegardes_auto from anon, authenticated;

create or replace function public.faire_sauvegarde_auto() returns bigint
language plpgsql security definer set search_path = public as $$
declare t text; v_c jsonb := '{}'::jsonb; v_r jsonb := '{}'::jsonb; v_j jsonb; v_id bigint;
begin
  foreach t in array array['etablissements','direction_users','affectations','enseignants','soumissions','censeurs',
                           'encadreurs','classes_enseignant','stats_evaluations','notations_enseignants','demandes_ae','communiques'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''code_hash'' - ''code''), ''[]''::jsonb) from public.%I x', t) into v_j;
      v_c := v_c || jsonb_build_object(t, v_j);
      v_r := v_r || jsonb_build_object(t, jsonb_array_length(v_j));
    end if;
  end loop;
  insert into public.sauvegardes_auto(resume, contenu) values (v_r, v_c) returning id into v_id;
  delete from public.sauvegardes_auto where id not in (select id from public.sauvegardes_auto order by cree_le desc limit 6);
  return v_id;
end $$;
revoke all on function public.faire_sauvegarde_auto() from public, anon, authenticated;

create or replace function public.lister_sauvegardes_auto() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.est_direction() and coalesce(public.ordre_utilisateur(),'TOUS') = 'TOUS') then raise exception 'Accès refusé'; end if;
  return jsonb_build_object('ok', true, 'liste', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'cree_le', cree_le, 'resume', resume) order by cree_le desc) from public.sauvegardes_auto), '[]'::jsonb));
end $$;
create or replace function public.lire_sauvegarde_auto(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.est_direction() and coalesce(public.ordre_utilisateur(),'TOUS') = 'TOUS') then raise exception 'Accès refusé'; end if;
  select contenu into r from public.sauvegardes_auto where id = p_id;
  return jsonb_build_object('ok', r is not null, 'contenu', r);
end $$;
create or replace function public.sauvegarde_auto_maintenant() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.est_direction() and coalesce(public.ordre_utilisateur(),'TOUS') = 'TOUS') then raise exception 'Accès refusé'; end if;
  return jsonb_build_object('ok', true, 'id', public.faire_sauvegarde_auto());
end $$;
revoke all on function public.lister_sauvegardes_auto() from public, anon;
revoke all on function public.lire_sauvegarde_auto(bigint) from public, anon;
revoke all on function public.sauvegarde_auto_maintenant() from public, anon;
grant execute on function public.lister_sauvegardes_auto() to authenticated;
grant execute on function public.lire_sauvegarde_auto(bigint) to authenticated;
grant execute on function public.sauvegarde_auto_maintenant() to authenticated;

-- Planification : tous les vendredis à 3 h (heure du Bénin = 2 h UTC). Si l'extension pg_cron n'est pas disponible,
-- un message l'indique et le bouton « Sauvegarder maintenant » reste utilisable.
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron indisponible : active-le dans Supabase (Database > Extensions) puis relance ce script.';
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('sauvegarde-hebdo-donga');
    exception when others then null; end;
    perform cron.schedule('sauvegarde-hebdo-donga', '0 2 * * 5', 'select public.faire_sauvegarde_auto()');
  end if;
end $$;
