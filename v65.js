/* ====== v65 : ajouter un AE en le choisissant dans la liste du recensement ====== */
async function recPickAE(z,etab,mat,onPick){
  z.innerHTML='<p class="mut">Chargement…</p>';
  try{
    const r=await rpc("candidats_ae_recensement",{p_etab:etab,p_matiere:mat}),L=r.liste||[];
    const dj=r.deja?" ("+r.deja+" déjà AE)":"";
    if(!L.length){z.innerHTML='<p class="mut">Aucun enseignant du recensement à proposer pour « '+esc(NOM_MAT[mat]||mat)+' » dans ce collège'+dj+".</p>";return}
    z.innerHTML=`<input id="rqa" placeholder="Rechercher un nom…"><div class="mut" style="margin:4px 0">${L.length} enseignant(s) du recensement, discipline « ${esc(NOM_MAT[mat]||mat)} »${dj}</div><div id="rla" style="max-height:260px;overflow:auto"></div>`;
    const nz=t=>String(t||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
    const rend=()=>{const q=nz($("#rqa").value);
      $("#rla").innerHTML=L.map((p,i)=>({p,i})).filter(x=>!q||nz(x.p.nom+" "+x.p.prenoms).includes(q)).map(x=>`<button class="sec sm" type="button" data-ra="${x.i}" style="display:block;width:100%;text-align:left;margin:3px 0">${esc((x.p.nom+" "+x.p.prenoms).trim())} <span class="mut">${esc(x.p.statut||"")}${x.p.email?"":" · pas d'e-mail"}</span></button>`).join("")||'<p class="mut">Aucun résultat.</p>';
      $("#rla").querySelectorAll("[data-ra]").forEach(bt=>bt.onclick=()=>{const p=L[+bt.dataset.ra];if(!onPick(p))z.innerHTML=""});
    };
    $("#rqa").oninput=rend;rend();
  }catch(e){z.innerHTML=`<div class="msg err">${esc(/candidats_ae_recensement/.test(e.message)?"Fonction manquante : lancez supabase-ajout34.sql dans Supabase.":e.message)}</div>`}
}

/* ---- Directeur / Censeur : onglet « AE du collège » ---- */
const _censAE=censAE;
censAE=async function(){
  await _censAE();
  const n=$("#n");if(!n||$("#rec2"))return;
  const lab=n.previousElementSibling;
  const b=document.createElement("button");b.className="sec";b.type="button";b.id="rec2";b.textContent="📋 Choisir dans le recensement";
  const z2=document.createElement("div");z2.id="recz2";
  lab.before(b,z2);
  b.onclick=()=>{
    const etab=$("#ce")?$("#ce").value:AE.cens[0].etablissement_id,mat=$("#d").value;
    recPickAE(z2,etab,mat,p=>{
      $("#n").value=(p.nom+" "+p.prenoms).trim();$("#e").value=p.email||"";$("#w").value=p.whatsapp||"";
      note($("#m"),p.email?"Informations reprises du recensement. Vérifiez l'e-mail et le numéro WhatsApp, puis touchez « Ajouter cet AE ».":"Informations reprises du recensement. Cet enseignant n'a pas donné d'e-mail : saisissez-le avant d'ajouter.","good");
      $("#n").scrollIntoView({behavior:"smooth",block:"center"});return false});
  };
};

/* ---- Direction / IC : onglet « AE inscrits » (ajout en lot) ---- */
const _dirAes=dirAes;
dirAes=async function(){
  await _dirAes();
  const t=$("#t");if(!t||$("#rec3"))return;
  let E=[];try{E=await rest("etablissements?select=id,nom&order=nom")}catch(e){return}
  const d=document.createElement("div");
  d.innerHTML=`<button class="sec" type="button" id="rec3">📋 Choisir dans le recensement</button><div id="recbox" style="display:none"><div class="row"><div><label>Collège</label><select id="rcc">${E.map(x=>`<option value="${x.id}">${esc(x.nom)}</option>`).join("")}</select></div><div><label>Discipline</label><select id="rcd">${MATIERES.map(m=>`<option value="${m}">${esc(NOM_MAT[m]||m)}</option>`).join("")}</select></div></div><button class="sec sm" type="button" id="rcg">Afficher la liste</button><div id="recz3"></div></div>`;
  t.parentElement.insertBefore(d,t);
  $("#rec3").onclick=()=>{$("#recbox").style.display=$("#recbox").style.display==="none"?"":"none"};
  $("#rcg").onclick=()=>{
    const id=$("#rcc").value,nomE=$("#rcc").selectedOptions[0].textContent,mat=$("#rcd").value;
    recPickAE($("#recz3"),id,mat,p=>{
      if(!p.email){alert("Cet enseignant n'a pas donné d'e-mail : ajoutez-le à la main avec son adresse.");return true}
      const ligne=[p.email,(p.nom+" "+p.prenoms).trim(),nomE,NOM_MAT[mat]||mat,p.whatsapp||""].join(" ; ");
      $("#t").value=($("#t").value.trim()?$("#t").value.trim()+"\n":"")+ligne;
      note($("#m"),"Ligne ajoutée. Choisissez d'autres enseignants ou touchez « Enregistrer les AE ».","good");return true});
  };
};
