-- ============================================================
-- AJOUT 43 — Rapport semestriel de l'animateur d'établissement (AE)
-- À coller dans SQL Editor puis Run. Peut être relancé sans danger. Ne modifie aucune donnée existante.
-- À exécuter APRÈS l'ajout 42 (utilise _dv_ae et _dv_voir).
-- ============================================================
create table if not exists public.besoins_enseignants (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  semestre int not null check (semestre in (1,2)),
  enseignant_id uuid not null references public.enseignants(id) on delete cascade,
  besoins text,
  difficultes text,
  maj_le timestamptz not null default now(),
  unique (semestre, enseignant_id)
);
create table if not exists public.rapports_ae (
  id uuid primary key default gen_random_uuid(),
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  semestre int not null check (semestre in (1,2)),
  aph jsonb not null default '[]'::jsonb,
  apz jsonb not null default '[]'::jsonb,
  visites jsonb not null default '[]'::jsonb,
  difficultes text,
  besoins text,
  auto jsonb not null default '{}'::jsonb,
  statut text not null default 'brouillon' check (statut in ('brouillon','publie')),
  auteur text,
  maj_le timestamptz not null default now(),
  publie_le timestamptz,
  unique (etablissement_id, matiere, semestre)
);
alter table public.besoins_enseignants enable row level security;
alter table public.rapports_ae enable row level security;
-- aucun accès direct : tout passe par les fonctions ci-dessous

-- ENSEIGNANT : lire / enregistrer ses besoins et difficultés du semestre
create or replace function public.bs_enseignant(p_whatsapp text, p_code text, p_semestre int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; r record;
begin
  v_id := public._verifier_enseignant(p_whatsapp, p_code);
  if v_id is null then return jsonb_build_object('ok', false, 'message', 'Identifiants invalides'); end if;
  select * into r from public.besoins_enseignants where enseignant_id = v_id and semestre = p_semestre;
  return jsonb_build_object('ok', true, 'besoins', r.besoins, 'difficultes', r.difficultes);
end $$;

create or replace function public.bs_ecrire(p_whatsapp text, p_code text, p_semestre int, p_besoins text, p_difficultes text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; e record;
begin
  v_id := public._verifier_enseignant(p_whatsapp, p_code);
  if v_id is null then return jsonb_build_object('ok', false, 'message', 'Identifiants invalides'); end if;
  if p_semestre not in (1,2) then return jsonb_build_object('ok', false, 'message', 'Semestre invalide'); end if;
  select * into e from public.enseignants where id = v_id;
  insert into public.besoins_enseignants (etablissement_id, matiere, semestre, enseignant_id, besoins, difficultes)
  values (e.etablissement_id, e.matiere, p_semestre, v_id, nullif(btrim(p_besoins),''), nullif(btrim(p_difficultes),''))
  on conflict (semestre, enseignant_id)
  do update set besoins = excluded.besoins, difficultes = excluded.difficultes, maj_le = now();
  return jsonb_build_object('ok', true);
end $$;

-- AE : lire son rapport + les besoins/difficultés saisis par les enseignants de sa discipline
create or replace function public.rap_ae(p_etab uuid, p_matiere text, p_semestre int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rp jsonb; bs jsonb;
begin
  if not public._dv_ae(p_etab, p_matiere) then raise exception 'Accès refusé'; end if;
  select to_jsonb(x) into rp from (select aph, apz, visites, difficultes, besoins, auto, statut, maj_le, publie_le
     from public.rapports_ae where etablissement_id = p_etab and matiere = p_matiere and semestre = p_semestre) x;
  select coalesce(jsonb_agg(jsonb_build_object('nom', en.nom, 'besoins', b.besoins, 'difficultes', b.difficultes) order by en.nom), '[]'::jsonb) into bs
    from public.besoins_enseignants b join public.enseignants en on en.id = b.enseignant_id
   where b.etablissement_id = p_etab and b.matiere = p_matiere and b.semestre = p_semestre;
  return jsonb_build_object('ok', true, 'rapport', rp, 'enseignants', bs);
end $$;

-- AE : enregistrer (brouillon) ou publier le rapport
create or replace function public.rap_sauver(p_etab uuid, p_matiere text, p_semestre int, p_aph jsonb, p_apz jsonb, p_visites jsonb,
  p_difficultes text, p_besoins text, p_auto jsonb, p_publier boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._dv_ae(p_etab, p_matiere) then raise exception 'Réservé à l''animateur de la discipline'; end if;
  if p_semestre not in (1,2) then raise exception 'Semestre invalide'; end if;
  if jsonb_typeof(coalesce(p_aph,'[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_apz,'[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_visites,'[]'::jsonb)) <> 'array' then raise exception 'Format invalide'; end if;
  insert into public.rapports_ae (etablissement_id, matiere, semestre, aph, apz, visites, difficultes, besoins, auto, statut, auteur, publie_le)
  values (p_etab, p_matiere, p_semestre, coalesce(p_aph,'[]'::jsonb), coalesce(p_apz,'[]'::jsonb), coalesce(p_visites,'[]'::jsonb),
          nullif(btrim(p_difficultes),''), nullif(btrim(p_besoins),''), coalesce(p_auto,'{}'::jsonb),
          case when p_publier then 'publie' else 'brouillon' end, public.email_courant(), case when p_publier then now() end)
  on conflict (etablissement_id, matiere, semestre)
  do update set aph = excluded.aph, apz = excluded.apz, visites = excluded.visites, difficultes = excluded.difficultes,
     besoins = excluded.besoins, auto = excluded.auto, statut = excluded.statut, auteur = excluded.auteur, maj_le = now(),
     publie_le = case when p_publier then now() else null end;
  return jsonb_build_object('ok', true, 'statut', case when p_publier then 'publie' else 'brouillon' end);
end $$;

-- ÉQUIPE DU COLLÈGE, Direction, IC / CP / Inspecteurs : lire les rapports publiés
create or replace function public.rap_lecture(p_semestre int, p_etab uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('etablissement_id', e.id, 'etablissement', e.nom, 'commune', e.commune, 'matiere', x.matiere,
         'aph', x.aph, 'apz', x.apz, 'visites', x.visites, 'difficultes', x.difficultes, 'besoins', x.besoins, 'auto', x.auto,
         'publie_le', x.publie_le) order by e.nom, x.matiere), '[]'::jsonb) into r
    from public.rapports_ae x join public.etablissements e on e.id = x.etablissement_id
   where x.semestre = p_semestre and x.statut = 'publie' and (p_etab is null or e.id = p_etab) and public._dv_voir(e.id);
  return jsonb_build_object('ok', true, 'liste', r);
end $$;

revoke all on function public.bs_enseignant(text,text,int) from public;
revoke all on function public.bs_ecrire(text,text,int,text,text) from public;
revoke all on function public.rap_ae(uuid,text,int) from public, anon;
revoke all on function public.rap_sauver(uuid,text,int,jsonb,jsonb,jsonb,text,text,jsonb,boolean) from public, anon;
revoke all on function public.rap_lecture(int,uuid) from public, anon;
grant execute on function public.bs_enseignant(text,text,int) to anon, authenticated;
grant execute on function public.bs_ecrire(text,text,int,text,text) to anon, authenticated;
grant execute on function public.rap_ae(uuid,text,int) to authenticated;
grant execute on function public.rap_sauver(uuid,text,int,jsonb,jsonb,jsonb,text,text,jsonb,boolean) to authenticated;
grant execute on function public.rap_lecture(int,uuid) to authenticated;
