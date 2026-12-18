/* v71 : Point du département — établissements ayant renseigné, par discipline */
const DPT_ESG=[["ALLEMAND","ALLEMAND","Allemand"],["ANGLAIS","ANGLAIS","Anglais"],["ECONOMIE","ECONOMIE","Économie"],["EPS","EPS","EPS"],["ESPAGNOL","ESPAGNOL","Espagnol"],["FRANCAIS","FRANCAIS","Français"],["HG","HIST-GEO","Histoire-Géo"],["MATHS","MATHEMATIQUES","Mathématiques"],["PCT","PCT","PCT"],["PHILO","PHILOSOPHIE","Philosophie"],["SVT","SVT","SVT"]];
const DPT_TECH=DPT_ESG.concat([["STI","STI","STI"],["STA","STA","STA"],["STT","STT","STT"]]);
const _dirEcran71=dirEcran;
dirEcran=function(){
  _dirEcran71();
  const t=document.querySelector(".tabs");
  if(t&&!t.querySelector('[data-t="dpt"]')){
    const b=document.createElement("button");b.dataset.t="dpt";b.textContent="Point par discipline";
    b.onclick=()=>{DIR.tab="dpt";dirOnglet()};
    const p=t.querySelector('[data-t="points"]');p?p.after(b):t.prepend(b);
  }
};
const _dirOnglet71=dirOnglet;
dirOnglet=function(){
  if(DIR.tab!=="dpt")return _dirOnglet71();
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t==="dpt"));
  dirParDisc();
};
function dptCalc(L,off,cols){
  const offK=new Map(off.map(o=>[normNom(o[1]),o[1]]));
  const par={},tous=new Set();
  cols.forEach(c=>par[c[0]]=new Set());
  L.forEach(x=>{const k=normNom(x.etablissement);if(!offK.has(k)||!par[x.matiere])return;par[x.matiere].add(offK.get(k));tous.add(offK.get(k))});
  const tri=a=>[...a].sort((p,q)=>p.localeCompare(q,"fr",{numeric:true}));
  return {N:off.length,tous:tous.size,cols:cols.map(c=>({lib:c[1],noms:tri(par[c[0]])}))};
}
const dptPct=(n,N)=>N?Math.round(100*n/N)+"%":"0%";
async function dirParDisc(){
  const z=$("#zone");
  const P=DIR.dpt=DIR.dpt||{type:DIR.ordre==="TECHNIQUE"?"EFTP":"ESG",val:"0"};
  if(DIR.ordre==="TECHNIQUE")P.type="EFTP";else if(DIR.ordre==="GENERAL")P.type="ESG";
  z.innerHTML=`<div class="card"><h3>Point du département par discipline</h3><p class="mut">Pour chaque discipline, la liste des établissements qui ont renseigné au moins un point cette semaine.</p>
  <label>Semaine n°</label><div class="row"><input id="s" inputmode="numeric" value="${esc(DIR.sem)}" style="flex:2"><button id="oks" class="sec" style="margin:0">Afficher</button></div>
  ${DIR.ordre==="TOUS"?`<label>Enseignement</label><select id="ty"><option value="ESG" ${P.type==="ESG"?"selected":""}>Enseignement général (ESG)</option><option value="EFTP" ${P.type==="EFTP"?"selected":""}>Enseignement technique (EFTP)</option></select>`:""}
  <label>Points pris en compte</label><select id="va"><option value="0" ${P.val==="0"?"selected":""}>Tous les points envoyés</option><option value="1" ${P.val==="1"?"selected":""}>Points validés par les AE seulement</option></select>
  <div id="res"></div></div>`;
  const go=()=>{DIR.sem=$("#s").value;semSauve(DIR.sem);if($("#ty"))P.type=$("#ty").value;P.val=$("#va").value;charge()};
  $("#oks").onclick=go;$("#s").onkeydown=e=>{if(e.key==="Enter")go()};
  if($("#ty"))$("#ty").onchange=go;$("#va").onchange=go;
  async function charge(){
    const s=parseInt(DIR.sem,10),res=$("#res");
    if(!(s>=1&&s<=45)){res.innerHTML='<div class="msg err">Semaine entre 1 et 45</div>';return}
    res.innerHTML="<p>Chargement…</p>";
    try{
      const r=await rpc("point_departement",{p_semaine:s,p_valides:P.val==="1"});
      if(r&&r.ok===false)throw new Error(r.message||"Erreur");
      const off=P.type==="EFTP"?OFFICIELS_TECH:COLLEGES_OFFICIELS,cols=P.type==="EFTP"?DPT_TECH:DPT_ESG;
      const D=dptCalc(r.liste||[],off,cols);D.s=s;D.type=P.type;D.val=P.val==="1";
      DIR.dptD=D;
      const h=dptHTML(D);
      res.innerHTML=`<div class="row" style="margin:8px 0"><button class="ok" id="bx">Télécharger en Excel</button><button class="ko" id="bp">Télécharger en PDF</button></div><div class="scroll">${h}</div><p class="mut">Faites glisser le tableau pour voir toutes les colonnes.</p>`;
      $("#bx").onclick=()=>dptExcel(D);$("#bp").onclick=()=>dptPDF(D);
    }catch(e){res.innerHTML=`<div class="msg err">${esc(e.message)}</div>`}
  }
  charge();
}
function dptTitre(D){return "POINT DES ÉTABLISSEMENTS AYANT RENSEIGNÉ PAR MATIÈRE – "+D.type+" – SEMAINE N°"+D.s}
function dptHTML(D){
  const max=Math.max(1,...D.cols.map(c=>c.noms.length));
  let h=`<div style="text-align:center;font-weight:700;margin-bottom:4px">${esc(dptTitre(D))}</div><div class="mut" style="text-align:center;margin-bottom:6px">Établissements ayant renseigné au moins une matière : <b>${D.tous} / ${D.N} (${dptPct(D.tous,D.N)})</b> · ${D.val?"points validés":"tous les points envoyés"}</div>`;
  h+='<table class="te" style="font-size:11px"><thead><tr>'+D.cols.map(c=>`<th>${esc(c.lib)}</th>`).join("")+'</tr><tr>'+D.cols.map(c=>`<th style="font-weight:600">${c.noms.length} / ${D.N} (${dptPct(c.noms.length,D.N)})</th>`).join("")+'</tr></thead><tbody>';
  for(let i=0;i<max;i++)h+='<tr>'+D.cols.map(c=>`<td style="white-space:nowrap">${esc(c.noms[i]||(i===0&&!c.noms.length?"Aucun":""))}</td>`).join("")+'</tr>';
  return h+'</tbody></table>';
}
function dptExcel(D){
  const H=v=>({v,s:3}),C=v=>({v,s:2});
  const max=Math.max(1,...D.cols.map(c=>c.noms.length)),n=D.cols.length,L=String.fromCharCode(64+n);
  const t=[{v:[{v:dptTitre(D),s:5}],h:24},[{v:"Établissements ayant renseigné au moins une matière : "+D.tous+" / "+D.N+" ("+dptPct(D.tous,D.N)+") — "+(D.val?"points validés":"tous les points envoyés"),s:1}],[],
    {v:D.cols.map(c=>H(c.lib)),h:22},{v:D.cols.map(c=>H(c.noms.length+" / "+D.N+" ("+dptPct(c.noms.length,D.N)+")")),h:20}];
  for(let i=0;i<max;i++)t.push(D.cols.map(c=>C(c.noms[i]||(i===0&&!c.noms.length?"Aucun":""))));
  t.push([]);t.push(["Source : plateforme de suivi hebdomadaire de la progression (AE) — Département de la Donga"]);
  telechargerBlob(classeurXLSX([{nom:"Semaine "+D.s,rows:t,larg:D.cols.map(()=>22),fusions:["A1:"+L+"1"]}]),"Point-departement-par-discipline-"+D.type+"-S"+D.s+".xlsx");
}
function dptPDF(D){
  $("#rapport").innerHTML=dptHTML(D)+'<div style="font-size:10px;margin-top:8px">Source : plateforme de suivi hebdomadaire de la progression (AE) — Département de la Donga</div>';
  const st=document.createElement("style");st.id="pg-land";st.textContent="@page{size:A4 landscape;margin:8mm}";document.head.appendChild(st);
  const ancien=document.title;document.title="Point-departement-"+D.type+"-S"+D.s;
  document.body.classList.add("mode-rapport");
  const fin=()=>{document.body.classList.remove("mode-rapport");document.title=ancien;const e=document.getElementById("pg-land");if(e)e.remove();window.removeEventListener("afterprint",fin)};
  window.addEventListener("afterprint",fin);
  setTimeout(()=>window.print(),50);
}
