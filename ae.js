/* ====== AE ====== */
let AE={aff:[],cens:[],cur:null,tab:"valider",sem:semDefaut()};
async function aeDemarrer(){
  app.innerHTML='<div class="card">Chargement…</div>';
  try{
    const em=encodeURIComponent(sess.email);
    const [a,c]=await Promise.all([
      rest("affectations?select=id,nom,matiere,etablissement_id,etablissements(nom)&email=eq."+em+"&order=matiere"),
      rest("censeurs?select=email,whatsapp,role,etablissement_id,etablissements(nom)&email=eq."+em)]);
    if(!a.length&&!c.length){app.innerHTML=`<div class="card"><div class="msg err">Cette adresse (${esc(sess.email)}) n'est pas encore enregistrée. Demandez à votre censeur de vous ajouter comme AE.</div><button id="d">Se déconnecter</button></div>`;$("#d").onclick=deconnexion;return}
    AE.aff=a;AE.cens=c;AE.cur=a[0]||null;AE.tab=a.length?"valider":"aes";aeEcran();
  }catch(e){
    if(e.status===401){saveSess(null);return connexionRole("ae")}
    app.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><button id="d">Retour</button></div>`;$("#d").onclick=accueil;
  }
}
function aeEcran(){
  const c=AE.cur;
  const tabs=[];
  if(AE.aff.length)tabs.push(["valider","À valider"],["saisir","Saisir pour un collègue"],["ens","Enseignants"],["stats","Statistiques"]);
  if(AE.cens.length)tabs.push(["suivi","Suivi du collège"]);
  if(AE.cens.length)tabs.push(["synth","Synthèse mensuelle"],["cstats","Stats du collège"],["merite","Enseignants méritants"]);
  if(AE.cens.length)tabs.push(["aes",AE.cens.some(x=>x.role==="DIRECTEUR")?"AE et censeurs":"AE du collège"]);
  if(AE.aff.length||AE.cens.some(x=>x.role==="DIRECTEUR"))tabs.push(["jou","Journal"]);
  tabs.push(["com","Communiqués"]);
  if(!tabs.some(t=>t[0]===AE.tab))AE.tab=tabs[0][0];
  app.innerHTML=`<div class="card"><div class="row" style="align-items:center"><div style="flex:3"><h2>${c?"AE "+esc(c.matiere):(AE.cens.some(x=>x.role==="DIRECTEUR")?"Directeur":"Censeur")}</h2><div class="mut">${esc(c?c.etablissements.nom:AE.cens[0].etablissements.nom)} · ${esc(sess.email)}</div></div>
  <button class="sec sm" id="q" style="flex:0 0 auto">Quitter</button></div>
  ${blocSemaine()}${blocGuide(c?"ae":"cens")}
  ${AE.aff.length>1?`<label>Discipline / collège</label><select id="sa">${AE.aff.map((a,i)=>`<option value="${i}" ${a.id===c.id?"selected":""}>${esc(a.matiere)} – ${esc(a.etablissements.nom)}</option>`).join("")}</select>`:""}
  ${c?`<label id="lsem">Semaine n°</label><div class="row"><input id="sem" inputmode="numeric" value="${esc(AE.sem)}" style="flex:2"><button id="oksem" class="sec" style="margin:0">Afficher</button></div>`:""}</div>
  <div class="tabs">${tabs.map(t=>`<button data-t="${t[0]}">${t[1]}</button>`).join("")}</div>
  <div id="zone"></div>`;
  $("#q").onclick=deconnexion;
  if($("#sa"))$("#sa").onchange=e=>{AE.cur=AE.aff[+e.target.value];aeEcran()};
  if($("#sem")){const majSem=()=>{AE.sem=$("#sem").value;semSauve(AE.sem);aeOnglet()};
    $("#oksem").onclick=majSem;$("#sem").onkeydown=e=>{if(e.key==="Enter")majSem()};}
  document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{AE.tab=b.dataset.t;aeOnglet()});
  aeOnglet();
}
function aeOnglet(){
  { const l=$("#lsem");if(l)l.textContent=AE.tab==="saisir"?"1. Semaine n° (puis touchez Afficher)":"Semaine n°"; }
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t===AE.tab));
  ({valider:aeValider,saisir:aeSaisir,ens:aeEns,aes:censAE,suivi:dirSuivi,stats:aeStats,cstats:censStats,merite:merCollege,synth:censSynthese,jou:aeJournal,com:aeCom})[AE.tab]();
}
const semAE=()=>{const s=parseInt(AE.sem,10);return s>=1&&s<=45?s:null};
async function aeValider(){
  const z=$("#zone"),s=semAE();
  if(!s){z.innerHTML='<div class="msg err">Indiquez une semaine entre 1 et 45</div>';return}
  z.innerHTML='<div class="card">Chargement…</div>';
  try{
    const c=AE.cur;
    const [rows,ens,cls]=await Promise.all([
      rest(`soumissions?select=*,enseignants(nom,matricule)&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&semaine=eq.${s}&order=statut,classe_formulaire`),
      rest(`enseignants?select=id,nom,matricule,whatsapp&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&actif=eq.true&order=nom`),
      rest(`classes_enseignant?select=enseignant_id,classe_code,division,classe_formulaire&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}`).catch(()=>[])]);
    await chargerMat(c.matiere);
    { // points d'une classe retirée à l'enseignant : ignorés (classe ajoutée par erreur)
      const dec=new Map();cls.forEach(x=>{if(!dec.has(x.enseignant_id))dec.set(x.enseignant_id,[]);dec.get(x.enseignant_id).push(x)});
      for(let i=rows.length-1;i>=0;i--){const r=rows[i],L=dec.get(r.enseignant_id);
        if(L&&!L.some(x=>(x.classe_code===r.classe_code&&normDiv(x.division)===normDiv(r.division))||(x.classe_formulaire&&x.classe_formulaire===r.classe_formulaire&&normDiv(x.division)===normDiv(r.division))))rows.splice(i,1)} }
    const aveccpt=new Set(rows.map(r=>r.enseignant_id));
    const sans=ens.filter(e=>!aveccpt.has(e.id));
    const att=rows.filter(r=>r.statut==="en_attente");
    z.innerHTML=`<div class="card"><h3>Semaine ${s}</h3>
      <p class="mut">${att.length} à valider · ${rows.filter(r=>r.statut==="valide").length} validé(s) · ${sans.length} enseignant(s) sans point</p>
      ${att.length?'<button class="ok" id="tout">Tout valider ('+att.length+')</button>':""}
      ${rows.length?'<div class="mut" style="margin-top:8px">Télécharger le point de la semaine :</div><button class="sec sm" id="dlx">Excel</button><button class="sec sm" id="dlp">PDF</button>':""}<div id="alr"></div><div id="niv"></div><div id="m"></div></div>
      ${rows.map(carteSoum).join("")}
      ${carteSans(ens,rows,cls,s,c.matiere)}`;
    if($("#tout"))$("#tout").onclick=()=>majStatut(att.map(a=>a.id),"valide");
    plusAE(c,s,rows,sans);plusNiveaux(rows,sans);
    if($("#dlx"))$("#dlx").onclick=()=>aePointExcel(rows,sans,s);
    if($("#dlp"))$("#dlp").onclick=()=>aePointPDF(rows,sans,s);
    z.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>majStatut([b.dataset.v],"valide"));
    z.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>majStatut([b.dataset.r],"rejete"));
    z.querySelectorAll("[data-e]").forEach(b=>b.onclick=async()=>{
      const r=rows.find(x=>x.id===b.dataset.e);const box=$("#ed-"+r.id);await chargerMat(r.matiere);
      await nbgCharger("ae");const dx=document.getElementById("dvx-"+r.id);if(dx)dx.remove();box.insertAdjacentHTML("beforebegin",dvEditeur(r));
      if(r.coches&&REF_MAT[r.matiere]){
        composantCoches({mat:r.matiere,classe:r.classe_code,coches:r.coches,date:r.date_situation,dateFixe:true,motif:r.motif,el:box,bouton:"Enregistrer et valider",
          onSave:async x=>{
            try{await dvAppliquer(r);await rest("soumissions?id=eq."+r.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:{taux_prevu:x.prevu,taux_realise:x.realise,ecart:x.ecart,etat:x.etat,motif:x.motif,coches:x.coches,statut:"valide"}});aeValider()}
            catch(e){note($("#ckm"),e.message)}
          }});
        return;
      }
      box.innerHTML=`<div class="row"><div><label>Prévu %</label><input id="p-${r.id}" value="${r.taux_prevu}"></div><div><label>Réalisé %</label><input id="r-${r.id}" value="${r.taux_realise}"></div></div>
      <label>Motif</label><input id="mo-${r.id}" value="${esc(r.motif)}"><button class="ok sm" id="sv-${r.id}">Enregistrer et valider</button>`;
      $("#sv-"+r.id).onclick=async()=>{
        const pv=num($("#p-"+r.id).value),rl=num($("#r-"+r.id).value),mo=$("#mo-"+r.id).value.trim();
        if(pv==null||rl==null||pv<0||pv>100||rl<0||rl>100)return note($("#m"),"Taux entre 0 et 100");
        const et=evaluerStatut(pv,rl);if((et.statut==="retard"||et.statut==="non_commence"||et.ecart<0)&&!mo)return note($("#m"),"Motif obligatoire : le réalisé est en dessous du prévu");
        try{await dvAppliquer(r);await rest("soumissions?id=eq."+r.id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:{taux_prevu:pv,taux_realise:rl,ecart:et.ecart,etat:et.statut,motif:mo,statut:"valide"}});aeValider()}
        catch(e){note($("#m"),e.message)}
      };
    });
    z.querySelectorAll("[data-saisir]").forEach(b=>b.onclick=()=>{AE.pre=b.dataset.saisir;AE.tab="saisir";aeOnglet()});
  }catch(e){z.innerHTML=`<div class="msg err">${esc(e.message)}</div>`}
}

/* ---- v60 : classes de chaque enseignant + relance classe par classe ---- */
const clsNomAE=(mat,code)=>{const x=listeClasses(mat).find(y=>y.code===code);return x?x.nom:code};
const clsLibAE=(mat,code,dv)=>clsNomAE(mat,code)+(dv?" "+dv:"");
/* v69 : une classe = une série précise (2nde A2, 2nde B...) */
const clsLib2=(mat,x)=>x.classe_formulaire?x.classe_formulaire+(x.division?" "+x.division:""):clsLibAE(mat,x.classe_code,x.division);
const cleDecl=x=>x.classe_formulaire?"F|"+x.classe_formulaire+"|"+normDiv(x.division):"C|"+x.classe_code+"|"+normDiv(x.division);
const cleEnv=rows=>{const s=new Set();rows.filter(r=>r.statut!=="rejete").forEach(r=>{s.add(r.enseignant_id+"|C|"+r.classe_code+"|"+normDiv(r.division));if(r.classe_formulaire)s.add(r.enseignant_id+"|F|"+r.classe_formulaire+"|"+normDiv(r.division))});return s};
const PREF_FORM={"6ème":"6E","5ème":"5E","4ème":"4E","3ème":"3E"};
function optsForm(mat){
  const niv=listeClasses(mat)||[];if(!niv.length)return FORM_CLASSES;
  const pre=f=>PREF_FORM[f]||(f.indexOf("2nde")===0?"2NDE":f.indexOf("1ère")===0?"1ERE":"TLE");
  const r=FORM_CLASSES.filter(f=>{const L=niv.filter(x=>x.code.indexOf(pre(f))===0);if(!L.length)return false;const ser=f.split(" ")[1]||"";
    if(ser==="STT"||ser==="STI")return L.some(x=>(x.code.split("_")[1]||"").indexOf("ST")>=0);return true});
  return r.length?r:FORM_CLASSES;
}
function progCode(mat,fc){
  if(PREF_FORM[fc])return PREF_FORM[fc];
  const niv=listeClasses(mat)||[],pre=fc.indexOf("2nde")===0?"2NDE":fc.indexOf("1ère")===0?"1ERE":"TLE";
  const ser=(fc.split(" ")[1]||"").replace("A2","A"),L=niv.filter(x=>x.code.indexOf(pre)===0);
  const m=L.find(x=>(x.code.split("_")[1]||"").indexOf(ser)>=0);
  return (m||L[0]||{code:pre}).code;
}
function msgRelance(nom,s,libs){
  return "Mr/Mme "+nom+", merci d'envoyer votre point de progression de la semaine "+s+(libs&&libs.length?" pour "+(libs.length>1?"les classes":"la classe")+" : "+libs.join(", "):"")+" sur la plateforme : "+SITE_URL+"\nPensez à cocher aussi toutes les séquences déjà exécutées, pas seulement celles de cette semaine. Merci.";
}
function carteSans(ens,rows,cls,s,mat){
  const envoye=cleEnv(rows);
  const aEnvoye=new Set(rows.map(r=>r.enseignant_id));
  const L=[];
  ens.forEach(e=>{
    const dec=cls.filter(x=>x.enseignant_id===e.id);
    if(!dec.length){if(!aEnvoye.has(e.id))L.push({e,dec:false,manq:[]});return}
    const manq=dec.filter(x=>!envoye.has(e.id+"|"+cleDecl(x)));
    if(manq.length)L.push({e,dec:true,manq,tout:manq.length===dec.length&&!aEnvoye.has(e.id)});
  });
  if(!L.length)return "";
  const bt=(e,libs,txt)=>`<a href="${lienWA(e.whatsapp,msgRelance(e.nom,s,libs))}" target="_blank" rel="noopener"><button class="ok sm" type="button">${txt}</button></a>`;
  return `<div class="card"><h3>Sans point cette semaine</h3>
  <p class="mut">Les classes de chaque collègue se renseignent dans l'onglet « Enseignants ».</p>
  ${L.map(({e,dec,manq})=>{
    const libs=manq.map(x=>clsLib2(mat,x));
    return `<div style="padding:8px 0;border-top:1px solid var(--br)"><b>${esc(e.nom)}</b> ${aEnvoye.has(e.id)?'<span class="mut">a déjà envoyé d\'autres classes</span>':`<span class="mut" data-der="${e.id}"></span>`}<br>
    ${dec?manq.map((x,i)=>`<div style="margin:4px 0">• ${esc(libs[i])} ${bt(e,[libs[i]],"Relancer pour cette classe")}</div>`).join(""):'<span class="mut">Classes non renseignées</span><br>'}
    <button class="sec sm" data-saisir="${e.id}">Saisir pour lui</button> ${bt(e,dec?libs:[],dec&&manq.length>1?"Relancer pour toutes ("+manq.length+")":"Relancer")}</div>`}).join("")}</div>`;
}

function carteSoum(r){
  const en=r.enseignants||{};
  return `<div class="card ${clsNiveau(r)}"><div class="row" style="align-items:center"><div style="flex:3"><b>${esc(en.nom)}</b><div class="mut">${esc(r.classe_formulaire)} ${esc(r.division)}${r.saisi_par==="ae"?" · saisi par l'AE":""}</div></div>
  <div style="flex:0 0 auto"><span class="tag t-${r.statut}">${STAT[r.statut]}</span></div></div>
  <p>Réalisé <b>${r.taux_realise}%</b> / prévu ${r.taux_prevu}% · écart ${r.ecart>0?"+":""}${r.ecart} <span class="tag t-${r.etat}">${ETAT[r.etat]||""}</span>${tagAlerte(r)}</p>
  ${r.motif?`<p class="mut">Motif : ${esc(r.motif)}</p>`:""}
  <div id="ed-${r.id}"></div>
  ${r.statut!=="valide"?`<button class="ok sm" data-v="${r.id}">Valider</button>`:""}<button class="sec sm" data-e="${r.id}">Corriger</button><button class="sec sm" data-crb="${r.id}" data-en="${r.enseignant_id}" data-cc="${esc(r.classe_code)}" data-dv="${esc(r.division)}">Courbe</button>${r.statut!=="rejete"?`<button class="ko sm" data-r="${r.id}">Rejeter</button>`:""}</div>`;
}

/* ---- Téléchargement du point de la semaine (collège + discipline de l'AE) ---- */
function aePointDonnees(rows,sans,s){
  { const m=new Map();rows.forEach(r=>{const k=[r.enseignant_id||(r.enseignants||{}).nom,r.classe_code,normDiv(r.division)].join("|"),o=m.get(k);if(!o||(r.statut==="valide"&&o.statut!=="valide")||(r.statut===o.statut&&String(r.maj_le||"")>String(o.maj_le||"")))m.set(k,r)});rows=[...m.values()]; }
  const c=AE.cur,etab=c.etablissements.nom,mat=NOM_MAT[c.matiere]||c.matiere;
  const tri=rows.slice().sort((x,y)=>String((x.enseignants||{}).nom||"").localeCompare(String((y.enseignants||{}).nom||""))||String(x.classe_formulaire).localeCompare(String(y.classe_formulaire)));
  const L=tri.map(r=>{const en=r.enseignants||{};return [en.nom||"",en.matricule||"",(r.classe_formulaire||"")+" "+(r.division||""),r.taux_prevu,r.taux_realise,r.ecart,ETAT[r.etat]||"",STAT[r.statut]||"",r.motif||""]});
  const nv=rows.filter(r=>r.statut==="valide").length;
  return {etab,mat,s,L,sans:sans.map(e=>e.nom),nv,total:rows.length,periode:(typeof periodeSemaine==="function"?periodeSemaine(s):"")};
}
const AE_ENT=["Enseignant","Matricule","Classe","Taux prévu (%)","Taux réalisé (%)","Écart (points)","Situation","Statut","Motif"];
function aePointExcel(rows,sans,s){
  const D=aePointDonnees(rows,sans,s);
  const H=v=>({v,s:3}),C=v=>({v,s:2});
  const t=[{v:[{v:"Point de la semaine "+D.s+" — "+D.etab+" — "+D.mat,s:5}],h:24},[D.periode],[D.nv+" point(s) validé(s) sur "+D.total],[],
    {v:AE_ENT.map(H),h:32}].concat(D.L.map(l=>({v:l.map(C),h:22})));
  if(D.sans.length){t.push([]);t.push(["Enseignants sans point cette semaine : "+D.sans.join(", ")])}
  t.push([]);t.push(["Établi par : "+sess.email]);
  telechargerBlob(classeurXLSX([{nom:"Point de la semaine",rows:t,larg:[28,12,16,12,12,12,14,12,36],fusions:["A1:I1"]}]),"Point-"+slug(D.etab)+"-"+slug(D.mat)+"-S"+D.s+".xlsx");
}
function aePointPDF(rows,sans,s){
  const D=aePointDonnees(rows,sans,s);
  let h='<div style="text-align:center;margin-bottom:10px"><div style="font-size:18px;font-weight:700">Point de la semaine '+D.s+'</div><div style="font-weight:700">'+esc(D.etab)+' — '+esc(D.mat)+'</div><div style="font-size:11px">'+esc(D.periode)+' · '+D.nv+' point(s) validé(s) sur '+D.total+'</div></div>';
  h+='<table class="te" style="font-size:11px"><thead><tr>'+AE_ENT.map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+D.L.map(l=>'<tr>'+l.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  if(D.sans.length)h+='<div style="margin-top:8px"><b>Enseignants sans point :</b> '+D.sans.map(esc).join(", ")+'</div>';
  h+='<div class="sign"><div>Établi par<br>'+esc(sess.email)+'</div><div>Le Chef d\'établissement</div></div>';
  $("#rapport").innerHTML=h;
  const st=document.createElement("style");st.id="pg-land";st.textContent="@page{size:A4 "+orientAuto()+";margin:10mm}";document.head.appendChild(st);
  const ancien=document.title;document.title="Point-"+slug(D.etab)+"-S"+D.s;
  document.body.classList.add("mode-rapport");
  const fin=()=>{document.body.classList.remove("mode-rapport");document.title=ancien;const e=document.getElementById("pg-land");if(e)e.remove();window.removeEventListener("afterprint",fin)};
  window.addEventListener("afterprint",fin);
  setTimeout(()=>window.print(),50);
}
async function majStatut(ids,st){
  try{
    for(let i=0;i<ids.length;i+=20){
      const lot=ids.slice(i,i+20);
      await rest("soumissions?id=in.("+lot.join(",")+")",{method:"PATCH",headers:{Prefer:"return=minimal"},body:{statut:st}});
    }
    aeValider();
  }catch(e){note($("#m"),e.message)}
}
function lienWA(n,t){return "https://wa.me/229"+tel(n)+"?text="+encodeURIComponent(t)}

async function aeSaisir(){
  const z=$("#zone"),c=AE.cur;
  await chargerMat(c.matiere);
  if(!listeClasses(c.matiere).length){z.innerHTML='<div class="msg err">Discipline non prise en charge.</div>';return}
  z.innerHTML='<div class="card">Chargement…</div>';
  try{
    const ens=await rest(`enseignants?select=id,nom,matricule&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&actif=eq.true&order=nom`);
    if(!ens.length){z.innerHTML='<div class="msg info">Ajoutez d\'abord vos collègues dans l\'onglet « Enseignants ».</div>';return}
    z.innerHTML=`<div class="card"><h3>Saisir le point d'un collègue</h3>
    <label>2. Enseignant</label><select id="en">${ens.map(e=>`<option value="${e.id}" ${AE.pre===e.id?"selected":""}>${esc(e.nom)}</option>`).join("")}</select>
    <label>3. Classe (niveau)</label><select id="cl">${listeClasses(c.matiere).map(x=>`<option value="${x.code}">${esc(x.nom)}</option>`).join("")}</select>
    <div class="row"><div><label>4. Numéro de la classe</label><select id="dv">${Array.from({length:15},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join("")}</select></div>
    <div><label>5. Classe dans le formulaire de la Direction <span class="mut">(doit correspondre au niveau choisi en 3)</span></label><select id="fc">${FORM_CLASSES.map(x=>`<option>${x}</option>`).join("")}</select></div></div>
    <label>6. Contrôlez, puis ouvrez les notions</label><p class="mut" id="rec"></p>
    <button id="ouv">Ouvrir les notions</button><div id="m"></div></div><div id="ck"></div>`;
    const sw=SEMAINES_REF.find(x=>x[0]===+AE.sem);
    const rec=()=>{const nv=$("#cl").selectedOptions[0].textContent;$("#rec").innerHTML="Semaine "+esc(AE.sem)+(sw?" ("+esc(periodeSemaine(+AE.sem))+")":"")+" · <b>"+esc($("#en").selectedOptions[0].textContent)+"</b> · "+esc(nv)+" · classe n° "+$("#dv").value+" · formulaire : "+esc($("#fc").value)};
    const majFc=()=>{$("#fc").value=formDefaut($("#cl").value);rec()};majFc();$("#cl").onchange=majFc;["en","dv","fc"].forEach(i=>$("#"+i).onchange=rec);
    $("#ouv").onclick=async()=>{
      const eid=$("#en").value,code=$("#cl").value,dv=normDiv($("#dv").value),fc=$("#fc").value;
      if(!classeCoherente(code,fc))return note($("#m"),"Incohérence : vous avez choisi « "+$("#cl").selectedOptions[0].textContent+" » au point 3 mais « "+fc+" » au point 5. Corrigez avant de continuer.");
      let C={},motif="";
      try{
        const prev=await rest(`soumissions?select=coches,motif&enseignant_id=eq.${eid}&classe_code=eq.${encodeURIComponent(code)}&division=eq.${encodeURIComponent(dv)}&coches=not.is.null&order=semaine.desc&limit=1`);
        if(prev[0]&&prev[0].coches)C=prev[0].coches;
      }catch(e){}
      composantCoches({mat:c.matiere,classe:code,coches:C,motif,el:$("#ck"),bouton:"Enregistrer (déjà validé)",...(sw?{date:sw[2],dateFixe:true}:{}),
        onSave:async r=>{
          try{
            await rest("soumissions?on_conflict=enseignant_id,classe_code,division,semaine",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
              body:{enseignant_id:eid,etablissement_id:c.etablissement_id,matiere:c.matiere,classe_code:code,division:dv,classe_formulaire:fc,semaine:r.semaine,date_situation:r.date,
              taux_prevu:r.prevu,taux_realise:r.realise,ecart:r.ecart,etat:r.etat,motif:r.motif,coches:r.coches,statut:"valide",saisi_par:"ae",valide_le:new Date().toISOString(),valide_par:sess.email}});
            note($("#ckm"),"Enregistré et validé pour la semaine "+r.semaine,"good");
          }catch(e){note($("#ckm"),e.message)}
        }});
      $("#ck").scrollIntoView();
    };
  }catch(e){z.innerHTML=`<div class="msg err">${esc(e.message)}</div>`}
}

async function aeEns(){
  const z=$("#zone"),c=AE.cur;
  z.innerHTML='<div class="card">Chargement…</div>';
  try{
    const ens=await rest(`enseignants?select=id,nom,matricule,whatsapp,email&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&actif=eq.true&order=nom`);
    await chargerMat(c.matiere);await nbgCharger("ae");
    let cls=[],okCls=true;
    try{cls=await rest(`classes_enseignant?select=id,enseignant_id,classe_code,division,classe_formulaire&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&order=classe_code,division`)}catch(e){okCls=false}
    const niv=listeClasses(c.matiere);
    const blocCl=e=>!okCls?"":`<div style="margin-top:6px"><div class="mut">Classes tenues :</div>
      ${cls.filter(x=>x.enseignant_id===e.id).map(x=>`<button class="sec sm" type="button" data-cdel="${x.id}" title="Retirer cette classe">${esc(clsLib2(c.matiere,x))} ✕</button>`).join("")||'<span class="mut">aucune renseignée</span>'}
      <div class="row" style="align-items:center;margin-top:4px"><div style="flex:2"><select data-cn="${e.id}">${optsForm(c.matiere).map(f=>`<option>${esc(f)}</option>`).join("")}</select></div>
      <div style="flex:1"><select data-cd="${e.id}">${niv.length?nbgOpts(progCode(c.matiere,optsForm(c.matiere)[0]),""):""}</select></div>
      <div style="flex:0 0 auto"><button class="sec sm" type="button" data-cadd="${e.id}">+ Classe</button></div></div></div>`;
    z.innerHTML=`<div class="card"><h3>Ajouter un collègue</h3>
    <button class="sec" id="rec" type="button">📋 Choisir dans le recensement</button><div id="recz"></div>
    <label>Nom et prénoms</label><input id="n"><label>Matricule</label><input id="mt">
    <label>Numéro WhatsApp</label><input id="w" inputmode="tel"><label>E-mail (facultatif)</label><input id="e" type="email">
    <button id="ad">Ajouter et créer son code</button><div id="m"></div></div>
    <div class="card"><h3>Mes collègues (${ens.length})</h3>${ens.map(e=>`<div style="padding:8px 0;border-top:1px solid var(--br)"><b>${esc(e.nom)}</b> <span class="mut">${esc(e.matricule)} · ${esc(e.whatsapp)}</span><br>
    <button class="sec sm" data-code="${e.id}" data-n="${esc(e.nom)}" data-w="${esc(e.whatsapp)}">Nouveau code</button><button class="ko sm" data-del="${e.id}" data-n="${esc(e.nom)}">Retirer</button><div id="cd-${e.id}"></div>${blocCl(e)}</div>`).join("")||'<p class="mut">Aucun collègue pour l\'instant.</p>'}</div>`;
    $("#rec").onclick=async()=>{
      const z2=$("#recz");z2.innerHTML='<p class="mut">Chargement…</p>';
      try{
        const r=await rpc("candidats_recensement",{p_etab:c.etablissement_id,p_matiere:c.matiere}),L=r.liste||[];
        const dj=r.deja?" · "+r.deja+" déjà inscrit(s)":"";
        if(!L.length){z2.innerHTML='<p class="mut">Aucun enseignant du recensement à ajouter'+(r.deja?" ("+r.deja+" déjà inscrit(s))":"")+".</p>";return}
        z2.innerHTML=`<input id="rq" placeholder="Rechercher un nom…"><div class="mut" style="margin:4px 0">${L.length} enseignant(s) du recensement pas encore inscrit(s)${dj}</div><div id="rl" style="max-height:240px;overflow:auto"></div>`;
        const nz=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
        const rend=()=>{const q=nz($("#rq").value);
          $("#rl").innerHTML=L.map((p,i)=>({p,i})).filter(x=>!q||nz(x.p.nom+" "+x.p.prenoms).includes(q)).map(x=>`<button class="sec sm" type="button" data-ri="${x.i}" style="display:block;width:100%;text-align:left;margin:3px 0">${esc((x.p.nom+" "+x.p.prenoms).trim())} <span class="mut">${esc(x.p.statut||"")}</span></button>`).join("")||'<p class="mut">Aucun résultat.</p>';
          $("#rl").querySelectorAll("[data-ri]").forEach(bt=>bt.onclick=()=>{
            const p=L[+bt.dataset.ri];
            $("#n").value=(p.nom+" "+p.prenoms).trim();$("#mt").value=p.matricule||"";$("#w").value=p.whatsapp||"";$("#e").value=p.email||"";
            z2.innerHTML="";note($("#m"),"Informations reprises du recensement. Vérifiez le numéro WhatsApp, puis touchez « Ajouter et créer son code ».","good");
            $("#n").scrollIntoView({behavior:"smooth",block:"center"});
          });
        };
        $("#rq").oninput=rend;rend();
      }catch(e){z2.innerHTML=`<div class="msg err">${esc(/candidats_recensement/.test(e.message)?"Fonction manquante : lancez supabase-ajout31.sql dans Supabase.":e.message)}</div>`}
    };
    $("#ad").onclick=async()=>{
      const n=$("#n").value.trim(),mt=$("#mt").value.trim(),w=tel($("#w").value),em=$("#e").value.trim();
      if(n.length<3||!mt||w.length<8)return note($("#m"),"Nom, matricule et numéro WhatsApp sont obligatoires");
      try{
        const r=await rest("enseignants?select=id",{method:"POST",headers:{Prefer:"return=representation"},body:{etablissement_id:c.etablissement_id,matiere:c.matiere,matricule:mt,nom:n,whatsapp:w,email:em||null}});
        await donnerCode(r[0].id,n,w,true);
      }catch(e){note($("#m"),e.message.includes("duplicate")?"Ce matricule ou ce numéro existe déjà":e.message)}
    };
    z.querySelectorAll("[data-cn]").forEach(sel=>sel.onchange=()=>{const d=z.querySelector('[data-cd="'+sel.dataset.cn+'"]');d.innerHTML=nbgOpts(progCode(c.matiere,sel.value),"")});
    z.querySelectorAll("[data-cadd]").forEach(b=>b.onclick=async()=>{
      const id=b.dataset.cadd,fc=z.querySelector('[data-cn="'+id+'"]').value,code=progCode(c.matiere,fc),dv=normDiv(z.querySelector('[data-cd="'+id+'"]').value);
      try{await rest("classes_enseignant",{method:"POST",headers:{Prefer:"return=minimal"},body:{enseignant_id:id,classe_code:code,division:dv,classe_formulaire:fc}});aeEns()}
      catch(e){const m=String(e.message);if(m.includes("duplicate"))return alert("Cette classe est déjà indiquée.");if(m.includes("CLASSE_DEJA_ATTRIBUEE"))return alert("Impossible : "+m.replace(/^.*CLASSE_DEJA_ATTRIBUEE:\s*/,"")+". Une même classe ne peut pas être attribuée à deux enseignants de la même discipline. Retirez-la d'abord à l'autre enseignant.");alert(m)}
    });
    z.querySelectorAll("[data-cdel]").forEach(b=>b.onclick=async()=>{
      const x=cls.find(y=>String(y.id)===String(b.dataset.cdel));
      try{
        let n=0;
        if(x){try{const r=await rpc("points_classe_retiree",{p_ens:x.enseignant_id,p_code:x.classe_code,p_div:x.division||"",p_suppr:false});n=(r&&r.n)||0}catch(_){}}
        await rest("classes_enseignant?id=eq."+b.dataset.cdel,{method:"DELETE",headers:{Prefer:"return=minimal"}});
        if(n>0&&confirm("Cette classe avait "+n+" point(s) déjà envoyé(s). Les supprimer aussi du point du collège ?\n\nOK = supprimer (classe ajoutée par erreur)\nAnnuler = les garder"))
          await rpc("points_classe_retiree",{p_ens:x.enseignant_id,p_code:x.classe_code,p_div:x.division||"",p_suppr:true});
        aeEns();
      }catch(e){alert(e.message)}
    });
    z.querySelectorAll("[data-code]").forEach(b=>b.onclick=()=>donnerCode(b.dataset.code,b.dataset.n,b.dataset.w,false));
    z.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{
      if(!confirm("Retirer "+b.dataset.n+" ? Ses points déjà envoyés seront aussi supprimés."))return;
      try{await rest("enseignants?id=eq."+b.dataset.del,{method:"DELETE",headers:{Prefer:"return=minimal"}});aeEns()}catch(e){note($("#m"),e.message)}
    });
  }catch(e){z.innerHTML=`<div class="msg err">${esc(e.message)}</div>`}
}
async function donnerCode(id,nom,w,nouveau){
  const code=String(Math.floor(100000+Math.random()*900000));
  try{
    if(nouveau){
      let cp=null;try{cp=await rpc("copier_code",{p_ens:id})}catch(e){}
      if(cp&&cp.ok&&cp.copie){await aeEns();const m=$("#m");if(m)m.innerHTML=`<div class="msg good">${esc(nom)} a déjà un code (celui de ses autres collèges ou disciplines). Il utilisera <b>le même code</b> : il n'y a rien à lui envoyer, il choisira le collège après sa connexion.</div>`;return}
    }
    await rpc("definir_code",{p_ens:id,p_code:code});
    const txt=msgBienvenueEns(nom,w,code);
    const html=`<div class="msg good">Code de ${esc(nom)} : <b style="font-size:20px">${code}</b><br>Notez-le ou envoyez-le maintenant (il ne sera plus affiché).<br><a href="${lienWA(w,txt)}" target="_blank" rel="noopener"><button class="ok sm">Envoyer par WhatsApp</button></a></div>`;
    if(nouveau){await aeEns();const m=$("#m");if(m)m.innerHTML=html}
    else{const b=$("#cd-"+id);if(b)b.innerHTML=html}
  }catch(e){const m=$("#m");if(m)note(m,e.message)}
}


