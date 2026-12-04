-- ============================================================
-- AJOUT 30 — Classes de chaque enseignant (déclarées par l'AE)
-- L'AE indique les classes (niveau + numéro) de chaque collègue ;
-- il peut ensuite le relancer classe par classe.
-- Sans risque : peut être exécuté plusieurs fois. Ne modifie aucune donnée existante.
-- ============================================================
create table if not exists public.classes_enseignant (
  id uuid primary key default gen_random_uuid(),
  enseignant_id uuid not null references public.enseignants(id) on delete cascade,
  etablissement_id uuid not null references public.etablissements(id) on delete cascade,
  matiere text not null,
  classe_code text not null,
  division text not null default '',
  cree_le timestamptz not null default now(),
  unique (enseignant_id, classe_code, division)
);
create index if not exists classes_ens_etab on public.classes_enseignant(etablissement_id, matiere);

-- l'établissement et la matière sont toujours repris de l'enseignant (impossible de tricher)
create or replace function public.classes_ens_remplir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select etablissement_id, matiere into new.etablissement_id, new.matiere
  from public.enseignants where id = new.enseignant_id;
  if new.etablissement_id is null then raise exception 'Enseignant introuvable'; end if;
  new.division := upper(regexp_replace(coalesce(new.division,''), '\s+', '', 'g'));
  return new;
end $$;
drop trigger if exists classes_ens_remplir on public.classes_enseignant;
create trigger classes_ens_remplir before insert or update on public.classes_enseignant
  for each row execute function public.classes_ens_remplir();

alter table public.classes_enseignant enable row level security;
drop policy if exists cle_lecture on public.classes_enseignant;
create policy cle_lecture on public.classes_enseignant for select to authenticated
  using (public.est_direction() or public.est_ae(etablissement_id, matiere) or public.est_directeur(etablissement_id));
drop policy if exists cle_ecriture on public.classes_enseignant;
create policy cle_ecriture on public.classes_enseignant for insert to authenticated
  with check (public.est_ae(etablissement_id, matiere));
drop policy if exists cle_suppr on public.classes_enseignant;
create policy cle_suppr on public.classes_enseignant for delete to authenticated
  using (public.est_ae(etablissement_id, matiere));

-- séparation général / technique (comme les autres tables)
drop policy if exists ordre_cloison on public.classes_enseignant;
create policy ordre_cloison on public.classes_enseignant as restrictive for all to authenticated
  using (public.ordre_ok(etablissement_id)) with check (public.ordre_ok(etablissement_id));

revoke all on public.classes_enseignant from anon, authenticated;
grant select, delete on public.classes_enseignant to authenticated;
grant insert (enseignant_id, classe_code, division) on public.classes_enseignant to authenticated;
