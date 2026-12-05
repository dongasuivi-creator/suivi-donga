-- ============================================================
-- AJOUT 37 — « Classes tenues » : une classe = une série précise (2nde A2, 2nde B, ...)
-- Prérequis : ajout30 et ajout35. Sans risque : relançable. Ne modifie pas les données existantes.
-- ============================================================
alter table public.classes_enseignant add column if not exists classe_formulaire text not null default '';

-- Remplacer l'unicité (enseignant, code, division) par (enseignant, code, série, division)
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.classes_enseignant'::regclass and contype = 'u' loop
    execute format('alter table public.classes_enseignant drop constraint %I', r.conname);
  end loop;
  alter table public.classes_enseignant add constraint classes_ens_uniq
    unique (enseignant_id, classe_code, classe_formulaire, division);
end $$;

-- Pour les classes sans série (6e à 3e), la série est le niveau lui-même
update public.classes_enseignant set classe_formulaire = case classe_code
  when '6E' then '6ème' when '5E' then '5ème' when '4E' then '4ème' when '3E' then '3ème' end
 where classe_formulaire = '' and classe_code in ('6E','5E','4E','3E');

grant insert (enseignant_id, classe_code, division, classe_formulaire) on public.classes_enseignant to authenticated;

create or replace function public.classes_ens_remplir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select etablissement_id, matiere into new.etablissement_id, new.matiere
  from public.enseignants where id = new.enseignant_id;
  if new.etablissement_id is null then raise exception 'Enseignant introuvable'; end if;
  new.division := upper(regexp_replace(coalesce(new.division,''), '\s+', '', 'g'));
  new.classe_formulaire := trim(coalesce(new.classe_formulaire,''));
  return new;
end $$;

-- Une même classe ne peut pas être attribuée à deux enseignants de la même discipline
create or replace function public.classes_ens_unique() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nom text;
begin
  select e.nom into v_nom
    from public.classes_enseignant c join public.enseignants e on e.id = c.enseignant_id
   where c.etablissement_id = new.etablissement_id and c.matiere = new.matiere
     and c.division is not distinct from new.division
     and c.enseignant_id <> new.enseignant_id
     and ( (new.classe_formulaire <> '' and c.classe_formulaire = new.classe_formulaire)
        or (new.classe_formulaire = '' and c.classe_formulaire = '' and c.classe_code = new.classe_code) )
   limit 1;
  if v_nom is not null then
    raise exception 'CLASSE_DEJA_ATTRIBUEE: cette classe est déjà attribuée à %', v_nom;
  end if;
  return new;
end $$;
