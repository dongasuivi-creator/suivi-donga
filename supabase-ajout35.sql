-- ============================================================
-- AJOUT 35 — Une même classe ne peut pas être attribuée à deux enseignants
-- de la même discipline dans un collège. Prérequis : ajout30. Sans risque : relançable.
-- ============================================================
create or replace function public.classes_ens_unique() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nom text;
begin
  select e.nom into v_nom
    from public.classes_enseignant c join public.enseignants e on e.id = c.enseignant_id
   where c.etablissement_id = new.etablissement_id and c.matiere = new.matiere
     and c.classe_code = new.classe_code and c.division is not distinct from new.division
     and c.enseignant_id <> new.enseignant_id
   limit 1;
  if v_nom is not null then
    raise exception 'CLASSE_DEJA_ATTRIBUEE: cette classe est déjà attribuée à %', v_nom;
  end if;
  return new;
end $$;
drop trigger if exists classes_ens_unique on public.classes_enseignant;
create trigger classes_ens_unique before insert or update on public.classes_enseignant
  for each row execute function public.classes_ens_unique();

-- Anciennes données : liste des classes déjà attribuées à plusieurs enseignants (à corriger à la main)
select e.nom as college, c.matiere, c.classe_code, c.division, string_agg(x.nom, ' / ') as enseignants
  from public.classes_enseignant c
  join public.etablissements e on e.id = c.etablissement_id
  join public.enseignants x on x.id = c.enseignant_id
 group by 1,2,3,4 having count(distinct c.enseignant_id) > 1;
