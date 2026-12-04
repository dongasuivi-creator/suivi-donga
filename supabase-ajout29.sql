-- =====================================================================
-- AJOUT 29 : séparation ENSEIGNEMENT GÉNÉRAL / ENSEIGNEMENT TECHNIQUE
-- (deux ministères : chaque espace de connexion ne voit que ses établissements)
--
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor > Run.
-- Sans danger si exécuté deux fois. Faites d'abord une sauvegarde complète.
--
-- Règles :
--  * chaque établissement est « GENERAL » ou « TECHNIQUE » ;
--  * chaque administrateur (Direction) est « TOUS » (voit tout), « GENERAL » ou « TECHNIQUE » ;
--  * chaque encadreur (IC, CP, inspecteur) est « GENERAL » ou « TECHNIQUE » ;
--  * un compte « GENERAL » ou « TECHNIQUE » ne voit et ne modifie que son enseignement ;
--  * les AE, censeurs, directeurs et enseignants ne sont pas concernés (ils dépendent déjà de leur collège).
-- Situation de départ : tous les administrateurs actuels restent « TOUS » (rien ne change pour eux),
-- tous les encadreurs actuels passent en « GENERAL », LTP et LTA Djougou sont « TECHNIQUE ».
-- =====================================================================

-- ---------- 1. Colonnes ----------
alter table public.etablissements add column if not exists ordre text;
update public.etablissements set ordre = case when nom ~* '^(LT[A-Z]?|LYC[EÉ]E?)[ -]' then 'TECHNIQUE' else 'GENERAL' end
 where ordre is null;
alter table public.etablissements alter column ordre set not null;
alter table public.etablissements drop constraint if exists etab_ordre_chk;
alter table public.etablissements add constraint etab_ordre_chk check (ordre in ('GENERAL','TECHNIQUE'));

alter table public.direction_users add column if not exists ordre text not null default 'TOUS';
alter table public.direction_users drop constraint if exists dir_ordre_chk;
alter table public.direction_users add constraint dir_ordre_chk check (ordre in ('TOUS','GENERAL','TECHNIQUE'));

alter table public.encadreurs add column if not exists ordre text not null default 'GENERAL';
alter table public.encadreurs drop constraint if exists enc_ordre_chk;
alter table public.encadreurs add constraint enc_ordre_chk check (ordre in ('TOUS','GENERAL','TECHNIQUE'));

alter table public.base_enseignants add column if not exists ordre text;
update public.base_enseignants set ordre = case when college ~* '^(LT[A-Z]?|LYC[EÉ]E?)[ -]' then 'TECHNIQUE' else 'GENERAL' end
 where ordre is null;


-- ---------- 1b. Disciplines de l'enseignement technique : STI, STA, STT ----------
alter table public.affectations drop constraint if exists affectations_matiere_ok;
alter table public.affectations add constraint affectations_matiere_ok check (matiere in
  ('MATHS','PCT','SVT','ESPAGNOL','ANGLAIS','ALLEMAND','FRANCAIS','HG','PHILO','EPS','ECONOMIE','STI','STA','STT'));
alter table public.encadreurs drop constraint if exists encadreurs_matiere_check;
alter table public.encadreurs add constraint encadreurs_matiere_check check (matiere in
  ('MATHS','PCT','SVT','ESPAGNOL','ANGLAIS','ALLEMAND','FRANCAIS','HG','PHILO','EPS','ECONOMIE','STI','STA','STT'));

create or replace function public.code_discipline(p text) returns text
language sql immutable as $$
  select case
    when u in ('MATHS','MATH','MATHEMATIQUES','MATHEMATIQUE') then 'MATHS'
    when u in ('PCT','PHYSIQUE','PHYSIQUE-CHIMIE','PHYSIQUE CHIMIE','PHYSIQUE-CHIMIE-TECHNOLOGIE','PHYSIQUE CHIMIE TECHNOLOGIE') then 'PCT'
    when u in ('SVT','SCIENCES DE LA VIE ET DE LA TERRE','BIOLOGIE') then 'SVT'
    when u in ('ESPAGNOL','ESP') then 'ESPAGNOL'
    when u in ('ANGLAIS','ANG') then 'ANGLAIS'
    when u in ('ALLEMAND','ALL') then 'ALLEMAND'
    when u in ('FRANCAIS','FR','LETTRES') then 'FRANCAIS'
    when u in ('HG','HISTOIRE-GEOGRAPHIE','HISTOIRE GEOGRAPHIE','HISTOIRE-GEO','HIST-GEO','HIST GEO','HISTOIRE GEO') then 'HG'
    when u in ('PHILO','PHILOSOPHIE') then 'PHILO'
    when u in ('EPS','SPORT','EDUCATION PHYSIQUE ET SPORTIVE') then 'EPS'
    when u in ('ECONOMIE','ECO','ECONOMIE GENERALE','ECONOMIE FAMILIALE','SCIENCES ECONOMIQUES') then 'ECONOMIE'
    when u = 'STI' then 'STI'
    when u = 'STA' then 'STA'
    when u = 'STT' then 'STT'
    else null end
  from (select upper(translate(trim(coalesce(p,'')),
        'ÉÈÊËéèêëÀÂàâÎÏîïÔôÛÙûùÇç', 'EEEEeeeeAAaaIIiiOoUUuuCc')) as u) s
$$;

-- ---------- 2. Fonctions de cloisonnement ----------
create or replace function public.ordre_de_nom(p_nom text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select e.ordre from public.etablissements e where lower(e.nom) = lower(trim(coalesce(p_nom,''))) limit 1),
                  case when trim(coalesce(p_nom,'')) ~* '^(LT[A-Z]?|LYC[EÉ]E?)[ -]' then 'TECHNIQUE' else 'GENERAL' end)
$$;

-- Enseignement de la personne connectée : TOUS, GENERAL, TECHNIQUE, ou NULL (AE, censeur, enseignant)
create or replace function public.ordre_utilisateur() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select d.ordre from public.direction_users d where lower(d.email) = public.email_courant() limit 1),
    (select e.ordre from public.encadreurs e where lower(e.email) = public.email_courant() limit 1))
$$;

create or replace function public.ordre_ok_texte(p_ordre text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when public.ordre_utilisateur() is null or public.ordre_utilisateur() = 'TOUS' then true
              else coalesce(p_ordre,'') = public.ordre_utilisateur() end
$$;

create or replace function public.ordre_ok(p_etab uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case when public.ordre_utilisateur() is null or public.ordre_utilisateur() = 'TOUS' then true
              else exists (select 1 from public.etablissements e where e.id = p_etab and e.ordre = public.ordre_utilisateur()) end
$$;

grant execute on function public.ordre_de_nom(text), public.ordre_utilisateur(),
  public.ordre_ok_texte(text), public.ordre_ok(uuid) to authenticated;

-- Un nouvel établissement prend l'enseignement de celui qui le crée (ou se déduit du nom : LTP, LTA, Lycée…)
create or replace function public.etab_ordre_defaut() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := public.ordre_utilisateur();
begin
  if new.ordre is null then
    if v in ('GENERAL','TECHNIQUE') then new.ordre := v;
    else new.ordre := case when new.nom ~* '^(LT[A-Z]?|LYC[EÉ]E?)[ -]' then 'TECHNIQUE' else 'GENERAL' end; end if;
  end if;
  return new;
end $$;
drop trigger if exists etab_ordre_trg on public.etablissements;
create trigger etab_ordre_trg before insert on public.etablissements for each row execute function public.etab_ordre_defaut();
-- la colonne ne doit plus avoir de valeur par défaut fixe
alter table public.etablissements alter column ordre drop default;

-- Les deux lycées techniques de Djougou
insert into public.etablissements (nom, commune, ordre) values ('LTP DJOUGOU','Djougou','TECHNIQUE'), ('LTA DJOUGOU','Djougou','TECHNIQUE')
  on conflict (nom) do update set ordre = 'TECHNIQUE';

-- ---------- 3. Politiques « restrictives » : s'ajoutent aux règles existantes sans les remplacer ----------
do $$
declare t text;
begin
  foreach t in array array['affectations','enseignants','soumissions','censeurs','stats_evaluations','notations_enseignants','groupes_pedagogiques'] loop
    execute format('drop policy if exists ordre_cloison on public.%I', t);
    execute format('create policy ordre_cloison on public.%I as restrictive for all to authenticated using (public.ordre_ok(etablissement_id)) with check (public.ordre_ok(etablissement_id))', t);
  end loop;
end $$;

drop policy if exists ordre_cloison on public.groupes_discipline;
create policy ordre_cloison on public.groupes_discipline as restrictive for all to authenticated
  using (etablissement_id is null or public.ordre_ok(etablissement_id))
  with check (etablissement_id is null or public.ordre_ok(etablissement_id));

drop policy if exists ordre_cloison on public.etablissements;
create policy ordre_cloison on public.etablissements as restrictive for all to authenticated
  using (public.ordre_ok(id)) with check (public.ordre_ok(id));

drop policy if exists ordre_cloison on public.demandes_ae;
create policy ordre_cloison on public.demandes_ae as restrictive for all to authenticated
  using (public.ordre_ok_texte(public.ordre_de_nom(etablissement)))
  with check (public.ordre_ok_texte(public.ordre_de_nom(etablissement)));

-- ---------- 4. Fonctions d'administration ----------
create or replace function public.ajouter_aes(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; v_etab uuid; v_mail text; v_mat text; v_nom_etab text; v_tel text; v_com text;
        n int := 0; k int := 0; rejets jsonb := '[]'::jsonb; nouveaux jsonb := '[]'::jsonb;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 600 then
    return jsonb_build_object('ok', false, 'message', 'Liste invalide (600 lignes maximum)'); end if;
  for l in select * from jsonb_array_elements(p_lignes) loop
    k := k + 1;
    v_mail := lower(trim(coalesce(l->>'email','')));
    v_nom_etab := left(regexp_replace(trim(coalesce(l->>'etablissement','')), '\s+', ' ', 'g'), 80);
    v_mat := public.code_discipline(l->>'matiere');
    v_tel := left(regexp_replace(coalesce(l->>'whatsapp',''), '\D', '', 'g'), 15);
    v_com := public.code_commune(l->>'commune');
    if v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'e-mail invalide'); continue; end if;
    if length(v_nom_etab) < 3 then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'collège manquant'); continue; end if;
    if v_mat is null then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'discipline non reconnue : ' || coalesce(l->>'matiere','')); continue; end if;
    if length(trim(coalesce(l->>'commune',''))) > 0 and v_com is null then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'commune non reconnue : ' || (l->>'commune')); continue; end if;
    select id into v_etab from public.etablissements where lower(nom) = lower(v_nom_etab) limit 1;
    if v_etab is not null and not public.ordre_ok(v_etab) then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'établissement de l''autre enseignement : ' || v_nom_etab); continue; end if;
    if v_etab is null then
      insert into public.etablissements (nom, commune) values (v_nom_etab, v_com) returning id into v_etab;
      nouveaux := nouveaux || to_jsonb(v_nom_etab);
    elsif v_com is not null then
      update public.etablissements set commune = v_com where id = v_etab and commune is distinct from v_com;
    end if;
    insert into public.affectations (email, nom, etablissement_id, matiere, whatsapp)
      values (v_mail, left(trim(coalesce(l->>'nom','')),80), v_etab, v_mat, nullif(v_tel,''))
      on conflict (email, etablissement_id, matiere) do update
        set nom = coalesce(nullif(excluded.nom,''), public.affectations.nom),
            whatsapp = coalesce(excluded.whatsapp, public.affectations.whatsapp);
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'rejets', rejets, 'nouveaux', nouveaux);
end $$;

create or replace function public.ajouter_censeurs(p_lignes jsonb, p_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; v_etab uuid; v_mail text; v_tel text; n int := 0; refus int := 0;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  if p_role not in ('CENSEUR','DIRECTEUR') then
    return jsonb_build_object('ok', false, 'message', 'Rôle invalide'); end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 200 then
    return jsonb_build_object('ok', false, 'message', 'Liste invalide (200 lignes maximum)'); end if;
  for l in select * from jsonb_array_elements(p_lignes) loop
    v_mail := lower(trim(coalesce(l->>'email','')));
    v_tel := left(regexp_replace(coalesce(l->>'whatsapp',''), '\D', '', 'g'), 15);
    if v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(trim(coalesce(l->>'etablissement',''))) < 3 then continue; end if;
    insert into public.etablissements (nom, commune) values (left(trim(l->>'etablissement'),80), null)
      on conflict (nom) do nothing;
    select id into v_etab from public.etablissements where nom = left(trim(l->>'etablissement'),80);
    if v_etab is null or not public.ordre_ok(v_etab) then refus := refus + 1; continue; end if;
    insert into public.censeurs (email, nom, etablissement_id, whatsapp, role)
      values (v_mail, left(trim(coalesce(l->>'nom','')),80), v_etab, nullif(v_tel,''), p_role)
      on conflict (email, etablissement_id) do update
        set nom = excluded.nom, role = excluded.role,
            whatsapp = coalesce(excluded.whatsapp, public.censeurs.whatsapp);
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'refuses', refus);
end $$;

create or replace function public.ajouter_censeurs(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return public.ajouter_censeurs(p_lignes, 'CENSEUR');
end $$;

create or replace function public.ajouter_encadreurs(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; k int := 0; n int := 0; v_mail text; v_role text; v_mat text; v_com text; v_ord text; v_u text;
        rejets jsonb := '[]'::jsonb;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 300 then
    return jsonb_build_object('ok', false, 'message', 'Liste invalide (300 lignes maximum)'); end if;
  v_u := public.ordre_utilisateur();
  for l in select * from jsonb_array_elements(p_lignes) loop
    k := k + 1;
    v_mail := lower(trim(coalesce(l->>'email','')));
    v_role := public.code_role_encadreur(l->>'role');
    v_mat := public.code_discipline(l->>'matiere');
    v_com := public.code_commune(l->>'commune');
    v_ord := upper(trim(coalesce(l->>'ordre','')));
    if v_ord not in ('GENERAL','TECHNIQUE') then v_ord := null; end if;
    if v_u in ('GENERAL','TECHNIQUE') then v_ord := v_u; elsif v_ord is null then v_ord := 'GENERAL'; end if;
    if v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'e-mail invalide'); continue; end if;
    if v_role is null then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'rôle non reconnu : ' || coalesce(l->>'role','')); continue; end if;
    if v_role <> 'IPD' and v_mat is null then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'discipline non reconnue : ' || coalesce(l->>'matiere','')); continue; end if;
    if v_role = 'CP' and v_com is null then
      rejets := rejets || jsonb_build_object('ligne', k, 'motif',
        case when length(trim(coalesce(l->>'commune',''))) = 0 then 'commune manquante (obligatoire pour un CP)'
             else 'commune non reconnue : ' || (l->>'commune') end); continue; end if;
    if v_role = 'IPD' then v_mat := null; v_com := null; end if;
    if v_role = 'INSPECTEUR' then v_com := null; end if;
    insert into public.encadreurs (email, nom, role, matiere, commune, ordre)
      values (v_mail, left(trim(coalesce(l->>'nom','')),80), v_role, v_mat, v_com, v_ord)
      on conflict (email) do update
        set nom = coalesce(nullif(excluded.nom,''), public.encadreurs.nom),
            role = excluded.role, matiere = excluded.matiere, commune = excluded.commune, ordre = excluded.ordre
        where public.ordre_ok_texte(public.encadreurs.ordre);
    if found then n := n + 1;
    else rejets := rejets || jsonb_build_object('ligne', k, 'motif', 'cette personne appartient à l''autre enseignement'); end if;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'rejets', rejets);
end $$;

create or replace function public.lister_encadreurs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'nom', nom, 'role', role,
           'matiere', matiere, 'commune', commune, 'ordre', ordre) order by ordre, role, matiere, commune, nom)
           from public.encadreurs where public.ordre_ok_texte(ordre)), '[]'::jsonb);
end $$;

create or replace function public.retirer_encadreur(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  delete from public.encadreurs where lower(email) = lower(trim(coalesce(p_email,''))) and public.ordre_ok_texte(ordre);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajouter_administrateurs(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; v_mail text; v_ord text; v_u text; n int := 0; refus int := 0;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) > 50 then
    return jsonb_build_object('ok', false, 'message', 'Liste invalide (50 lignes maximum)'); end if;
  v_u := public.ordre_utilisateur();
  for l in select * from jsonb_array_elements(p_lignes) loop
    v_mail := lower(trim(coalesce(l->>'email','')));
    v_ord := upper(trim(coalesce(l->>'ordre','')));
    if v_ord not in ('TOUS','GENERAL','TECHNIQUE') then v_ord := null; end if;
    if v_u in ('GENERAL','TECHNIQUE') then v_ord := v_u;           -- un administrateur d'un enseignement ne crée que dans le sien
    elsif v_u is null then v_ord := 'TOUS';                         -- (cas IC sans ligne direction : ne devrait pas arriver)
    elsif v_ord is null then v_ord := 'TOUS'; end if;
    if v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then refus := refus + 1; continue; end if;
    insert into public.direction_users (email, nom, ordre) values (v_mail, left(trim(coalesce(l->>'nom','')),80), v_ord)
      on conflict (email) do update
        set nom = coalesce(nullif(excluded.nom,''), public.direction_users.nom), ordre = excluded.ordre
        where public.ordre_ok_texte(public.direction_users.ordre);
    if found then n := n + 1; else refus := refus + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'refuses', refus);
end $$;

create or replace function public.lister_administrateurs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'nom', nom, 'ordre', ordre) order by email)
                   from public.direction_users where public.ordre_ok_texte(ordre)), '[]'::jsonb);
end $$;

create or replace function public.retirer_administrateur(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_mail text := lower(trim(coalesce(p_email,'')));
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  if v_mail = public.email_courant() then
    return jsonb_build_object('ok', false, 'message', 'Vous ne pouvez pas retirer votre propre accès'); end if;
  delete from public.direction_users where lower(email) = v_mail and public.ordre_ok_texte(ordre);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.traiter_demande(p_id uuid, p_accepter boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.demandes_ae; v_etab uuid;
begin
  if not public.est_direction() then raise exception 'Accès refusé'; end if;
  select * into d from public.demandes_ae where id = p_id and statut = 'en_attente';
  if d.id is null then return jsonb_build_object('ok', false, 'message', 'Demande introuvable'); end if;
  if not public.ordre_ok_texte(public.ordre_de_nom(d.etablissement)) then
    return jsonb_build_object('ok', false, 'message', 'Demande d''un établissement de l''autre enseignement'); end if;
  if p_accepter then
    insert into public.etablissements (nom, commune) values (d.etablissement, nullif(d.commune,''))
      on conflict (nom) do nothing;
    select id into v_etab from public.etablissements where nom = d.etablissement;
    insert into public.affectations (email, nom, etablissement_id, matiere)
      values (lower(d.email), d.nom, v_etab, d.matiere)
      on conflict (email, etablissement_id, matiere) do nothing;
    update public.demandes_ae set statut = 'acceptee' where id = p_id;
  else
    update public.demandes_ae set statut = 'refusee' where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 5. Contacts, annuaire ----------
create or replace function public.contacts_ae() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e record; r jsonb;
begin
  select * into e from public.encadreurs where lower(email) = public.email_courant();
  select coalesce(jsonb_agg(to_jsonb(x) order by x.etablissement, x.matiere, x.nom), '[]'::jsonb) into r from (
    select et.nom as etablissement, a.matiere, a.nom, a.email, a.whatsapp
    from public.affectations a
    join public.etablissements et on et.id = a.etablissement_id
    where public.ordre_ok(a.etablissement_id)
      and (public.est_direction()
       or public.est_censeur(a.etablissement_id)
       or (e.email is not null and (e.role = 'IPD'
            or (a.matiere = e.matiere and (e.commune is null or et.commune = e.commune)))))
  ) x;
  return r;
end $$;

create or replace function public.annuaire_personnel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public._annuaire_ok() then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.etablissement, x.nom), '[]'::jsonb) into r from (
    select 'ENSEIGNANT'::text as role, en.nom, b.prenoms, en.matiere, et.nom as etablissement, et.commune,
           en.matricule, en.whatsapp, coalesce(en.email, nullif(b.email,'')) as email,
           b.statut, b.diplome_acad, b.diplome_pro, b.en_classe, et.ordre
      from public.enseignants en
      join public.etablissements et on et.id = en.etablissement_id
      left join public.base_enseignants b on b.matricule = upper(regexp_replace(en.matricule,'[^A-Za-z0-9]','','g'))
     where en.actif and public.ordre_ok(en.etablissement_id)
    union all
    select 'ENSEIGNANT', b.nom, b.prenoms, b.matiere, nullif(b.college,''), nullif(b.commune,''),
           b.matricule, nullif(b.whatsapp,''), nullif(b.email,''), b.statut, b.diplome_acad, b.diplome_pro, b.en_classe, b.ordre
      from public.base_enseignants b
     where public.ordre_ok_texte(b.ordre)
       and not exists (select 1 from public.enseignants en
                       where upper(regexp_replace(en.matricule,'[^A-Za-z0-9]','','g')) = b.matricule and en.actif)
    union all
    select 'AE', a.nom, null, a.matiere, et.nom, et.commune, null, a.whatsapp, a.email, null, null, null, null, et.ordre
      from public.affectations a join public.etablissements et on et.id = a.etablissement_id
     where public.ordre_ok(a.etablissement_id)
    union all
    select c.role, c.nom, null, null, et.nom, et.commune, null, c.whatsapp, c.email, null, null, null, null, et.ordre
      from public.censeurs c join public.etablissements et on et.id = c.etablissement_id
     where public.ordre_ok(c.etablissement_id)
    union all
    select e.role, e.nom, null, e.matiere, null, e.commune, null, null, e.email, null, null, null, null, e.ordre
      from public.encadreurs e where public.ordre_ok_texte(e.ordre)
  ) x;
  return r;
end $$;

create or replace function public.importer_annuaire(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; m text; n int := 0; ign int := 0; autre int := 0; v_ord text;
begin
  if not public._annuaire_ok() then raise exception 'Accès refusé'; end if;
  for l in select * from jsonb_array_elements(coalesce(p_lignes, '[]'::jsonb)) loop
    m := upper(regexp_replace(coalesce(l->>'matricule',''), '[^A-Za-z0-9]', '', 'g'));
    if m = '' then ign := ign + 1; continue; end if;
    v_ord := public.ordre_de_nom(left(trim(coalesce(l->>'college','')),120));
    if not public.ordre_ok_texte(v_ord) then autre := autre + 1; continue; end if;   -- ligne de l'autre enseignement
    insert into public.base_enseignants as b (matricule, nom, prenoms, matiere, statut, diplome_acad, diplome_pro, college, commune, email, whatsapp, en_classe, ordre, maj)
    values (m, left(trim(coalesce(l->>'nom','')),120), left(trim(coalesce(l->>'prenoms','')),160),
            left(trim(coalesce(l->>'matiere','')),80), left(trim(coalesce(l->>'statut','')),80),
            left(trim(coalesce(l->>'diplome_acad','')),120), left(trim(coalesce(l->>'diplome_pro','')),120),
            left(trim(coalesce(l->>'college','')),120), left(trim(coalesce(l->>'commune','')),80),
            left(lower(trim(coalesce(l->>'email',''))),160), left(trim(coalesce(l->>'whatsapp','')),40),
            left(trim(coalesce(l->>'en_classe','')),20), v_ord, now())
    on conflict (matricule) do update set
      nom = excluded.nom, prenoms = excluded.prenoms, matiere = excluded.matiere, statut = excluded.statut,
      diplome_acad = excluded.diplome_acad, diplome_pro = excluded.diplome_pro, college = excluded.college,
      commune = excluded.commune, email = excluded.email, whatsapp = excluded.whatsapp, en_classe = excluded.en_classe,
      ordre = excluded.ordre, maj = now()
      where public.ordre_ok_texte(b.ordre);
    if found then n := n + 1; else autre := autre + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'ignorees', ign, 'autre_enseignement', autre);
end $$;

-- ---------- 6. Espace des encadreurs (IC, CP, inspecteurs) ----------
create or replace function public.points_encadreur(p_semaine integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e record; r jsonb; v_etabs jsonb;
begin
  select * into e from public.encadreurs where lower(email) = public.email_courant();
  if not found then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.matiere, x.etablissement, x.classe_formulaire), '[]'::jsonb) into r from (
    select s.id, et.nom as etablissement, s.matiere, ens.matricule, ens.nom as enseignant,
           (select string_agg(distinct coalesce(nullif(trim(a.nom),''), a.email), ', ')
              from public.affectations a
             where a.etablissement_id = s.etablissement_id and a.matiere = s.matiere) as ae,
           s.classe_formulaire, s.division, s.semaine, s.date_situation,
           s.taux_prevu, s.taux_realise, s.ecart, s.etat, s.motif, s.valide_le, s.valide_par
    from public.soumissions s
    join public.etablissements et on et.id = s.etablissement_id
    join public.enseignants ens on ens.id = s.enseignant_id
    where s.statut = 'valide' and s.semaine = p_semaine and public.ordre_ok(s.etablissement_id)
      and (e.role = 'IPD' or (s.matiere = e.matiere and (e.commune is null or et.commune = e.commune)))
  ) x;
  select coalesce(jsonb_agg(nom order by nom), '[]'::jsonb) into v_etabs from (
    select distinct et.nom from public.etablissements et
    where public.ordre_ok(et.id)
      and (e.role = 'IPD' or e.commune is null or et.commune = e.commune)
      and (e.role = 'IPD' or exists (select 1 from public.affectations a
            where a.etablissement_id = et.id and a.matiere = e.matiere))
  ) y;
  return jsonb_build_object('ok', true, 'rows', r, 'etabs', v_etabs);
end $$;

create or replace function public.notations_encadreur(p_annee text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e record; r jsonb;
begin
  select * into e from public.encadreurs where lower(email) = public.email_courant();
  if not found then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.commune, x.matiere, x.total desc), '[]'::jsonb) into r from (
    select et.nom as etablissement, et.commune, ens.matiere, ens.matricule, ens.nom as enseignant,
           n.anciennete, n.zone, n.taux_inter, n.taux_exam, n.absences, n.demandes, n.bachotage, n.exam_surv, n.exam_corr,
           n.surv_devoirs, n.animations_manquees, n.rap_admin, n.rap_eleves, n.cahiers,
           n.p_inter, n.p_exam, n.p_absences, n.p_demandes, n.p_bachotage, n.p_examblanc,
           n.p_survdevoirs, n.p_animations, n.p_admin, n.p_eleves, n.p_cahiers, n.total, n.statut, n.annee
    from public.notations_enseignants n
    join public.etablissements et on et.id = n.etablissement_id
    join public.enseignants ens on ens.id = n.enseignant_id
    where n.statut = 'valide' and n.annee = p_annee and public.ordre_ok(n.etablissement_id)
      and (e.role = 'IPD' or (ens.matiere = e.matiere and (e.commune is null or et.commune = e.commune)))
  ) x;
  return jsonb_build_object('ok', true, 'rows', r);
end $$;

create or replace function public.stats_encadreur(p_semestre integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e record; r jsonb;
begin
  select * into e from public.encadreurs where lower(email) = public.email_courant();
  if not found then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.matiere, x.etablissement, x.classe_formulaire, x.type_eval), '[]'::jsonb) into r from (
    select et.nom as etablissement, et.commune, s.matiere, ens.matricule, ens.nom as enseignant,
           s.classe_formulaire, s.division, s.semestre, s.type_eval, s.g_sup, s.f_sup, s.g_inf, s.f_inf,
           s.g_max, s.f_max, s.g_min, s.f_min, s.statut
    from public.stats_evaluations s
    join public.etablissements et on et.id = s.etablissement_id
    join public.enseignants ens on ens.id = s.enseignant_id
    where s.statut = 'valide' and s.semestre = p_semestre and public.ordre_ok(s.etablissement_id)
      and (e.role = 'IPD' or (s.matiere = e.matiere and (e.commune is null or et.commune = e.commune)))
  ) x;
  return jsonb_build_object('ok', true, 'rows', r);
end $$;

create or replace function public.mon_profil_encadreur() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e record;
begin
  select * into e from public.encadreurs where lower(email) = public.email_courant();
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'role', e.role, 'matiere', e.matiere, 'commune', e.commune, 'nom', e.nom, 'ordre', e.ordre);
end $$;

-- Profil de l'administrateur connecté : permet à l'application d'afficher son espace
create or replace function public.mon_ordre() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ordre', public.ordre_utilisateur())
$$;
grant execute on function public.mon_ordre() to authenticated;

-- ---------- 7. Sauvegarde / restauration : réservées à l'administrateur général (TOUS) ----------
do $$
begin
  if not exists (select 1 from pg_proc where proname = '_sauvegarde_table_base') then
    alter function public.sauvegarde_table(text, date, date, integer, integer, boolean) rename to _sauvegarde_table_base;
    alter function public.restaurer_table(text, jsonb) rename to _restaurer_table_base;
  end if;
end $$;
revoke execute on function public._sauvegarde_table_base(text, date, date, integer, integer, boolean) from public, anon, authenticated;
revoke execute on function public._restaurer_table_base(text, jsonb) from public, anon, authenticated;

create or replace function public.sauvegarde_table(p_table text, p_depuis date default null, p_jusqua date default null,
    p_decalage integer default 0, p_taille integer default 500, p_secret boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.ordre_utilisateur(),'') <> 'TOUS' then raise exception 'Réservé à l''administrateur général'; end if;
  return public._sauvegarde_table_base(p_table, p_depuis, p_jusqua, p_decalage, p_taille, p_secret);
end $$;

create or replace function public.restaurer_table(p_table text, p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.ordre_utilisateur(),'') <> 'TOUS' then raise exception 'Réservé à l''administrateur général'; end if;
  return public._restaurer_table_base(p_table, p_lignes);
end $$;
grant execute on function public.sauvegarde_table(text, date, date, integer, integer, boolean), public.restaurer_table(text, jsonb) to authenticated;

-- ---------- Pour réserver un espace à une personne ----------
-- Exemples (à adapter, puis décommenter) :
--   update public.direction_users set ordre = 'GENERAL'   where lower(email) = 'dansou@exemple.com';
--   update public.encadreurs      set ordre = 'TECHNIQUE' where lower(email) = 'inspecteur.technique@exemple.com';
