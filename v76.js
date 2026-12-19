/* v76 : contenus notionnels des devoirs — propositions des enseignants, synthèse publiée par l'AE, lecture par la hiérarchie */
const DV_PER=[["S1D1","Semestre 1 · Devoir 1"],["S1D2","Semestre 1 · Devoir 2"],["S2D1","Semestre 2 · Devoir 1"],["S2D2","Semestre 2 · Devoir 2"]];
const dvPerNom=p=>(DV_PER.find(x=>x[0]===p)||[0,p])[1];
const dvPerLire=()=>{try{const v=localStorage.getItem("dv_per");return DV_PER.some(x=>x[0]===v)?v:"S1D1"}catch(_){return"S1D1"}};
const dvPerSauve=v=>{try{localStorage.setItem("dv_per",v)}catch(_){}};
const dvSelPer=id=>`<label>Période</label><select id="${id}">${DV_PER.map(x=>`<option value="${x[0]}" ${x[0]===dvPerLire()?"selected":""}>${x[1]}</option>`).join("")}</select>`;
const dvNomClasse=(mat,code)=>{const c=listeClasses(mat).find(x=>x.code===code);return c?c.nom:code};
/* programme : semaines de cours et notions, ordre officiel */
function dvProg(mat,classe){return refPour(mat,classe).filter(s=>s.type==="cours"&&s.items&&s.items.length)}
const dvCle=(w,t)=>w+"|"+t;
const dvLib=k=>{const i=k.indexOf("|");return {w:k.slice(0,i),t:k.slice(i+1)}};
const dvSem=w=>"S"+String(w).replace(/^S0?/,"");
/* liste de cases à cocher groupées par semaine ; coches = Set de clés */
function dvCases0(prog,coches,idp,compte){
  return prog.map(s=>`<details ${s.items.some((it,i)=>coches.has(dvCle(s.id,it)))?"open":""}><summary><b>${dvSem(s.id)}</b>${s.sa?" · "+esc(s.sa):""}</summary><ul>${s.items.map((it,i)=>{const k=dvCle(s.id,it),n=compte?compte.get(k):0;
    return `<li><input type="checkbox" class="${idp}" data-k="${esc(k)}" id="${idp}${s.id}-${i}" ${coches.has(k)?"checked":""}><label for="${idp}${s.id}-${i}">${esc(it)}${n?` <span class="tag" style="background:#e9b44c;color:#2b2000">×${n}</span>`:""}</label></li>`}).join("")}</ul></details>`).join("");
}
const dvCases=(...a)=>'<div class="ck">'+dvCases0(...a)+'</div>';
/* affichage en lecture : notions groupées par semaine */
function dvListe(notions){
  const g=new Map();notions.forEach(k=>{const {w,t}=dvLib(k);if(!g.has(w))g.set(w,[]);g.get(w).push(t)});
  const ws=[...g.keys()].sort((a,b)=>parseInt(a.replace(/\D/g,""),10)-parseInt(b.replace(/\D/g,""),10));
  return ws.map(w=>`<div style="margin:6px 0"><b>${dvSem(w)}</b><ul style="margin:2px 0 0 18px">${g.get(w).map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`).join("");
}
const dvTexte=(titre,items)=>titre+"\n"+items.map(x=>"\n"+x.classe+" :\n"+(()=>{const g=new Map();x.notions.forEach(k=>{const {w,t}=dvLib(k);if(!g.has(w))g.set(w,[]);g.get(w).push(t)});return [...g.keys()].sort((a,b)=>parseInt(a.replace(/\D/g,""),10)-parseInt(b.replace(/\D/g,""),10)).map(w=>"• "+dvSem(w)+" : "+g.get(w).join(" ; ")).join("\n")})()+(x.consigne?"\nRemarque : "+x.consigne:"")).join("\n");
function dvImprimer(titre,html){
  $("#rapport").innerHTML='<div style="text-align:center;margin-bottom:12px"><div style="font-size:18px;font-weight:700">'+esc(titre[0])+'</div><div style="font-weight:700">'+esc(titre[1])+'</div><div style="font-size:12px">'+esc(titre[2])+'</div></div>'+html;
  const st=document.createElement("style");st.id="pg-land";st.textContent="@page{size:A4 portrait;margin:12mm}";document.head.appendChild(st);
  const ancien=document.title;document.title=titre[0];document.body.classList.add("mode-rapport");
  const fin=()=>{document.body.classList.remove("mode-rapport");document.title=ancien;const e=document.getElementById("pg-land");if(e)e.remove();window.removeEventListener("afterprint",fin)};
  window.addEventListener("afterprint",fin);setTimeout(()=>window.print(),50);
}

/* ================= ENSEIGNANT ================= */
const _ensEcran76=ensEcran;
ensEcran=function(){
  _ensEcran76();
  const b=$("#sev");if(!b||$("#dvb"))return;
  const n=document.createElement("button");n.className="sec";n.id="dvb";n.textContent="Contenus des devoirs";
  const z=document.createElement("div");z.id="dvz";
  b.after(n);n.after(z);
  n.onclick=()=>ensDevoirs();
};
async function ensDevoirs(){
  const z=$("#dvz");
  if(z.dataset.ouvert==="1"){z.dataset.ouvert="0";z.innerHTML="";return}
  z.dataset.ouvert="1";
  await chargerMat(ENS.matiere);
  const cl=listeClasses(ENS.matiere);
  z.innerHTML=`<div class="card"><h3>Contenus à évaluer dans les devoirs</h3>
  <p class="mut">Cochez les notions que vous souhaitez voir dans le devoir. Votre animateur fera la synthèse, que vous retrouverez ici.</p>
  ${dvSelPer("dvp")}<label>Classe (niveau)</label><select id="dvc">${cl.map(c=>`<option value="${c.code}">${esc(c.nom)}</option>`).join("")}</select>
  <div id="dvs"></div><div id="dvm"></div></div>`;
  const charge=async()=>{
    const per=$("#dvp").value,cls=$("#dvc").value;dvPerSauve(per);
    const S=$("#dvs");S.innerHTML="<p>Chargement…</p>";
    let r;try{r=await rpc("dv_enseignant",{p_whatsapp:ensCle(),p_code:ENS.c,p_periode:per},false);if(!r.ok)throw new Error(r.message)}catch(e){S.innerHTML=`<div class="msg err">${esc(e.message)}</div>`;return}
    const pub=r.synth.find(x=>x.classe_code===cls),mes=r.mes.find(x=>x.classe_code===cls);
    const prog=dvProg(ENS.matiere,cls),coches=new Set(mes?mes.notions:[]);
    S.innerHTML=(pub?`<div class="msg ok"><b>Synthèse de votre animateur (${esc(dvPerNom(per))})</b>${dvListe(pub.notions)}${pub.consigne?`<p><b>Remarque :</b> ${esc(pub.consigne)}</p>`:""}</div>`
      :`<p class="mut">Pas encore de synthèse publiée pour cette classe.</p>`)+
      `<h4 style="margin:12px 0 4px">Ma proposition</h4>`+(prog.length?dvCases(prog,coches,"dvk",null):'<p class="mut">Programme indisponible pour cette classe.</p>')+
      `<label>Autre contenu (facultatif)</label><textarea id="dvl" rows="2" placeholder="Une notion non listée…">${esc(mes?mes.libre||"":"")}</textarea>
      <button class="ok" id="dvo">Enregistrer ma proposition</button>`;
    $("#dvo").onclick=async()=>{
      const ks=[...document.querySelectorAll(".dvk:checked")].map(e=>e.dataset.k);
      try{const q=await rpc("dv_proposer",{p_whatsapp:ensCle(),p_code:ENS.c,p_periode:per,p_classe:cls,p_notions:ks,p_libre:$("#dvl").value},false);
        if(!q.ok)throw new Error(q.message);note($("#dvm"),q.retire?"Proposition retirée.":"Proposition enregistrée ("+ks.length+" notion(s)).","ok")}
      catch(e){note($("#dvm"),e.message)}
    };
  };
  $("#dvp").onchange=charge;$("#dvc").onchange=charge;charge();
}

/* ================= AE : onglet « Devoirs » ================= */
const _aeEcran76=aeEcran;
aeEcran=function(){
  _aeEcran76();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="devoirs"]')&&(AE.aff.length||AE.cens.length)){
    const b=document.createElement("button");b.dataset.t="devoirs";b.textContent="Devoirs";
    b.onclick=()=>{AE.tab="devoirs";aeOnglet()};
    const p=t.querySelector('[data-t="com"]');p?p.before(b):t.appendChild(b);
    document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("on",x.dataset.t===AE.tab));
  }
};
const _aeOnglet76=aeOnglet;
aeOnglet=function(){
  if(AE.tab!=="devoirs")return _aeOnglet76();
  const l=$("#lsem");if(l)l.textContent="Semaine n°";
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="devoirs"));
  aeDevoirs();
};
async function aeDevoirs(){
  const z=$("#zone"),c=AE.cur;
  z.innerHTML=`<div class="card"><h3>Contenus des devoirs</h3>${dvSelPer("dap")}</div><div id="dae"></div><div id="dlec"></div>`;
  const charge=async()=>{
    const per=$("#dap").value;dvPerSauve(per);
    if(c)await aeDevoirsAE(per);else $("#dae").innerHTML="";
    await dvLecturePage($("#dlec"),per,c?c.etablissement_id:AE.cens[0].etablissement_id,false,c?c.matiere:null);
  };
  $("#dap").onchange=charge;charge();
}
async function aeDevoirsAE(per){
  const D=$("#dae"),c=AE.cur;D.innerHTML='<div class="card">Chargement…</div>';
  try{
    await chargerMat(c.matiere);
    const [r,ens,cls]=await Promise.all([rpc("dv_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per}),
      rest(`enseignants?select=id,nom,whatsapp&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&actif=eq.true&order=nom`),
      rest(`classes_enseignant?select=enseignant_id,classe_code&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}`).catch(()=>[])]);
    if(!r.ok)throw new Error(r.message||"Erreur");
    const codes=[...new Set(cls.map(x=>x.classe_code).concat(r.props.map(x=>x.classe_code)).concat(r.synth.map(x=>x.classe_code)))];
    const ordre=listeClasses(c.matiere).map(x=>x.code);codes.sort((a,b)=>ordre.indexOf(a)-ordre.indexOf(b));
    const prop=new Set(r.props.map(x=>x.enseignant_id)),sans=ens.filter(e=>!prop.has(e.id));
    if(!codes.length){D.innerHTML='<div class="card"><p class="mut">Aucune classe déclarée par les enseignants de votre discipline pour l\'instant.</p></div>';return}
    D.innerHTML=`<div class="card"><p><b>${prop.size}</b> enseignant(s) sur ${ens.length} ont fait une proposition.</p>
      ${sans.length?`<p class="mut">Sans proposition : ${sans.map(e=>e.whatsapp?`<a href="${lienWA(e.whatsapp,"Bonjour "+e.nom+", merci de proposer sur la plateforme les contenus à évaluer pour le "+dvPerNom(per)+" ("+c.matiere+").")}" target="_blank" rel="noopener">${esc(e.nom)} (relancer)</a>`:esc(e.nom)).join(" · ")}</p>`:""}</div>`+
      codes.map(code=>`<div class="card" id="dc-${esc(code)}"></div>`).join("")+
      `<div class="card"><button class="sec" id="dwa">Partager la synthèse sur WhatsApp</button><button class="sec" id="dpd">Imprimer / PDF</button></div>`;
    const publiees=new Map(r.synth.map(x=>[x.classe_code,x]));
    codes.forEach(code=>{
      const box=$("#dc-"+code),prog=dvProg(c.matiere,code),props=r.props.filter(x=>x.classe_code===code);
      const compte=new Map(),par=new Map();
      props.forEach(p=>p.notions.forEach(k=>{compte.set(k,(compte.get(k)||0)+1);if(!par.has(k))par.set(k,[]);par.get(k).push(p.nom)}));
      const nEns=Math.max(new Set(cls.filter(x=>x.classe_code===code).map(x=>x.enseignant_id)).size,props.length,1);
      const seuil=Math.ceil(nEns/2),pub=publiees.get(code);
      /* présélection : notions proposées par au moins la moitié des enseignants du niveau (un seul enseignant : toutes ses notions) */
      const coches=new Set(pub?pub.notions:[...compte.entries()].filter(([k,n])=>n>=seuil).map(x=>x[0]));
      const proposees=[...compte.keys()];
      const progP=prog.map(s=>({...s,items:s.items.filter(it=>compte.has(dvCle(s.id,it)))})).filter(s=>s.items.length);
      const progAutres=prog.map(s=>({...s,items:s.items.filter(it=>!compte.has(dvCle(s.id,it)))})).filter(s=>s.items.length);
      const horsProg=proposees.filter(k=>!prog.some(s=>s.items.some(it=>dvCle(s.id,it)===k)));
      box.innerHTML=`<h4>${esc(dvNomClasse(c.matiere,code))} ${pub?'<span class="tag t-ok">publiée</span>':""}</h4>
        <p class="mut">${props.length} proposition(s) sur ${nEns} enseignant(s) du niveau${nEns===1?" (un seul enseignant : sa proposition devient la synthèse)":""}.</p>
        ${progP.length?`<b>Notions proposées</b>${dvCases(progP,coches,"da-"+code+"-",compte)}`:'<p class="mut">Aucune notion proposée.</p>'}
        ${horsProg.length?`<p class="mut">Hors programme chargé : ${horsProg.map(k=>esc(dvLib(k).t)).join(" ; ")}</p>`:""}
        ${props.some(p=>p.libre)?`<p><b>Autres contenus demandés :</b><br>${props.filter(p=>p.libre).map(p=>esc(p.nom)+" : "+esc(p.libre)).join("<br>")}</p>`:""}
        <details><summary>Ajouter d'autres notions du programme</summary>${dvCases(progAutres,coches,"da-"+code+"-",null)}</details>
        <label>Remarque aux enseignants (facultatif)</label><textarea id="dr-${esc(code)}" rows="2">${esc(pub?pub.consigne||"":"")}</textarea>
        <button class="ok" data-pub="${esc(code)}">Publier la synthèse</button>${pub?`<button class="sec" data-ret="${esc(code)}">Retirer la publication</button>`:""}<div id="dm-${esc(code)}"></div>`;
      box.querySelectorAll("[data-pub]").forEach(b=>b.onclick=async()=>{
        const ks=[...box.querySelectorAll("input[type=checkbox]:checked")].map(e=>e.dataset.k);
        if(!ks.length)return note($("#dm-"+code),"Cochez au moins une notion à inclure.");
        try{const q=await rpc("dv_publier",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per,p_classe:code,p_notions:ks,p_consigne:$("#dr-"+code).value});
          if(q&&q.ok===false)throw new Error(q.message);note($("#dm-"+code),"Synthèse publiée : visible par les enseignants, le censeur, le directeur et la hiérarchie.","ok");setTimeout(()=>aeDevoirs(),900)}
        catch(e){note($("#dm-"+code),e.message)}});
      box.querySelectorAll("[data-ret]").forEach(b=>b.onclick=async()=>{
        if(!confirm("Retirer la synthèse publiée de cette classe ?"))return;
        try{await rpc("dv_publier",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per,p_classe:code,p_notions:[],p_consigne:""});aeDevoirs()}catch(e){note($("#dm-"+code),e.message)}});
    });
    const rows=()=>r.synth.map(x=>({classe:dvNomClasse(c.matiere,x.classe_code),notions:x.notions,consigne:x.consigne}));
    $("#dwa").onclick=async()=>{
      const q=await rpc("dv_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per});const L=q.synth.map(x=>({classe:dvNomClasse(c.matiere,x.classe_code),notions:x.notions,consigne:x.consigne}));
      if(!L.length)return alert("Publiez d'abord au moins une synthèse.");
      window.open("https://wa.me/?text="+encodeURIComponent(dvTexte("Contenus du "+dvPerNom(per)+" — "+(NOM_MAT[c.matiere]||c.matiere)+" — "+c.etablissements.nom,L)),"_blank")};
    $("#dpd").onclick=async()=>{
      const q=await rpc("dv_ae",{p_etab:c.etablissement_id,p_matiere:c.matiere,p_periode:per});
      if(!q.synth.length)return alert("Publiez d'abord au moins une synthèse.");
      dvImprimer(["Contenus notionnels du "+dvPerNom(per),c.etablissements.nom+" · "+(NOM_MAT[c.matiere]||c.matiere),"Synthèse de l'animateur d'établissement"],
        q.synth.map(x=>`<div style="margin:10px 0;page-break-inside:avoid"><b>${esc(dvNomClasse(c.matiere,x.classe_code))}</b>${dvListe(x.notions)}${x.consigne?`<p><i>Remarque : ${esc(x.consigne)}</i></p>`:""}</div>`).join(""))};
  }catch(e){D.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><p class="mut">Si le message parle d'une fonction absente, exécutez supabase-ajout42.sql dans Supabase.</p></div>`}
}

/* ================= Lecture des synthèses publiées (équipe, IC/CP/Inspecteur, Direction) ================= */
async function dvLecturePage(Z,per,etab,filtres,exclMat){
  Z.innerHTML='<div class="card">Chargement…</div>';
  try{
    const r=await rpc("dv_lecture",{p_periode:per,p_etab:etab||null});if(r&&r.ok===false)throw new Error(r.message);
    let L=r.liste||[];if(exclMat&&!filtres)L=L.filter(x=>x.matiere!==exclMat);
    const mats=[...new Set(L.map(x=>x.matiere))];await Promise.all(mats.map(m=>chargerMat(m)));
    const titre=exclMat&&!filtres?"Synthèses des autres disciplines du collège":"Synthèses publiées";
    if(!filtres){
      Z.innerHTML=`<div class="card"><h3>${titre} — ${esc(dvPerNom(per))}</h3>${L.length?dvLecHTML(L):'<p class="mut">Aucune synthèse publiée pour cette période.</p>'}</div>`;return}
    const etabs=[...new Map(L.map(x=>[x.etablissement_id,x.etablissement])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"fr",{numeric:true}));
    Z.innerHTML=`<div class="card"><h3>${titre} — ${esc(dvPerNom(per))}</h3><p>${L.length} synthèse(s) dans ${etabs.length} collège(s).</p>
      <label>Collège</label><select id="dfe"><option value="">Tous</option>${etabs.map(e=>`<option value="${e[0]}">${esc(e[1])}</option>`).join("")}</select>
      <label>Discipline</label><select id="dfm"><option value="">Toutes</option>${mats.map(m=>`<option value="${m}">${esc(NOM_MAT[m]||m)}</option>`).join("")}</select></div><div id="dfl"></div>`;
    const maj=()=>{const e=$("#dfe").value,m=$("#dfm").value;const F=L.filter(x=>(!e||x.etablissement_id===e)&&(!m||x.matiere===m));
      $("#dfl").innerHTML=F.length?`<div class="card">${dvLecHTML(F)}</div>`:'<div class="card"><p class="mut">Rien à afficher.</p></div>'};
    $("#dfe").onchange=maj;$("#dfm").onchange=maj;maj();
  }catch(e){Z.innerHTML=`<div class="card"><div class="msg err">${esc(e.message)}</div><p class="mut">Si le message parle d'une fonction absente, exécutez supabase-ajout42.sql dans Supabase.</p></div>`}
}
function dvLecHTML(L){
  const g=new Map();L.forEach(x=>{const k=x.etablissement+"||"+x.matiere;if(!g.has(k))g.set(k,[]);g.get(k).push(x)});
  return [...g.entries()].map(([k,a])=>`<div style="margin:12px 0"><b>${esc(a[0].etablissement)} · ${esc(NOM_MAT[a[0].matiere]||a[0].matiere)}</b>${a.map(x=>`<div style="margin:6px 0 6px 10px"><u>${esc(dvNomClasse(x.matiere,x.classe_code))}</u>${dvListe(x.notions)}${x.consigne?`<p class="mut"><i>Remarque : ${esc(x.consigne)}</i></p>`:""}</div>`).join("")}</div>`).join("");
}
/* IC / CP / Inspecteur */
const _encEcran76=encEcran;
encEcran=function(){
  _encEcran76();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="dv"]')){const b=document.createElement("button");b.dataset.t="dv";b.textContent="Devoirs";
    b.onclick=()=>{ENC.tab="dv";encOnglet()};const p=t.querySelector('[data-t="com"]');p?p.before(b):t.appendChild(b)}
};
const _encOnglet76=encOnglet;
encOnglet=function(){
  if(ENC.tab!=="dv")return _encOnglet76();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="dv"));
  dvPageHaute();
};
/* Direction */
const _dirEcran76=dirEcran;
dirEcran=function(){
  _dirEcran76();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="dv"]')){const b=document.createElement("button");b.dataset.t="dv";b.textContent="Devoirs";
    b.onclick=()=>{DIR.tab="dv";dirOnglet()};const p=t.querySelector('[data-t="dpt"]')||t.querySelector('[data-t="points"]');p?p.after(b):t.appendChild(b)}
};
const _dirOnglet76=dirOnglet;
dirOnglet=function(){
  if(DIR.tab!=="dv")return _dirOnglet76();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="dv"));
  dvPageHaute();
};
function dvPageHaute(){
  const z=$("#zone");z.innerHTML=`<div class="card"><h3>Contenus des devoirs</h3>${dvSelPer("dhp")}</div><div id="dhl"></div>`;
  const ch=()=>{const p=$("#dhp").value;dvPerSauve(p);dvLecturePage($("#dhl"),p,null,true,null)};
  $("#dhp").onchange=ch;ch();
}
