-- =====================================================================
-- AJOUT 27 : « en situation de classe » + listes/effectifs par discipline et par statut
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor > Run (après l'ajout 26). Sans danger si relancé.
-- =====================================================================
alter table public.base_enseignants add column if not exists en_classe text;

create or replace function public.importer_annuaire(p_lignes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; m text; n int := 0; ign int := 0;
begin
  if not public._annuaire_ok() then raise exception 'Accès refusé'; end if;
  for l in select * from jsonb_array_elements(coalesce(p_lignes, '[]'::jsonb)) loop
    m := upper(regexp_replace(coalesce(l->>'matricule',''), '[^A-Za-z0-9]', '', 'g'));
    if m = '' then ign := ign + 1; continue; end if;
    insert into public.base_enseignants as b (matricule, nom, prenoms, matiere, statut, diplome_acad, diplome_pro, college, commune, email, whatsapp, en_classe, maj)
    values (m, left(trim(coalesce(l->>'nom','')),120), left(trim(coalesce(l->>'prenoms','')),160),
            left(trim(coalesce(l->>'matiere','')),80), left(trim(coalesce(l->>'statut','')),80),
            left(trim(coalesce(l->>'diplome_acad','')),120), left(trim(coalesce(l->>'diplome_pro','')),120),
            left(trim(coalesce(l->>'college','')),120), left(trim(coalesce(l->>'commune','')),80),
            left(lower(trim(coalesce(l->>'email',''))),160), left(trim(coalesce(l->>'whatsapp','')),40), left(trim(coalesce(l->>'en_classe','')),20), now())
    on conflict (matricule) do update set
      nom = excluded.nom, prenoms = excluded.prenoms, matiere = excluded.matiere, statut = excluded.statut,
      diplome_acad = excluded.diplome_acad, diplome_pro = excluded.diplome_pro, college = excluded.college,
      commune = excluded.commune, email = excluded.email, whatsapp = excluded.whatsapp, en_classe = excluded.en_classe, maj = now();
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n, 'ignorees', ign);
end $$;
revoke execute on function public.importer_annuaire(jsonb) from public, anon;
grant execute on function public.importer_annuaire(jsonb) to authenticated;

create or replace function public.annuaire_personnel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public._annuaire_ok() then raise exception 'Accès refusé'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.etablissement, x.nom), '[]'::jsonb) into r from (
    select 'ENSEIGNANT'::text as role, en.nom, b.prenoms, en.matiere, et.nom as etablissement, et.commune,
           en.matricule, en.whatsapp, coalesce(en.email, nullif(b.email,'')) as email,
           b.statut, b.diplome_acad, b.diplome_pro, b.en_classe
      from public.enseignants en
      join public.etablissements et on et.id = en.etablissement_id
      left join public.base_enseignants b on b.matricule = upper(regexp_replace(en.matricule,'[^A-Za-z0-9]','','g'))
     where en.actif
    union all
    select 'ENSEIGNANT', b.nom, b.prenoms, b.matiere, nullif(b.college,''), nullif(b.commune,''),
           b.matricule, nullif(b.whatsapp,''), nullif(b.email,''), b.statut, b.diplome_acad, b.diplome_pro, b.en_classe
      from public.base_enseignants b
     where not exists (select 1 from public.enseignants en
                       where upper(regexp_replace(en.matricule,'[^A-Za-z0-9]','','g')) = b.matricule and en.actif)
    union all
    select 'AE', a.nom, null, a.matiere, et.nom, et.commune, null, a.whatsapp, a.email, null, null, null, null
      from public.affectations a join public.etablissements et on et.id = a.etablissement_id
    union all
    select c.role, c.nom, null, null, et.nom, et.commune, null, c.whatsapp, c.email, null, null, null, null
      from public.censeurs c join public.etablissements et on et.id = c.etablissement_id
    union all
    select e.role, e.nom, null, e.matiere, null, e.commune, null, null, e.email, null, null, null, null
      from public.encadreurs e
  ) x;
  return r;
end $$;
revoke execute on function public.annuaire_personnel() from public, anon;
grant execute on function public.annuaire_personnel() to authenticated;
