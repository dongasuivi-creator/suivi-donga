-- ============================================================
-- AJOUT 36 — Le Censeur peut lire le suivi de son collège (comme le Directeur)
-- Lecture seule : soumissions, enseignants, affectations, classes des enseignants.
-- Sans risque : relançable.
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array['soumissions','enseignants','affectations','classes_enseignant'] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists cens_suivi_lecture on public.%I', t);
      execute format('create policy cens_suivi_lecture on public.%I for select to authenticated using (public.est_censeur(etablissement_id))', t);
    end if;
  end loop;
end $$;
