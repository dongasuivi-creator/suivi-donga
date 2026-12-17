-- ============================================================
-- AJOUT 38 — Supprimer les points d'une classe ajoutée par erreur
-- Quand un AE retire une classe à un enseignant, ses points déjà envoyés pour cette
-- classe restaient dans le point du collège. Cette fonction les compte ou les supprime.
-- Accès : AE de la même discipline et du même collège, Directeur/Censeur du collège, Direction.
-- Sans risque : peut être exécuté plusieurs fois.
-- ============================================================
create or replace function public.points_classe_retiree(p_ens uuid, p_code text, p_div text, p_suppr boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_em text := public.email_courant(); v_etab uuid; v_mat text; v_ok boolean; n int;
begin
  select etablissement_id, matiere into v_etab, v_mat from public.enseignants where id = p_ens;
  if v_etab is null then raise exception 'Enseignant introuvable'; end if;
  v_ok := public.est_direction()
       or exists (select 1 from public.censeurs c where lower(c.email) = v_em and c.etablissement_id = v_etab)
       or exists (select 1 from public.affectations a where lower(a.email) = v_em and a.etablissement_id = v_etab and a.matiere = v_mat);
  if not v_ok then raise exception 'Accès refusé'; end if;
  if p_suppr then
    delete from public.soumissions s
     where s.enseignant_id = p_ens and s.classe_code = p_code
       and upper(trim(coalesce(s.division,''))) = upper(trim(coalesce(p_div,'')));
    get diagnostics n = row_count;
  else
    select count(*) into n from public.soumissions s
     where s.enseignant_id = p_ens and s.classe_code = p_code
       and upper(trim(coalesce(s.division,''))) = upper(trim(coalesce(p_div,'')));
  end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
grant execute on function public.points_classe_retiree(uuid, text, text, boolean) to authenticated;
