/* v72 : import des réponses de l'ancien formulaire Google dans le point du département */
const _dirParDisc72=dirParDisc;
dirParDisc=async function(){
  await _dirParDisc72();
  const z=$("#zone");if(!z||DIR.tab!=="dpt")return;
  if(!$("#imp72")){const d=document.createElement("div");d.className="card";d.id="imp72";z.appendChild(d)}
  impRend();
};
const impNorm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();
const impCle=s=>impNorm(s).split(" ").filter(t=>t&&!["CEG","COLLEGE","DE","D","ENSEIGNEMENT","GENERAL","LE","LA","DU"].includes(t)).sort().join(" ");
function impDisc(s){
  const t=impNorm(s);if(!t)return null;
  const T=" "+t+" ";
  if(/MATH.*APPLIQ|APPLIQ.*MATH/.test(t))return "MATHAPP";
  if(/ELECTR/.test(t))return "ELEC";if(/GENIE CIVIL/.test(t))return "GCIVIL";if(/SECRETARIAT/.test(t))return "SECRET";
  if(/COMPTA/.test(t))return "COMPTA";if(/ DROIT /.test(T))return "DROIT";if(/ IMI /.test(T))return "IMI";if(/HOTEL|RESTAURATION/.test(t))return "HOTEL";
  if(/ STI /.test(T))return "STI";if(/ STA /.test(T))return "STA";if(/ STT /.test(T))return "STT";
  if(/MATH/.test(t))return "MATHS";if(/ PCT |PHYSIQUE CHIMIE|SCIENCES PHYSIQUES/.test(T))return "PCT";
  if(/ SVT |VIE ET DE LA TERRE|BIOLOGIE/.test(T))return "SVT";
  if(/ EPS |EDUCATION PHYSIQUE|SPORTIVE/.test(T))return "EPS";
  if(/ESPAGNOL/.test(t))return "ESPAGNOL";if(/ANGLAIS/.test(t))return "ANGLAIS";if(/ALLEMAND/.test(t))return "ALLEMAND";
  if(/FRANCAIS|LETTRES/.test(t))return "FRANCAIS";if(/HIST|GEO| HG /.test(T))return "HG";
  if(/PHILO/.test(t))return "PHILO";if(/ECONOM/.test(t))return "ECONOMIE";
  return null;
}
const IMP_TECH=["STI","STA","STT","MATHAPP","ELEC","GCIVIL","SECRET","COMPTA","DROIT","IMI","HOTEL"];
const IMP_DISC=[["ALLEMAND","Allemand"],["ANGLAIS","Anglais"],["ECONOMIE","Économie"],["EPS","EPS"],["ESPAGNOL","Espagnol"],["FRANCAIS","Français"],["HG","Histoire-Géo"],["MATHS","Mathématiques"],["PCT","PCT"],["PHILO","Philosophie"],["SVT","SVT"],["STI","STI"],["STA","STA"],["STT","STT"],["MATHAPP","Mathématiques appliquées"],["ELEC","Électrotechnique / Électronique"],["GCIVIL","Génie civil"],["SECRET","Secrétariat"],["COMPTA","Comptabilité"],["DROIT","Droit"],["IMI","IMI + Informatique"],["HOTEL","Hôtellerie et restauration"]];
function impCSV(txt){
  txt=txt.replace(/^﻿/,"");
  const prem=(txt.split(/\r?\n/).find(x=>x.trim())||"");
  const sep=[";","\t",","].map(s=>[s,prem.split(s).length]).sort((x,y)=>y[1]-x[1])[0][0];
  const R=[];let row=[],cur="",q=false;
  for(let i=0;i<txt.length;i++){const ch=txt[i];
    if(q){if(ch==='"'){if(txt[i+1]==='"'){cur+='"';i++}else q=false}else cur+=ch}
    else if(ch==='"')q=true;
    else if(ch===sep){row.push(cur.trim());cur=""}
    else if(ch==="\n"||ch==="\r"){if(ch==="\r"&&txt[i+1]==="\n")i++;row.push(cur.trim());cur="";if(row.some(x=>x))R.push(row);row=[]}
    else cur+=ch}
  row.push(cur.trim());if(row.some(x=>x))R.push(row);
  return R;
}
async function impInflate(u8){const ds=new DecompressionStream("deflate-raw");const w=ds.writable.getWriter();w.write(u8);w.close();return new Uint8Array(await new Response(ds.readable).arrayBuffer())}
async function impXLSX(buf){
  const u8=new Uint8Array(buf),dv=new DataView(buf),dec=new TextDecoder();
  let e=u8.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error("Fichier Excel illisible");
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const F={};
  for(let i=0;i<n;i++){
    const m=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const nom=dec.decode(u8.subarray(p+46,p+46+nl));
    F[nom]={m,cs,lo};p+=46+nl+el+cl;
  }
  const lire=async nom=>{const f=F[nom];if(!f)return null;const ln=dv.getUint16(f.lo+26,true),le=dv.getUint16(f.lo+28,true),d0=f.lo+30+ln+le,d=u8.subarray(d0,d0+f.cs);
    return dec.decode(f.m===0?d:await impInflate(d))};
  const shared=[];const ss=await lire("xl/sharedStrings.xml");
  if(ss){const x=new DOMParser().parseFromString(ss,"application/xml");
    for(const si of Array.from(x.getElementsByTagName("si")))shared.push(Array.from(si.getElementsByTagName("t")).map(t=>t.textContent).join(""))}
  const nomF=Object.keys(F).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a,b)=>parseInt(a.match(/\d+/)[0])-parseInt(b.match(/\d+/)[0]))[0];
  if(!nomF)throw new Error("Aucune feuille trouvée dans ce fichier");
  const sh=new DOMParser().parseFromString(await lire(nomF),"application/xml"),R=[];
  for(const r of Array.from(sh.getElementsByTagName("row"))){
    const L=[];
    for(const c of Array.from(r.getElementsByTagName("c"))){
      const ref=(c.getAttribute("r")||"").replace(/\d+/g,"");let ci=0;for(const ch of ref)ci=ci*26+ch.charCodeAt(0)-64;ci--;
      const t=c.getAttribute("t"),v=c.getElementsByTagName("v")[0];let val="";
      if(t==="s")val=v?shared[parseInt(v.textContent,10)]||"":"";
      else if(t==="inlineStr")val=Array.from(c.getElementsByTagName("t")).map(x=>x.textContent).join("");
      else val=v?v.textContent:"";
      L[ci]=String(val).trim();
    }
    for(let i=0;i<L.length;i++)if(L[i]==null)L[i]="";
    if(L.some(x=>x))R.push(L);
  }
  return R;
}
const IMP={};
function impOff(){return COLLEGES_OFFICIELS.map(x=>x[1])}
function impMemo(){try{return JSON.parse(localStorage.getItem("imp_map")||"{}")}catch(_){return {}}}
function impMemoSet(k,v){try{const m=impMemo();m[k]=v;localStorage.setItem("imp_map",JSON.stringify(m))}catch(_){}}
async function impRend(){
  const c=$("#imp72");if(!c)return;
  c.innerHTML=`<h3>Ajouter les réponses de l'ancien formulaire Google</h3>
  <p class="mut">Exportez les réponses du formulaire (Google Forms → Réponses → Télécharger au format CSV, ou Google Sheets → Fichier → Télécharger → Excel), puis choisissez le fichier ici. Les collèges trouvés sont ajoutés au point du département.</p>
  <input type="file" id="impf" accept=".csv,.txt,.xlsx,text/csv"><div id="impa"></div><div id="impm"></div><div id="impl"></div>`;
  $("#impf").onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      let R;
      if(/\.xlsx$/i.test(f.name))R=await impXLSX(await f.arrayBuffer());else R=impCSV(await f.text());
      if(!R||R.length<2)throw new Error("Le fichier ne contient pas de réponses");
      IMP.R=R;const H=R[0].map(x=>impNorm(x));
      const fi=fn=>{const i=H.findIndex(fn);return i<0?"":String(i)};
      IMP.col={c:fi(h=>/COLLEGE|ETABLISSEMENT|ETAB/.test(h)),d:fi(h=>/DISCIPLINE|MATIERE/.test(h)),s:fi(h=>/SEMAINE/.test(h))};
      IMP.fixe=IMP.col.s===""?String(parseInt(DIR.sem,10)||""):"";
      impAnalyse();
    }catch(err){$("#impa").innerHTML='<div class="msg err">'+esc(err.message)+'</div>'}
  };
  impListe();
}
function impAnalyse(){
  const R=IMP.R,H=R[0],opt=v=>`<option value="">— choisir —</option>`+H.map((h,i)=>`<option value="${i}" ${String(i)===v?"selected":""}>${esc(h||("Colonne "+(i+1))).slice(0,80)}</option>`).join("");
  const a=$("#impa");
  a.innerHTML=`<div class="card" style="background:#f6f8fb"><p><b>${R.length-1}</b> réponse(s) lues. Vérifiez les colonnes :</p>
  <label>Colonne du collège</label><select id="ic">${opt(IMP.col.c)}</select>
  <label>Colonne de la discipline</label><select id="id">${opt(IMP.col.d)}</select>
  <label>Colonne de la semaine</label><select id="is"><option value="">— pas de colonne : semaine unique —</option>${H.map((h,i)=>`<option value="${i}" ${String(i)===IMP.col.s?"selected":""}>${esc(h||("Colonne "+(i+1))).slice(0,80)}</option>`).join("")}</select>
  <div id="ifx" style="${IMP.col.s===""?"":"display:none"}"><label>Semaine n° (pour tout le fichier)</label><input id="iw" inputmode="numeric" value="${esc(IMP.fixe||"")}"></div>
  <div id="ibl"></div></div>`;
  const maj=()=>{IMP.col={c:$("#ic").value,d:$("#id").value,s:$("#is").value};IMP.fixe=$("#iw")?$("#iw").value:"";$("#ifx").style.display=IMP.col.s===""?"":"none";impBilan()};
  ["#ic","#id","#is"].forEach(i=>$(i).onchange=maj);$("#iw").oninput=maj;
  impBilan();
}
function impBilan(){
  const b=$("#ibl");if(!b)return;
  const {c,d,s}=IMP.col;if(c===""||d===""){b.innerHTML='<p class="mut">Choisissez la colonne du collège et celle de la discipline.</p>';return}
  const off=impOff(),idx=new Map(off.map(n=>[impCle(n),n])),memo=impMemo();
  const T=new Map(),inconnuC=new Map(),inconnuD=new Map();let sansSem=0,lus=0;
  IMP.R.slice(1).forEach(r=>{
    const nc=String(r[c]||"").trim(),nd=String(r[d]||"").trim();if(!nc&&!nd)return;lus++;
    let sem=s===""?parseInt(IMP.fixe,10):parseInt((String(r[s]||"").match(/\d+/)||[""])[0],10);
    if(!(sem>=1&&sem<=45)){sansSem++;return}
    const col=memo["C|"+nc]||(/^(LT|LYCEE|LTCI|LTP|LTA)/.test(impNorm(nc))?"-":idx.get(impCle(nc)));let dis=memo["D|"+nd]||impDisc(nd);if(dis&&IMP_TECH.includes(dis))dis="-";
    if(!col){inconnuC.set(nc,(inconnuC.get(nc)||0)+1);}
    if(!dis){inconnuD.set(nd,(inconnuD.get(nd)||0)+1);}
    if(col&&col!=="-"&&dis&&dis!=="-")T.set(sem+"|"+col+"|"+dis,{semaine:sem,etablissement:col,matiere:dis});
  });
  IMP.T=[...T.values()];
  const optC=`<option value="">À associer…</option><option value="-">Ignorer</option>`+off.slice().sort().map(n=>`<option>${esc(n)}</option>`).join("");
  const optD=`<option value="">À associer…</option><option value="-">Ignorer</option>`+IMP_DISC.map(x=>`<option value="${x[0]}">${esc(x[1])}</option>`).join("");
  const semaines=[...new Set(IMP.T.map(x=>x.semaine))].sort((p,q)=>p-q);
  b.innerHTML=`<p>${lus} ligne(s) · <b>${IMP.T.length}</b> « collège + discipline + semaine » reconnu(s)${semaines.length?" · semaine(s) "+semaines.join(", "):""}${sansSem?` · <span style="color:#b00">${sansSem} ligne(s) sans semaine valide ignorée(s)</span>`:""}</p>
  ${inconnuC.size?`<p><b>Collèges non reconnus</b> — associez-les à la liste officielle :</p>${[...inconnuC].map(([n,k])=>`<div class="row" style="align-items:center"><div style="flex:2">${esc(n||"(vide)")} <span class="mut">×${k}</span></div><div style="flex:3"><select data-ic="${esc(n)}">${optC}</select></div></div>`).join("")}`:""}
  ${inconnuD.size?`<p><b>Disciplines non reconnues</b> :</p>${[...inconnuD].map(([n,k])=>`<div class="row" style="align-items:center"><div style="flex:2">${esc(n||"(vide)")} <span class="mut">×${k}</span></div><div style="flex:3"><select data-id="${esc(n)}">${optD}</select></div></div>`).join("")}`:""}
  <button class="ok" id="imps" ${IMP.T.length?"":"disabled"}>Enregistrer et afficher le point du département</button><div id="impm"></div>`;
  b.querySelectorAll("[data-ic]").forEach(s=>s.onchange=()=>{if(s.value){impMemoSet("C|"+s.dataset.ic,s.value);impBilan()}});
  b.querySelectorAll("[data-id]").forEach(s=>s.onchange=()=>{if(s.value){impMemoSet("D|"+s.dataset.id,s.value);impBilan()}});
  $("#imps").onclick=impSauve;
}
async function impSauve(){
  const m=$("#impm"),btn=$("#imps");btn.disabled=true;
  try{
    const rows=IMP.T.map(x=>({semaine:x.semaine,etablissement:x.etablissement,matiere:x.matiere,importe_par:(sess&&sess.email)||null}));
    for(let i=0;i<rows.length;i+=300)
      await rest("points_formulaire?on_conflict=semaine,etablissement,matiere",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:rows.slice(i,i+300)});
    const sem=[...new Set(rows.map(x=>x.semaine))].sort((a,b)=>a-b);
    if(sem.length)DIR.sem=String(sem[sem.length-1]);
    note(m,rows.length+" ligne(s) enregistrée(s)","good");
    setTimeout(()=>dirParDisc(),600);
  }catch(e){btn.disabled=false;note(m,(e.message||"Erreur")+" — avez-vous exécuté supabase-ajout40.sql ?")}
}
async function impListe(){
  const l=$("#impl");if(!l)return;
  try{
    const r=await rest("points_formulaire?select=semaine&order=semaine");
    const k={};r.forEach(x=>k[x.semaine]=(k[x.semaine]||0)+1);
    const S=Object.keys(k).sort((a,b)=>a-b);
    l.innerHTML=S.length?`<p class="mut" style="margin-top:10px">Déjà importé : ${S.map(s=>`<span class="tag t-conforme">S${s} · ${k[s]}</span> <a href="#" data-del="${s}" title="Supprimer l'import de cette semaine">✕</a>`).join(" ")}</p>`:"";
    l.querySelectorAll("[data-del]").forEach(a=>a.onclick=async e=>{e.preventDefault();
      if(!confirm("Supprimer les données importées de la semaine "+a.dataset.del+" ?"))return;
      try{await rest("points_formulaire?semaine=eq."+a.dataset.del,{method:"DELETE",headers:{Prefer:"return=minimal"}});dirParDisc()}catch(x){alert(x.message)}});
  }catch(_){}
}
