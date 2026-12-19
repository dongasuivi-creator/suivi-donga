-- ============================================================
-- AJOUT 42 — Contenus notionnels des devoirs (propositions des enseignants + synthèse de l'AE)
-- À coller dans SQL Editor puis Run. Peut être relancé sans danger. Ne modifie aucune donnée existante.
-- Périodes : S1D1, S1D2, S2D1, S2D2 (semestre 1 ou 2, devoir 1 ou 2)
-- ============================================================
create table if not exists public.devoirs_propositions (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  periode text not null check (periode in ('S1D1','S1D2','S2D1','S2D2')),
  enseignant_id uuid not null references public.enseignants(id) on delete cascade,
  classe_code text not null,
  notions jsonb not null default '[]'::jsonb,
  libre text,
  maj_le timestamptz not null default now(),
  unique (periode, enseignant_id, classe_code)
);
create table if not exists public.devoirs_syntheses (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  periode text not null check (periode in ('S1D1','S1D2','S2D1','S2D2')),
  classe_code text not null,
  notions jsonb not null default '[]'::jsonb,
  consigne text,
  publie_par text,
  publie_le timestamptz not null default now(),
  unique (etablissement_id, matiere, periode, classe_code)
);
alter table public.devoirs_propositions enable row level security;
alter table public.devoirs_syntheses enable row level security;
-- aucun accès direct : tout passe par les fonctions ci-dessous

-- Qui peut lire les synthèses d'un collège : équipe du collège, Direction, IC / CP / Inspecteurs (selon leur ordre)
create or replace function public._dv_voir(p_etab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public._est_equipe(p_etab)
      or ((public.est_direction() or exists (select 1 from public.encadreurs x where lower(x.email) = public.email_courant()))
          and public.ordre_ok(p_etab))
$$;
revoke execute on function public._dv_voir(uuid) from public, anon, authenticated;

create or replace function public._dv_ae(p_etab uuid, p_matiere text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_direction() or exists (select 1 from public.affectations a
          where lower(a.email) = public.email_courant() and a.etablissement_id = p_etab and a.matiere = p_matiere)
$$;
revoke execute on function public._dv_ae(uuid, text) from public, anon, authenticated;

-- ENSEIGNANT : lire ses propositions + les synthèses publiées de sa discipline
create or replace function public.dv_enseignant(p_whatsapp text, p_code text, p_periode text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; e record; m jsonb; s jsonb;
begin
  v_id := public._verifier_enseignant(p_whatsapp, p_code);
  if v_id is null then return jsonb_build_object('ok', false, 'message', 'Identifiants invalides'); end if;
  select * into e from public.enseignants where id = v_id;
  select coalesce(jsonb_agg(jsonb_build_object('classe_code', classe_code, 'notions', notions, 'libre', libre)), '[]'::jsonb)
    into m from public.devoirs_propositions where enseignant_id = v_id and periode = p_periode;
  select coalesce(jsonb_agg(jsonb_build_object('classe_code', classe_code, 'notions', notions, 'consigne', consigne, 'publie_le', publie_le)), '[]'::jsonb)
    into s from public.devoirs_syntheses
   where etablissement_id = e.etablissement_id and matiere = e.matiere and periode = p_periode;
  return jsonb_build_object('ok', true, 'mes', m, 'synth', s);
end $$;

-- ENSEIGNANT : proposer (liste vide + texte vide = retirer la proposition)
create or replace function public.dv_proposer(p_whatsapp text, p_code text, p_periode text, p_classe text, p_notions jsonb, p_libre text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; e record;
begin
  v_id := public._verifier_enseignant(p_whatsapp, p_code);
  if v_id is null then return jsonb_build_object('ok', false, 'message', 'Identifiants invalides'); end if;
  if p_periode not in ('S1D1','S1D2','S2D1','S2D2') then return jsonb_build_object('ok', false, 'message', 'Période invalide'); end if;
  select * into e from public.enseignants where id = v_id;
  if jsonb_typeof(coalesce(p_notions,'[]'::jsonb)) <> 'array' then return jsonb_build_object('ok', false, 'message', 'Format invalide'); end if;
  if jsonb_array_length(coalesce(p_notions,'[]'::jsonb)) = 0 and coalesce(btrim(p_libre),'') = '' then
    delete from public.devoirs_propositions where enseignant_id = v_id and periode = p_periode and classe_code = p_classe;
    return jsonb_build_object('ok', true, 'retire', true);
  end if;
  insert into public.devoirs_propositions (etablissement_id, matiere, periode, enseignant_id, classe_code, notions, libre)
  values (e.etablissement_id, e.matiere, p_periode, v_id, p_classe, coalesce(p_notions,'[]'::jsonb), nullif(btrim(p_libre),''))
  on conflict (periode, enseignant_id, classe_code)
  do update set notions = excluded.notions, libre = excluded.libre, maj_le = now();
  return jsonb_build_object('ok', true);
end $$;

-- AE : propositions des enseignants + synthèse publiée, pour sa discipline
create or replace function public.dv_ae(p_etab uuid, p_matiere text, p_periode text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pr jsonb; sy jsonb;
begin
  if not (public._dv_ae(p_etab, p_matiere) or public._dv_voir(p_etab)) then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('enseignant_id', d.enseignant_id, 'nom', en.nom, 'classe_code', d.classe_code,
         'notions', d.notions, 'libre', d.libre, 'maj_le', d.maj_le) order by en.nom), '[]'::jsonb) into pr
    from public.devoirs_propositions d join public.enseignants en on en.id = d.enseignant_id
   where d.etablissement_id = p_etab and d.matiere = p_matiere and d.periode = p_periode;
  select coalesce(jsonb_agg(jsonb_build_object('classe_code', classe_code, 'notions', notions, 'consigne', consigne, 'publie_le', publie_le)), '[]'::jsonb) into sy
    from public.devoirs_syntheses where etablissement_id = p_etab and matiere = p_matiere and periode = p_periode;
  return jsonb_build_object('ok', true, 'props', pr, 'synth', sy);
end $$;

-- AE : publier la synthèse d'un niveau (liste vide = retirer la publication)
create or replace function public.dv_publier(p_etab uuid, p_matiere text, p_periode text, p_classe text, p_notions jsonb, p_consigne text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._dv_ae(p_etab, p_matiere) then raise exception 'Réservé à l''animateur de la discipline'; end if;
  if p_periode not in ('S1D1','S1D2','S2D1','S2D2') then raise exception 'Période invalide'; end if;
  if jsonb_typeof(coalesce(p_notions,'[]'::jsonb)) <> 'array' then raise exception 'Format invalide'; end if;
  if jsonb_array_length(coalesce(p_notions,'[]'::jsonb)) = 0 then
    delete from public.devoirs_syntheses where etablissement_id = p_etab and matiere = p_matiere and periode = p_periode and classe_code = p_classe;
    return jsonb_build_object('ok', true, 'retire', true);
  end if;
  insert into public.devoirs_syntheses (etablissement_id, matiere, periode, classe_code, notions, consigne, publie_par)
  values (p_etab, p_matiere, p_periode, p_classe, p_notions, nullif(btrim(p_consigne),''), public.email_courant())
  on conflict (etablissement_id, matiere, periode, classe_code)
  do update set notions = excluded.notions, consigne = excluded.consigne, publie_par = excluded.publie_par, publie_le = now();
  return jsonb_build_object('ok', true);
end $$;

-- ÉQUIPE DU COLLÈGE, Direction, IC / CP / Inspecteurs : lire les synthèses publiées
create or replace function public.dv_lecture(p_periode text, p_etab uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('etablissement_id', e.id, 'etablissement', e.nom, 'commune', e.commune,
         'matiere', s.matiere, 'classe_code', s.classe_code, 'notions', s.notions, 'consigne', s.consigne, 'publie_le', s.publie_le)
         order by e.nom, s.matiere, s.classe_code), '[]'::jsonb) into r
    from public.devoirs_syntheses s join public.etablissements e on e.id = s.etablissement_id
   where s.periode = p_periode and (p_etab is null or e.id = p_etab) and public._dv_voir(e.id);
  return jsonb_build_object('ok', true, 'liste', r);
end $$;

revoke all on function public.dv_enseignant(text,text,text) from public;
revoke all on function public.dv_proposer(text,text,text,text,jsonb,text) from public;
revoke all on function public.dv_ae(uuid,text,text) from public, anon;
revoke all on function public.dv_publier(uuid,text,text,text,jsonb,text) from public, anon;
revoke all on function public.dv_lecture(text,uuid) from public, anon;
grant execute on function public.dv_enseignant(text,text,text) to anon, authenticated;
grant execute on function public.dv_proposer(text,text,text,text,jsonb,text) to anon, authenticated;
grant execute on function public.dv_ae(uuid,text,text) to authenticated;
grant execute on function public.dv_publier(uuid,text,text,text,jsonb,text) to authenticated;
grant execute on function public.dv_lecture(text,uuid) to authenticated;
