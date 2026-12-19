/* v78 : relances WhatsApp (animateur) + tableau d'adoption par collège (Direction) */
const pct78=(a,b)=>b?Math.round(a/b*100):0;
const wa78=(num,txt)=>num?lienWA(num,txt):"https://wa.me/?text="+encodeURIComponent(txt);

/* ================= AE : onglet « Relances » ================= */
const _aeEcran78=aeEcran;
aeEcran=function(){
  _aeEcran78();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="rel"]')&&AE.aff.length){
    const b=document.createElement("button");b.dataset.t="rel";b.textContent="Relances";
    b.onclick=()=>{AE.tab="rel";aeOnglet()};
    const p=t.querySelector('[data-t="devoirs"]')||t.querySelector('[data-t="com"]');p?p.before(b):t.appendChild(b);
    document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("on",x.dataset.t===AE.tab));
  }
};
const _aeOnglet78=aeOnglet;
aeOnglet=function(){
  if(AE.tab!=="rel")return _aeOnglet78();
  const l=$("#lsem");if(l)l.textContent="Semaine n°";
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="rel"));
  aeRelances();
};
function relListe(titre,sans,total,msgPour,msgGroupe){
  if(!total)return `<div class="card"><h3>${titre}</h3><p class="mut">Aucun enseignant dans votre discipline.</p></div>`;
  if(!sans.length)return `<div class="card"><h3>${titre}</h3><p><span class="tag t-ok">Tout le monde est à jour</span> (${total}/${total})</p></div>`;
  return `<div class="card"><h3>${titre}</h3><p><b>${sans.length}</b> sur ${total} à relancer.</p>
   ${sans.map(e=>e.whatsapp?`<a href="${wa78(e.whatsapp,msgPour(e))}" target="_blank" rel="noopener"><button class="ok sm" type="button" style="margin:3px">${esc(e.nom)}</button></a>`:`<span class="mut" style="margin:3px;display:inline-block">${esc(e.nom)} (pas de WhatsApp)</span>`).join("")}
   <p style="margin-top:8px"><a href="${wa78("",msgGroupe)}" target="_blank" rel="noopener"><button class="sec sm" type="button">Message pour le groupe WhatsApp</button></a></p></div>`;
}
async function aeRelances(){
  const z=$("#zone"),c=AE.cur;
  z.innerHTML=`<div class="card"><h3>Relancer mes collègues</h3><p class="mut">Touchez le nom d'un collègue : WhatsApp s'ouvre avec le message déjà écrit.</p>
   <label>Semaine n°</label><input id="rls" inputmode="numeric" value="${esc(AE.sem||semCourante())}" style="width:90px">
   ${dvSelPer("rld")}${rpSelSem("rlb")}<button class="sec" id="rlo">Actualiser</button></div><div id="rlr"></div>`;
  const go=async()=>{
    const R=$("#rlr");R.innerHTML='<div class="card">Chargement…</div>';
    const s=parseInt($("#rls").value,10)||parseInt(semCourante(),10),per=$("#rld").value,sem=+$("#rlb").value;dvPerSauve(per);rpSemSauve(sem);
    try{
      const [ens,pts,dv,bs]=await Promise.all([
        rest(`enseignants?select=id,nom,whatsapp&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${encodeURIComponent(c.matiere)}&actif=eq.true&order=nom`),
        rest(`soumissions?select=enseignant_id&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${encodeURIComponent(c.matiere)}&semaine=eq.${s}&statut=neq.rejete&limit=2000`),
        rpc("dv_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per}).catch(()=>null),
        rpc("rap_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_semestre:sem}).catch(()=>null)]);
      const aPoint=new Set(pts.map(x=>x.enseignant_id)),sans1=ens.filter(e=>!aPoint.has(e.id));
      const aProp=new Set(dv&&dv.props?dv.props.map(x=>x.enseignant_id):[]),sans2=ens.filter(e=>!aProp.has(e.id));
      const aBes=new Set((bs&&bs.enseignants?bs.enseignants:[]).filter(x=>x.besoins||x.difficultes).map(x=>x.nom)),sans3=ens.filter(e=>!aBes.has(e.nom));
      const m1=e=>"Bonjour "+e.nom+", merci d'envoyer votre point de progression de la semaine "+s+" sur la plateforme : "+SITE_URL+"\nPensez à cocher aussi toutes les séquences déjà exécutées. Merci.";
      const m2=e=>"Bonjour "+e.nom+", merci de proposer sur la plateforme les contenus à évaluer pour le "+dvPerNom(per)+" ("+(NOM_MAT[c.matiere]||c.matiere)+") : "+SITE_URL;
      const m3=e=>"Bonjour "+e.nom+", merci de renseigner sur la plateforme vos difficultés et vos besoins en matériels du semestre "+sem+" (bouton « Besoins et difficultés du semestre ») : "+SITE_URL;
      R.innerHTML=relListe("Sans point — semaine "+s,sans1,ens.length,m1,"Chers collègues, merci d'envoyer votre point de progression de la semaine "+s+" sur la plateforme : "+SITE_URL)+
        relListe("Sans proposition de devoir — "+dvPerNom(per),sans2,ens.length,m2,"Chers collègues, merci de proposer sur la plateforme les contenus à évaluer pour le "+dvPerNom(per)+" : "+SITE_URL)+
        relListe("Sans besoins ni difficultés — semestre "+sem,sans3,ens.length,m3,"Chers collègues, merci de renseigner vos difficultés et vos besoins en matériels du semestre "+sem+" sur la plateforme : "+SITE_URL);
    }catch(e){R.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div></div>`}
  };
  $("#rlo").onclick=go;go();
}

/* ================= Direction : onglet « Adoption » ================= */
const _dirEcran78=dirEcran;
dirEcran=function(){
  _dirEcran78();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="ado"]')){const b=document.createElement("button");b.dataset.t="ado";b.textContent="Adoption";
    b.onclick=()=>{DIR.tab="ado";dirOnglet()};const p=t.querySelector('[data-t="usage"]');p?p.after(b):t.appendChild(b)}
};
const _dirOnglet78=dirOnglet;
dirOnglet=function(){
  if(DIR.tab!=="ado")return _dirOnglet78();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="ado"));
  dirAdoption();
};
const ADO={tri:"pct",com:""};
async function dirAdoption(){
  const z=$("#zone");
  z.innerHTML=`<div class="card"><h3>Adoption de la plateforme par collège</h3><label>Semaine n°</label>
   <div class="row"><input id="ads" inputmode="numeric" value="${esc(DIR.sem||semCourante())}" style="flex:2"><button class="sec" id="ado" style="margin:0">Afficher</button></div></div><div id="adr"></div>`;
  const go=async()=>{
    const R=$("#adr"),s=parseInt($("#ads").value,10);if(!(s>=1&&s<=45)){R.innerHTML='<div class="msg err">Semaine entre 1 et 45</div>';return}
    R.innerHTML='<div class="card">Chargement…</div>';
    try{
      const r=await rpc("adoption_colleges",{p_semaine:s});if(r&&r.ok===false)throw new Error(r.message);
      const L=r.liste||[];
      const comm=[...new Set(L.map(x=>x.commune).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
      const dessine=()=>{
        let F=L.filter(x=>!ADO.com||x.commune===ADO.com);
        const pc=x=>pct78(x.nb_points,x.nb_ens);
        F=F.slice().sort((a,b)=>ADO.tri==="nom"?a.nom.localeCompare(b.nom,"fr",{numeric:true}):pc(a)-pc(b)||a.nom.localeCompare(b.nom,"fr",{numeric:true}));
        const tE=F.reduce((a,x)=>a+x.nb_ens,0),tP=F.reduce((a,x)=>a+x.nb_points,0);
        const sansAE=F.filter(x=>!x.ae.length).length,sansEns=F.filter(x=>!x.nb_ens).length;
        const oui='<b style="color:#0a7d3e">✓</b>',non='<span style="color:#c0392b">–</span>';
        const lig=F.map(x=>{
          const manque=[];if(x.nb_ens&&x.nb_points<x.nb_ens)manque.push("l'envoi des points de la semaine "+s+" ("+x.nb_points+"/"+x.nb_ens+" enseignants)");
          if(!x.devoirs)manque.push("la synthèse des contenus des devoirs");if(!x.rapports)manque.push("le rapport semestriel");if(!x.envois)manque.push("l'envoi du point au formulaire du département");
          const btn=x.ae.filter(a=>a.whatsapp).map(a=>`<a href="${wa78(a.whatsapp,"Bonjour "+a.nom+", animateur d'établissement ("+(NOM_MAT[a.matiere]||a.matiere)+") au "+x.nom+". Il reste à faire sur la plateforme : "+manque.join(" ; ")+". Merci. "+SITE_URL)}" target="_blank" rel="noopener"><button class="sec sm" type="button" style="margin:2px">${esc(String(a.nom).split(" ")[0])}</button></a>`).join("");
          const p=pc(x);
          return [x.nom,x.commune||"",x.nb_ens,{h:`<b style="color:${p>=80?"#0a7d3e":p>=40?"#b7791f":"#c0392b"}">${x.nb_points}/${x.nb_ens} (${p} %)</b>`},x.ae.length||0,{h:x.devoirs?oui:non},{h:x.rapports?oui:non},{h:x.envois?oui:non},{h:!x.ae.length?'<span class="mut">pas d\'animateur</span>':manque.length&&btn?btn:(manque.length?'<span class="mut">pas de WhatsApp</span>':'<span class="tag t-ok">à jour</span>')}];
        });
        $("#adt").innerHTML=`<div class="card"><p><b>${F.length}</b> collège(s) · <b>${tP}</b> enseignant(s) sur ${tE} ont envoyé leur point (<b>${pct78(tP,tE)} %</b>).</p>
          <p class="mut">${sansAE} collège(s) sans animateur · ${sansEns} sans enseignant inscrit · devoirs publiés dans ${F.filter(x=>x.devoirs).length} · rapports publiés dans ${F.filter(x=>x.rapports).length} · envois au formulaire cette semaine : ${F.filter(x=>x.envois).length}</p>
          <label>Commune</label><select id="adc"><option value="">Toutes</option>${comm.map(c=>`<option ${c===ADO.com?"selected":""}>${esc(c)}</option>`).join("")}</select>
          <label>Tri</label><select id="adt2"><option value="pct" ${ADO.tri==="pct"?"selected":""}>Du moins actif au plus actif</option><option value="nom" ${ADO.tri==="nom"?"selected":""}>Par nom de collège</option></select></div>
          <div class="card">${tabH(["Collège","Commune","Ens.","Points sem. "+s,"AE","Devoirs","Rapport","Formulaire","Relancer l'AE"],lig)}<p class="mut" style="font-size:12px">Devoirs : au moins une synthèse publiée · Rapport : au moins un rapport publié · Formulaire : point envoyé cette semaine.</p></div>`;
        $("#adc").onchange=e=>{ADO.com=e.target.value;dessine()};$("#adt2").onchange=e=>{ADO.tri=e.target.value;dessine()};
      };
      R.innerHTML='<div id="adt"></div>';dessine();
    }catch(e){R.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><p class="mut">Si le message parle d'une fonction absente, exécutez supabase-ajout44.sql dans Supabase.</p></div>`}
  };
  $("#ado").onclick=go;$("#ads").onkeydown=e=>{if(e.key==="Enter")go()};go();
}
