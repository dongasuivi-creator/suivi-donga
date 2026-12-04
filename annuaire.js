/* ====== v52 : annuaire du personnel (Direction départementale et IC) ====== */
const ANN={l:null};
function annNorm(s){return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toUpperCase().replace(/[^A-Z ]/g," ").replace(/\s+/g," ").trim()}
function annScinder(nom){
  const t=String(nom||"").trim().split(/\s+/).filter(Boolean);if(!t.length)return["",""];
  const maj=w=>w.length>1&&w===w.toUpperCase()&&w!==w.toLowerCase();
  let i=0;while(i<t.length&&maj(t[i]))i++;
  if(i===0)i=1;
  return[t.slice(0,i).join(" "),t.slice(i).join(" ")];
}
function annFusion(l){
  const P=[],ix={};
  l.forEach(x=>{
    const full=[x.nom,x.prenoms].filter(Boolean).join(" ");
    const wa=tel(x.whatsapp||"").slice(-8),nn=annNorm(full),et=x.etablissement||"",mt=String(x.matricule||"").replace(/[^A-Za-z0-9]/g,"").toUpperCase();
    const k1=nn&&"N|"+nn+"|"+et,k2=wa.length===8&&et&&"W|"+wa+"|"+et,k3=mt&&"M|"+mt;
    let p=(k3&&ix[k3])||(k1&&ix[k1])||(k2&&ix[k2]);
    if(!p){p={nom:full,nomB:"",pren:"",matiere:"",etab:et,commune:"",matricule:"",wa:"",email:"",statut:"",da:"",dp:"",cl:"",r:{}};P.push(p)}
    if(k1)ix[k1]=p;if(k2)ix[k2]=p;if(k3)ix[k3]=p;
    if(x.prenoms&&!p.pren){p.pren=x.prenoms;p.nomB=x.nom||""}
    if(!p.statut&&x.statut)p.statut=x.statut;
    if(x.role==="ENSEIGNANT"&&x.en_classe&&!p.cl)p.cl=x.en_classe;
    if(x.role==="ENSEIGNANT"&&x.en_classe){if(/directeur/i.test(x.en_classe))p.r.DIRECTEUR=1;if(/censeur/i.test(x.en_classe))p.r.CENSEUR=1}
    if(!p.da&&x.diplome_acad)p.da=x.diplome_acad;
    if(!p.dp&&x.diplome_pro)p.dp=x.diplome_pro;
    if(!p.etab&&et)p.etab=et;
    p.r[x.role]=1;
    if(!p.matiere&&x.matiere)p.matiere=x.matiere;
    if(!p.commune&&x.commune)p.commune=x.commune;
    if(!p.matricule&&x.matricule)p.matricule=x.matricule;
    if(!p.wa&&x.whatsapp)p.wa=x.whatsapp;
    if(!p.email&&x.email)p.email=x.email;
    if(full.length>p.nom.length)p.nom=full;
  });
  return P.sort((a,b)=>(a.etab||"~").localeCompare(b.etab||"~")||a.nom.localeCompare(b.nom));
}
const ANN_COL=[["ENSEIGNANT","Enseignant"],["AE","AE"],["CENSEUR","Censeur"],["DIRECTEUR","Directeur"],["CP","CP"],["INSPECTEUR","Inspecteur"],["IPD","IC"]];
async function annCharger(){
  if(!ANN.l)ANN.l=await rpc("annuaire_personnel",{});
  return ANN.l;
}
const ANN_ST=["ACDPCTD (AME)","ACDPE","FE","Autre","Non renseigné"];
function annStatut(t){const x=annNorm(t);if(!x)return"Non renseigné";if(/ACDPCTD|AME/.test(x))return ANN_ST[0];if(/ACDPE/.test(x))return ANN_ST[1];if(/^FE\b/.test(x))return ANN_ST[2];return ANN_ST[3]}
function annDisc(m){return(typeof NOM_MAT!=="undefined"&&NOM_MAT[m])||m||"Non renseignée"}
/* enseignants en situation de classe : sans fiche, ou fiche indiquant « En situation de classe » (ni Directeur, ni Censeur, ni Autre) */
function annEnClasse(P){return P.filter(p=>p.r.ENSEIGNANT&&(!String(p.cl||"").trim()||/classe|^oui\b/i.test(String(p.cl))))}
function annFeuilles(P){
  const H=v=>({v,s:3}),E=annEnClasse(P),discs=[...new Set(E.map(p=>annDisc(p.matiere)))].sort((a,b)=>a.localeCompare(b));
  const eff=[{v:["Discipline"].concat(ANN_ST).concat(["Total"]).map(H)}];
  discs.forEach(d=>{const L=E.filter(p=>annDisc(p.matiere)===d);eff.push([d].concat(ANN_ST.map(st=>L.filter(p=>annStatut(p.statut)===st).length)).concat([L.length]))});
  eff.push(["TOTAL"].concat(ANN_ST.map(st=>E.filter(p=>annStatut(p.statut)===st).length)).concat([E.length]));
  const lst=[{v:["Discipline","Statut","N°","Nom","Prénoms","Numéro matricule","Collège","Commune","Numéro WhatsApp"].map(H)}];
  discs.forEach(d=>ANN_ST.forEach(st=>{
    const L=E.filter(p=>annDisc(p.matiere)===d&&annStatut(p.statut)===st);if(!L.length)return;
    lst.push({v:[H(d+" — "+st+" : "+L.length+" enseignant(s)"),H(""),H(""),H(""),H(""),H(""),H(""),H(""),H("")]});
    L.forEach((p,i)=>{const[n,pr]=p.pren?[p.nomB,p.pren]:annScinder(p.nom);lst.push([d,st,i+1,n,pr,p.matricule,p.etab,p.commune,p.wa])});
  }));
  return[{nom:"Effectifs discipline x statut",rows:eff,larg:[24,16,10,8,12,14,10]},{nom:"Listes par discipline",rows:lst,larg:[20,16,6,22,26,16,30,12,16]}];
}
async function annExcel(){
  const P=annFusion(await annCharger());
  const H=v=>({v,s:3});
  const oui=(p,k)=>p.r[k]?"Oui":"Non";
  const e1=[{v:["Nom","Prénoms","Discipline","Statut","Numéro matricule","Diplôme académique","Diplôme professionnel","Collège","Commune","E-mail","Numéro WhatsApp"].concat(ANN_COL.map(c=>c[1])).map(H)}];
  P.forEach(p=>{const[n,pr]=p.pren?[p.nomB,p.pren]:annScinder(p.nom);
    e1.push([n,pr,(typeof NOM_MAT!=="undefined"&&NOM_MAT[p.matiere])||p.matiere||"",p.statut,p.matricule,p.da,p.dp,p.etab,p.commune,p.email,p.wa].concat(ANN_COL.map(c=>oui(p,c[0]))))});
  const rec=[{v:[H("Fonction"),H("Nombre de personnes")]}];
  ANN_COL.forEach(c=>rec.push([c[1],P.filter(p=>p.r[c[0]]).length]));
  rec.push(["Personnes distinctes",P.length]);
  rec.push(["Dont avec fiche du formulaire (statut ou diplômes)",P.filter(p=>p.statut||p.da||p.dp).length]);
  telechargerBlob(classeurXLSX([
    {nom:"Annuaire",rows:e1,larg:[22,26,18,14,14,20,22,30,12,30,16,11,6,9,9,6,11,6]},
    {nom:"Récapitulatif",rows:rec,larg:[46,20]}].concat(annFeuilles(P))),"Annuaire-Donga-"+aujourdhui()+".xlsx");
  return P;
}
/* lecture d'un CSV (Google Sheet) : séparateur , ; ou tabulation, guillemets */
function annLireCSV(t){
  t=String(t).replace(/^\uFEFF/,"");
  const l1=t.split(/\r?\n/)[0]||"";
  const sep=[";","\t",","].map(c=>[c,l1.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const R=[];let r=[],c="",q=false;
  for(let i=0;i<t.length;i++){const ch=t[i];
    if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}
    else if(ch==='"')q=true;
    else if(ch===sep){r.push(c);c=""}
    else if(ch==="\n"){r.push(c);R.push(r);r=[];c=""}
    else if(ch!=="\r")c+=ch;
  }
  if(c||r.length){r.push(c);R.push(r)}
  return R.filter(x=>x.some(v=>String(v).trim()));
}
function annAnalyser(t){
  const R=annLireCSV(t);if(R.length<2)return{err:"Fichier vide."};
  const n=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const H=R[0].map(n),f=re=>H.findIndex(h=>re.test(h));
  const ix={nom:H.findIndex(h=>h==="nom"),prenoms:f(/^prenom/),matiere:f(/discipline|matiere/),statut:f(/statut/),matricule:f(/matricule/),
    diplome_acad:f(/diplome.*acad/),diplome_pro:f(/diplome.*prof/),college:f(/college|etablissement/),commune:f(/commune/),email:f(/mail/),whatsapp:f(/whatsapp|telephone/),en_classe:f(/situation|fonction/)};
  if(ix.matricule<0||ix.nom<0)return{err:"Colonnes « Nom » et « Numéro matricule » introuvables : utilisez le fichier téléchargé depuis le Google Sheet des réponses."};
  const g=(x,i)=>i>=0&&x[i]!=null?String(x[i]).trim():"";
  const L=R.slice(1).map(x=>Object.fromEntries(Object.keys(ix).map(k=>[k,g(x,ix[k])]))).filter(o=>o.matricule);
  return{L,ign:R.length-1-L.length};
}
async function dirAnnuaire(){
  const z=$("#zone");
  z.innerHTML='<div class="card"><h3>Annuaire du personnel</h3><p class="mut">Fichier Excel de toutes les personnes enregistrées sur la plateforme : enseignants, AE, censeurs, directeurs, CP, inspecteurs et IC, avec le statut et les diplômes issus du formulaire de recensement. Une personne qui cumule plusieurs fonctions n\'apparaît qu\'une fois.</p><div id="annr"><p>Chargement…</p></div></div><div class="card"><h3>Importer les réponses du formulaire</h3><p class="mut">Téléchargez le Google Sheet des réponses en CSV (Fichier → Télécharger → Valeurs séparées par des virgules), puis choisissez-le ici. Les personnes sont reconnues par leur matricule : un nouvel import met à jour leur fiche, sans doublon.</p><input type="file" id="annf" accept=".csv,.txt,text/csv"><div id="annm"></div></div>';
  const rendre=async()=>{
    try{
      ANN.l=null;const P=annFusion(await annCharger());
      $("#annr").innerHTML=`<p><b>${P.length}</b> personne(s) distincte(s), dont <b>${P.filter(p=>p.statut||p.da||p.dp).length}</b> avec fiche du formulaire</p><table><tr><th>Fonction</th><th>Nombre</th></tr>${ANN_COL.map(c=>`<tr><td>${c[1]}</td><td>${P.filter(p=>p.r[c[0]]).length}</td></tr>`).join("")}</table><button class="ok" id="annx" style="margin-top:10px">Télécharger l'annuaire (Excel)</button><p class="mut">Données personnelles destinées au CCIP : ne pas diffuser.</p>`;
      $("#annx").onclick=()=>annExcel().catch(e=>alert(e.message));
    }catch(e){$("#annr").innerHTML=`<div class="msg err">${esc(/annuaire_personnel|importer_annuaire|_annuaire_ok/.test(e.message)?"Fonction manquante : lancez supabase-ajout26.sql dans Supabase.":e.message)}</div>`}
  };
  $("#annf").onchange=async e=>{
    const f=e.target.files[0];if(!f)return;const m=$("#annm");
    let t=await f.text();if(t.includes("\uFFFD"))t=new TextDecoder("windows-1252").decode(await f.arrayBuffer());
    const a=annAnalyser(t);if(a.err){m.innerHTML=`<div class="msg err">${esc(a.err)}</div>`;return}
    m.innerHTML=`<p>${a.L.length} fiche(s) lue(s)${a.ign?", "+a.ign+" ignorée(s) (sans matricule)":""}.</p><button class="ok" id="anni">Importer</button>`;
    $("#anni").onclick=async()=>{
      try{let n=0,au=0;for(let i=0;i<a.L.length;i+=200){const r=await rpc("importer_annuaire",{p_lignes:a.L.slice(i,i+200)});n+=r.n||0;au+=r.autre_enseignement||0}
        m.innerHTML=`<div class="msg ok">${n} fiche(s) enregistrée(s) ou mises à jour.${au?" "+au+" fiche(s) non enregistrée(s) : elles concernent l'autre enseignement (général ou technique).":""}</div>`;rendre()}
      catch(err){m.innerHTML=`<div class="msg err">${esc(/importer_annuaire/.test(err.message)?"Fonction manquante : lancez supabase-ajout26.sql dans Supabase.":err.message)}</div>`}
    };
  };
  rendre();
}
