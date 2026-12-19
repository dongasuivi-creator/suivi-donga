/* v77 : rapport semestriel de l'animateur d'établissement + besoins/difficultés des enseignants */
const RP_SEM=[[1,"Semestre 1"],[2,"Semestre 2"]];
const rpSemLire=()=>{try{return localStorage.getItem("rp_sem")==="2"?2:1}catch(_){return 1}};
const rpSelSem=id=>`<label>Semestre</label><select id="${id}">${RP_SEM.map(x=>`<option value="${x[0]}" ${x[0]===rpSemLire()?"selected":""}>${x[1]}</option>`).join("")}</select>`;
const rpSemSauve=v=>{try{localStorage.setItem("rp_sem",String(v))}catch(_){}};
const rpNl=t=>esc(t||"").replace(/\n/g,"<br>");
const rpDate=d=>{if(!d)return"";const p=String(d).split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:d};

/* ================= ENSEIGNANT : besoins et difficultés ================= */
const _ensEcran77=ensEcran;
ensEcran=function(){
  _ensEcran77();
  const b=$("#dvb")||$("#sev");if(!b||$("#bsb"))return;
  const n=document.createElement("button");n.className="sec";n.id="bsb";n.textContent="Besoins et difficultés du semestre";
  const z=document.createElement("div");z.id="bsz";
  const apres=$("#dvz")||b;apres.after(n);n.after(z);
  n.onclick=()=>ensBesoins();
};
async function ensBesoins(){
  const z=$("#bsz");
  if(z.dataset.ouvert==="1"){z.dataset.ouvert="0";z.innerHTML="";return}
  z.dataset.ouvert="1";
  z.innerHTML=`<div class="card"><h3>Besoins et difficultés</h3>
  <p class="mut">Ces informations alimentent le rapport semestriel de votre animateur. Elles ne sont lues que par lui, qui en fait la synthèse.</p>
  ${rpSelSem("bss")}<div id="bsc"></div><div id="bsm"></div></div>`;
  const charge=async()=>{
    const s=+$("#bss").value;rpSemSauve(s);const C=$("#bsc");C.innerHTML="<p>Chargement…</p>";
    let r;try{r=await rpc("bs_enseignant",{p_whatsapp:ensCle(),p_code:ENS.c,p_semestre:s},false);if(!r.ok)throw new Error(r.message)}catch(e){C.innerHTML=`<div class="msg err">${esc(e.message)}</div>`;return}
    C.innerHTML=`<label>Difficultés rencontrées (élèves, programme, conditions de travail…)</label><textarea id="bsd" rows="4">${esc(r.difficultes||"")}</textarea>
    <label>Besoins en matériels didactiques et pédagogiques</label><textarea id="bsn" rows="4" placeholder="Ex. : équerres, compas, craies, manuels…">${esc(r.besoins||"")}</textarea>
    <button class="ok" id="bso">Enregistrer</button>`;
    $("#bso").onclick=async()=>{try{const q=await rpc("bs_ecrire",{p_whatsapp:ensCle(),p_code:ENS.c,p_semestre:s,p_besoins:$("#bsn").value,p_difficultes:$("#bsd").value},false);
      if(!q.ok)throw new Error(q.message);note($("#bsm"),"Enregistré.","ok")}catch(e){note($("#bsm"),e.message)}};
  };
  $("#bss").onchange=charge;charge();
}

/* ================= calculs automatiques (programme, résultats, motifs) ================= */
async function rpAuto(c,sem,lim){
  const [sou,st]=await Promise.all([
    rest(`soumissions?select=semaine,classe_code,division,classe_formulaire,taux_prevu,taux_realise,ecart,motif,statut,enseignant_id,enseignants(nom)&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${encodeURIComponent(c.matiere)}&statut=eq.valide&semaine=lte.${lim}&order=semaine.desc&limit=5000`),
    statLireTout(`stats_vue?select=*&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${encodeURIComponent(c.matiere)}&semestre=eq.${sem}&${STAT_ORD}`).catch(()=>[])]);
  const vu=new Set(),prog=[],mot=new Map();
  sou.forEach(r=>{const k=[r.enseignant_id,r.classe_code,normDiv(r.division),r.classe_formulaire||""].join("|");
    if(!vu.has(k)){vu.add(k);prog.push({classe:clsLib2(c.matiere,r),ens:(r.enseignants&&r.enseignants.nom)||"",semaine:r.semaine,prevu:r.taux_prevu,realise:r.taux_realise,ecart:r.ecart})}
    if(r.motif&&+r.ecart<0){const m=String(r.motif).trim();if(m)mot.set(m,(mot.get(m)||0)+1)}});
  prog.sort((a,b)=>String(a.classe).localeCompare(b.classe,"fr",{numeric:true})||String(a.ens).localeCompare(b.ens));
  const g=new Map(),tot={};
  st.filter(r=>r.statut==="valide").forEach(r=>{const cl=(r.classe_formulaire||"")+(r.division?" "+r.division:""),k=cl+"|"+r.enseignant;
    if(!g.has(k))g.set(k,{classe:cl,ens:r.enseignant,ev:{}});const q=statCalc(r);g.get(k).ev[r.type_eval]={t:q.taux,e:q.et};
    const a=tot[r.type_eval]||(tot[r.type_eval]={s:0,e:0});a.s+=q.ts;a.e+=q.et});
  const res=[...g.values()].sort((a,b)=>a.classe.localeCompare(b.classe,"fr",{numeric:true})||a.ens.localeCompare(b.ens));
  const ensemble={};Object.keys(tot).forEach(t=>{ensemble[t]=tot[t].e?{t:Math.round(tot[t].s/tot[t].e*1000)/10,e:tot[t].e}:null});
  return {prog,res,ensemble,motifs:[...mot.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8),lim};
}
const rpPct=v=>v==null||v===""?"–":fr(Math.round(+v*10)/10)+" %";

/* ================= rendu du rapport (AE, impression, lecture) ================= */
function rpHTML(d,mat,nomEtab,sem){
  const a=d.auto||{},aph=(d.aph||[]).filter(x=>x.date||x.theme),apz=(d.apz||[]).filter(x=>x.date||x.theme),vis=(d.visites||[]).filter(x=>x.date||x.visiteur||x.remarques);
  const liste=L=>L.length?`<ol style="margin:4px 0 0 18px">${L.map(x=>`<li>${x.date?"<b>"+rpDate(x.date)+"</b> — ":""}${esc(x.theme||"")}</li>`).join("")}</ol>`:'<p class="mut">Aucune.</p>';
  const H=(n,t)=>`<h4 style="margin:14px 0 4px">${n}. ${t}</h4>`;
  return `<div class="rp77">
  ${H(1,"Animations pédagogiques")}
  <p><b>APH (Animation Pédagogique Hebdomadaire) : ${aph.length}</b></p>${liste(aph)}
  <p style="margin-top:8px"><b>APZ (Animation Pédagogique de Zone) : ${apz.length}</b></p>${liste(apz)}
  ${H(2,"Visites effectuées : "+vis.length)}
  ${vis.length?`<ol style="margin:4px 0 0 18px">${vis.map(x=>`<li>${x.date?"<b>"+rpDate(x.date)+"</b> — ":""}${esc(x.visiteur||"")}${x.remarques?`<br><i>Remarques : ${rpNl(x.remarques)}</i>`:""}</li>`).join("")}</ol>`:'<p class="mut">Aucune.</p>'}
  ${H(3,"Exécution du programme par classe"+(a.lim?` <span class="mut" style="font-weight:400">(point arrêté à la semaine ${a.lim})</span>`:""))}
  ${a.prog&&a.prog.length?tabH(["Classe","Enseignant","Semaine","Prévu","Réalisé","Écart"],a.prog.map(p=>[p.classe,p.ens,p.semaine,rpPct(p.prevu),rpPct(p.realise),{h:+p.ecart<0?`<b style="color:#c0392b">${rpPct(p.ecart)}</b>`:esc(rpPct(p.ecart))}])):'<p class="mut">Aucun point validé.</p>'}
  ${H(4,"Résultats par classe (interrogations et devoirs) — taux de réussite (moyenne ≥ 10)")}
  ${a.res&&a.res.length?tabH(["Classe","Enseignant","1re interro.","2e interro.","1er devoir","2e devoir"],
     a.res.map(r=>[r.classe,r.ens].concat(["I1","I2","D1","D2"].map(t=>r.ev[t]?rpPct(r.ev[t].t)+" ("+r.ev[t].e+")":"–")))
     .concat([["Ensemble de la discipline",""].concat(["I1","I2","D1","D2"].map(t=>a.ensemble&&a.ensemble[t]?{h:"<b>"+esc(rpPct(a.ensemble[t].t)+" ("+a.ensemble[t].e+")")+"</b>"}:"–"))])):'<p class="mut">Aucune statistique validée pour ce semestre.</p>'}
  <p class="mut" style="font-size:12px">Entre parenthèses : effectif évalué.</p>
  ${H(5,"Difficultés rencontrées")}
  ${a.motifs&&a.motifs.length?`<p class="mut" style="margin:2px 0">Motifs les plus cités dans les retards d'exécution : ${a.motifs.map(m=>esc(m[0])+" ("+m[1]+")").join(" ; ")}.</p>`:""}
  ${d.difficultes?`<p>${rpNl(d.difficultes)}</p>`:'<p class="mut">Non renseignées.</p>'}
  ${H(6,"Besoins en matériels didactiques et pédagogiques")}
  ${d.besoins?`<p>${rpNl(d.besoins)}</p>`:'<p class="mut">Non renseignés.</p>'}
  </div>`;
}
const rpTitre=(mat,nomEtab,sem)=>["Rapport du semestre "+sem+" de l'animateur d'établissement",nomEtab+" · "+(NOM_MAT[mat]||mat),"Année scolaire 2026-2027"];

/* ================= AE : onglet « Rapport » ================= */
const _aeEcran77=aeEcran;
aeEcran=function(){
  _aeEcran77();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="rap"]')&&(AE.aff.length||AE.cens.length)){
    const b=document.createElement("button");b.dataset.t="rap";b.textContent="Rapport";
    b.onclick=()=>{AE.tab="rap";aeOnglet()};
    const p=t.querySelector('[data-t="com"]');p?p.before(b):t.appendChild(b);
    document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("on",x.dataset.t===AE.tab));
  }
};
const _aeOnglet77=aeOnglet;
aeOnglet=function(){
  if(AE.tab!=="rap")return _aeOnglet77();
  const l=$("#lsem");if(l)l.textContent="Semaine n°";
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="rap"));
  aeRapport();
};
const RPS={aph:[],apz:[],vis:[]};
function rpLignes(){
  const g=k=>[...document.querySelectorAll(".rp-"+k)].map(r=>({date:r.querySelector(".d").value,theme:r.querySelector(".t")?r.querySelector(".t").value:"",visiteur:r.querySelector(".v")?r.querySelector(".v").value:"",remarques:r.querySelector(".r")?r.querySelector(".r").value:""}));
  return {aph:g("aph").map(x=>({date:x.date,theme:x.theme})),apz:g("apz").map(x=>({date:x.date,theme:x.theme})),visites:g("vis").map(x=>({date:x.date,visiteur:x.visiteur,remarques:x.remarques}))};
}
function rpEdLignes(){
  const li=(k,L)=>L.map((x,i)=>`<div class="rp-${k}" style="border:1px solid #d8dbe8;border-radius:10px;padding:8px;margin:6px 0"><div style="display:flex;gap:6px"><input type="date" class="d" value="${esc(x.date||"")}" style="flex:0 0 150px"><input class="t" placeholder="Thème" value="${esc(x.theme||"")}"><button class="sec sm" type="button" data-del="${k}:${i}">✕</button></div></div>`).join("");
  const vi=RPS.vis.map((x,i)=>`<div class="rp-vis" style="border:1px solid #d8dbe8;border-radius:10px;padding:8px;margin:6px 0"><div style="display:flex;gap:6px"><input type="date" class="d" value="${esc(x.date||"")}" style="flex:0 0 150px"><input class="v" placeholder="Visité / visiteur" value="${esc(x.visiteur||"")}"><button class="sec sm" type="button" data-del="vis:${i}">✕</button></div><textarea class="r" rows="2" placeholder="Remarques">${esc(x.remarques||"")}</textarea></div>`).join("");
  return {aph:li("aph",RPS.aph),apz:li("apz",RPS.apz),vis:vi};
}
function rpLier(z){
  z.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const [k,i]=b.dataset.del.split(":");rpPrendre();RPS[k].splice(+i,1);rpAff(z)});
  z.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{rpPrendre();RPS[b.dataset.add].push({});rpAff(z)});
}
function rpPrendre(){if(!$("#rpl"))return;const L=rpLignes();RPS.aph=L.aph;RPS.apz=L.apz;RPS.vis=L.visites}
function rpAff(){
  const E=rpEdLignes();
  $("#rpl").innerHTML=`<h4>1. Animations pédagogiques</h4>
   <b>APH — Animation Pédagogique Hebdomadaire du collège (${RPS.aph.length})</b>${E.aph}<button class="sec sm" type="button" data-add="aph">+ Ajouter une APH</button>
   <p style="margin-top:12px"><b>APZ — Animation Pédagogique de Zone (${RPS.apz.length})</b></p>${E.apz}<button class="sec sm" type="button" data-add="apz">+ Ajouter une APZ</button>
   <h4 style="margin-top:16px">2. Visites effectuées (${RPS.vis.length})</h4>${E.vis}<button class="sec sm" type="button" data-add="vis">+ Ajouter une visite</button>`;
  rpLier($("#rpl"));
}
async function aeRapport(){
  const z=$("#zone");
  if(!AE.cur){ /* censeur / directeur : lecture seule */
    z.innerHTML=`<div class="card"><h3>Rapports des animateurs</h3>${rpSelSem("rps")}</div><div id="rpv"></div>`;
    const ch=()=>{const s=+$("#rps").value;rpSemSauve(s);rpLecturePage($("#rpv"),s,AE.cens[0].etablissement_id,false)};
    $("#rps").onchange=ch;ch();return;
  }
  z.innerHTML=`<div class="card"><h3>Rapport semestriel de l'animateur</h3>${rpSelSem("rps")}</div><div id="rpe"></div><div id="rpv"></div>`;
  const ch=()=>{const s=+$("#rps").value;rpSemSauve(s);aeRapportEd(s);rpLecturePage($("#rpv"),s,AE.cur.etablissement_id,false,AE.cur.matiere)};
  $("#rps").onchange=ch;ch();
}
async function aeRapportEd(sem){
  const E=$("#rpe"),c=AE.cur;E.innerHTML='<div class="card">Chargement…</div>';
  try{
    await chargerMat(c.matiere);
    const r=await rpc("rap_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_semestre:sem});if(!r.ok)throw new Error(r.message||"Erreur");
    const rp=r.rapport||{},ens=r.enseignants||[];
    RPS.aph=rp.aph||[];RPS.apz=rp.apz||[];RPS.vis=rp.visites||[];
    const defD=ens.filter(x=>x.difficultes).map(x=>"• "+x.nom+" : "+x.difficultes).join("\n"),defB=ens.filter(x=>x.besoins).map(x=>"• "+x.nom+" : "+x.besoins).join("\n");
    const maxS=(()=>{const t=new Date().toISOString().slice(0,10);let m=1;SEMAINES_REF.forEach(w=>{if(w[1]<=t)m=w[0]});return m})();
    E.innerHTML=`<div class="card"><p>${rp.statut==="publie"?'<span class="tag t-ok">publié</span> Visible par le censeur, le directeur et la hiérarchie.':rp.statut?'<span class="tag" style="background:#888">brouillon</span>':'<span class="tag" style="background:#888">nouveau</span>'}</p>
      <div id="rpl"></div>
      <h4 style="margin-top:16px">3 et 4. Programme et résultats (calculés automatiquement)</h4>
      <p class="mut">Les taux d'exécution viennent des points validés ; les résultats viennent des statistiques validées de ce semestre (onglet « Statistiques »).</p>
      <label>Point d'exécution arrêté à la semaine n°</label><input id="rpw" inputmode="numeric" value="${(rp.auto&&rp.auto.lim)||maxS}" style="width:90px">
      <button class="sec" id="rpa">Calculer / actualiser</button><div id="rpau"></div>
      <h4 style="margin-top:16px">5. Difficultés rencontrées</h4>
      <p class="mut">${ens.filter(x=>x.difficultes).length} enseignant(s) ont renseigné leurs difficultés. Votre synthèse :</p>
      <textarea id="rpd" rows="5">${esc(rp.difficultes!=null?rp.difficultes:defD)}</textarea>
      <h4 style="margin-top:16px">6. Besoins en matériels didactiques et pédagogiques</h4>
      <p class="mut">${ens.filter(x=>x.besoins).length} enseignant(s) ont renseigné leurs besoins. Votre synthèse :</p>
      <textarea id="rpb" rows="5">${esc(rp.besoins!=null?rp.besoins:defB)}</textarea>
      ${ens.length?"":'<p class="mut">Aucun enseignant n\'a encore saisi ses besoins (bouton « Besoins et difficultés du semestre » dans son espace).</p>'}
      <div style="margin-top:12px"><button class="sec" id="rps1">Enregistrer le brouillon</button><button class="ok" id="rps2">Publier le rapport</button>${rp.statut==="publie"?'<button class="sec" id="rps3">Retirer la publication</button>':""}</div>
      <div><button class="sec" id="rpp">Aperçu / PDF</button><button class="sec" id="rpwa">Partager sur WhatsApp</button></div><div id="rpm"></div></div>`;
    rpAff();
    let auto=rp.auto&&rp.auto.prog?rp.auto:null;
    const aff=()=>{$("#rpau").innerHTML=auto?`<p class="mut">${auto.prog.length} ligne(s) de programme · ${auto.res.length} ligne(s) de résultats calculée(s).</p>`:'<p class="mut">Pas encore calculé.</p>'};
    const calc=async()=>{const lim=Math.max(1,parseInt($("#rpw").value,10)||maxS);try{auto=await rpAuto(c,sem,lim);aff()}catch(e){note($("#rpm"),e.message)}};
    $("#rpa").onclick=calc;aff();if(!auto)await calc();
    const donnees=()=>{rpPrendre();return {aph:RPS.aph.filter(x=>x.date||x.theme),apz:RPS.apz.filter(x=>x.date||x.theme),visites:RPS.vis.filter(x=>x.date||x.visiteur||x.remarques),difficultes:$("#rpd").value,besoins:$("#rpb").value,auto:auto||{}}};
    const sauver=async pub=>{const d=donnees();
      try{const q=await rpc("rap_sauver",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_semestre:sem,p_aph:d.aph,p_apz:d.apz,p_visites:d.visites,p_difficultes:d.difficultes,p_besoins:d.besoins,p_auto:d.auto,p_publier:pub});
        if(q&&q.ok===false)throw new Error(q.message);note($("#rpm"),pub?"Rapport publié : visible par le censeur, le directeur et la hiérarchie.":"Brouillon enregistré.","ok");setTimeout(()=>aeRapport(),900)}
      catch(e){note($("#rpm"),e.message)}};
    $("#rps1").onclick=()=>sauver(false);
    $("#rps2").onclick=()=>{if(confirm("Publier le rapport ? Le censeur, le directeur et la hiérarchie pourront le lire."))sauver(true)};
    if($("#rps3"))$("#rps3").onclick=()=>{if(confirm("Retirer la publication (le rapport redevient un brouillon) ?"))sauver(false)};
    $("#rpp").onclick=()=>dvImprimer(rpTitre(c.matiere,c.etablissements.nom,sem),rpHTML(donnees(),c.matiere,c.etablissements.nom,sem));
    $("#rpwa").onclick=()=>{const d=donnees(),a=d.auto||{};
      const t="RAPPORT DU SEMESTRE "+sem+" — "+c.etablissements.nom+" — "+(NOM_MAT[c.matiere]||c.matiere)+"\n\n• APH : "+d.aph.length+" · APZ : "+d.apz.length+" · Visites : "+d.visites.length+
        (a.prog&&a.prog.length?"\n\nProgramme :\n"+a.prog.map(p=>"- "+p.classe+" ("+p.ens+") : "+rpPct(p.realise)+" réalisé sur "+rpPct(p.prevu)+" prévu").join("\n"):"")+
        (d.difficultes?"\n\nDifficultés :\n"+d.difficultes:"")+(d.besoins?"\n\nBesoins :\n"+d.besoins:"");
      window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank")};
  }catch(e){E.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><p class="mut">Si le message parle d'une fonction absente, exécutez supabase-ajout43.sql dans Supabase.</p></div>`}
}

/* ================= lecture (équipe, IC/CP/Inspecteur, Direction) ================= */
async function rpLecturePage(Z,sem,etab,filtres,exclMat){
  Z.innerHTML='<div class="card">Chargement…</div>';
  try{
    const r=await rpc("rap_lecture",{p_semestre:sem,p_etab:etab||null});if(r&&r.ok===false)throw new Error(r.message);
    let L=r.liste||[];if(exclMat&&!filtres)L=L.filter(x=>x.matiere!==exclMat);
    const titre=exclMat&&!filtres?"Rapports des autres disciplines du collège":"Rapports publiés";
    const corps=F=>F.length?F.map((x,i)=>`<details style="margin:8px 0"><summary><b>${esc(x.etablissement)} · ${esc(NOM_MAT[x.matiere]||x.matiere)}</b> <span class="mut">(publié le ${rpDate(String(x.publie_le).slice(0,10))})</span></summary>${rpHTML(x,x.matiere,x.etablissement,sem)}<button class="sec sm" data-pr="${i}">Imprimer / PDF</button></details>`).join(""):'<p class="mut">Aucun rapport publié pour ce semestre.</p>';
    const lier=F=>Z.querySelectorAll("[data-pr]").forEach(b=>b.onclick=()=>{const x=F[+b.dataset.pr];dvImprimer(rpTitre(x.matiere,x.etablissement,sem),rpHTML(x,x.matiere,x.etablissement,sem))});
    if(!filtres){Z.innerHTML=`<div class="card"><h3>${titre} — Semestre ${sem}</h3><div id="rpc">${corps(L)}</div></div>`;lier(L);return}
    const etabs=[...new Map(L.map(x=>[x.etablissement_id,x.etablissement])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"fr",{numeric:true}));
    const mats=[...new Set(L.map(x=>x.matiere))];
    Z.innerHTML=`<div class="card"><h3>${titre} — Semestre ${sem}</h3><p>${L.length} rapport(s) dans ${etabs.length} collège(s).</p>
      <label>Collège</label><select id="rfe"><option value="">Tous</option>${etabs.map(e=>`<option value="${e[0]}">${esc(e[1])}</option>`).join("")}</select>
      <label>Discipline</label><select id="rfm"><option value="">Toutes</option>${mats.map(m=>`<option value="${m}">${esc(NOM_MAT[m]||m)}</option>`).join("")}</select></div><div class="card" id="rpc"></div>`;
    const maj=()=>{const e=$("#rfe").value,m=$("#rfm").value,F=L.filter(x=>(!e||x.etablissement_id===e)&&(!m||x.matiere===m));$("#rpc").innerHTML=corps(F);lier(F)};
    $("#rfe").onchange=maj;$("#rfm").onchange=maj;maj();
  }catch(e){Z.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><p class="mut">Si le message parle d'une fonction absente, exécutez supabase-ajout43.sql dans Supabase.</p></div>`}
}
function rpPageHaute(){
  const z=$("#zone");z.innerHTML=`<div class="card"><h3>Rapports semestriels des animateurs</h3>${rpSelSem("rhs")}</div><div id="rhl"></div>`;
  const ch=()=>{const s=+$("#rhs").value;rpSemSauve(s);rpLecturePage($("#rhl"),s,null,true,null)};
  $("#rhs").onchange=ch;ch();
}
const _encEcran77=encEcran;
encEcran=function(){
  _encEcran77();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="rap"]')){const b=document.createElement("button");b.dataset.t="rap";b.textContent="Rapports";
    b.onclick=()=>{ENC.tab="rap";encOnglet()};const p=t.querySelector('[data-t="com"]');p?p.before(b):t.appendChild(b)}
};
const _encOnglet77=encOnglet;
encOnglet=function(){
  if(ENC.tab!=="rap")return _encOnglet77();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="rap"));
  rpPageHaute();
};
const _dirEcran77=dirEcran;
dirEcran=function(){
  _dirEcran77();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="rap"]')){const b=document.createElement("button");b.dataset.t="rap";b.textContent="Rapports";
    b.onclick=()=>{DIR.tab="rap";dirOnglet()};const p=t.querySelector('[data-t="dv"]');p?p.after(b):t.appendChild(b)}
};
const _dirOnglet77=dirOnglet;
dirOnglet=function(){
  if(DIR.tab!=="rap")return _dirOnglet77();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="rap"));
  rpPageHaute();
};
