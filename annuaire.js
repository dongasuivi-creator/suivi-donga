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
    const wa=tel(x.whatsapp||"").slice(-8),nn=annNorm(x.nom),et=x.etablissement||"";
    const k1=nn&&"N|"+nn+"|"+et,k2=wa.length===8&&et&&"W|"+wa+"|"+et;
    let p=(k1&&ix[k1])||(k2&&ix[k2]);
    if(!p){p={nom:x.nom||"",matiere:"",etab:et,commune:"",matricule:"",wa:"",email:"",r:{}};P.push(p)}
    if(k1)ix[k1]=p;if(k2)ix[k2]=p;
    p.r[x.role]=1;
    if(!p.matiere&&x.matiere)p.matiere=x.matiere;
    if(!p.commune&&x.commune)p.commune=x.commune;
    if(!p.matricule&&x.matricule)p.matricule=x.matricule;
    if(!p.wa&&x.whatsapp)p.wa=x.whatsapp;
    if(!p.email&&x.email)p.email=x.email;
    if(String(x.nom||"").length>p.nom.length)p.nom=x.nom;
  });
  return P.sort((a,b)=>(a.etab||"~").localeCompare(b.etab||"~")||a.nom.localeCompare(b.nom));
}
const ANN_COL=[["ENSEIGNANT","Enseignant"],["AE","AE"],["CENSEUR","Censeur"],["DIRECTEUR","Directeur"],["CP","CP"],["INSPECTEUR","Inspecteur"],["IPD","IC"]];
async function annCharger(){
  if(!ANN.l)ANN.l=await rpc("annuaire_personnel",{});
  return ANN.l;
}
async function annExcel(){
  const P=annFusion(await annCharger());
  const H=v=>({v,s:3});
  const oui=(p,k)=>p.r[k]?"Oui":"Non";
  const e1=[{v:["Nom","Prénoms","Discipline","Établissement","Commune"].concat(ANN_COL.map(c=>c[1])).concat(["Matricule","WhatsApp","E-mail"]).map(H)}];
  P.forEach(p=>{const[n,pr]=annScinder(p.nom);
    e1.push([n,pr,(typeof NOM_MAT!=="undefined"&&NOM_MAT[p.matiere])||p.matiere||"",p.etab,p.commune].concat(ANN_COL.map(c=>oui(p,c[0]))).concat([p.matricule,p.wa,p.email]))});
  const rec=[{v:[H("Fonction"),H("Nombre de personnes")]}];
  ANN_COL.forEach(c=>rec.push([c[1],P.filter(p=>p.r[c[0]]).length]));
  rec.push(["Personnes distinctes",P.length]);
  telechargerBlob(classeurXLSX([
    {nom:"Annuaire",rows:e1,larg:[22,26,18,30,12,11,6,9,9,9,11,6,12,16,30]},
    {nom:"Récapitulatif",rows:rec,larg:[28,20]}]),"Annuaire-Donga-"+aujourdhui()+".xlsx");
  return P;
}
async function dirAnnuaire(){
  const z=$("#zone");
  z.innerHTML='<div class="card"><h3>Annuaire du personnel</h3><p class="mut">Fichier Excel de toutes les personnes enregistrées sur la plateforme : enseignants, AE, censeurs, directeurs, CP, inspecteurs et IC. Une personne qui cumule plusieurs fonctions n\'apparaît qu\'une fois, avec « Oui » dans chaque fonction.</p><div id="annr"><p>Chargement…</p></div></div>';
  try{
    const P=annFusion(await annCharger());
    $("#annr").innerHTML=`<p><b>${P.length}</b> personne(s) distincte(s)</p><table><tr><th>Fonction</th><th>Nombre</th></tr>${ANN_COL.map(c=>`<tr><td>${c[1]}</td><td>${P.filter(p=>p.r[c[0]]).length}</td></tr>`).join("")}</table><button class="ok" id="annx" style="margin-top:10px">Télécharger l'annuaire (Excel)</button><p class="mut">Données personnelles : ne pas diffuser.</p>`;
    $("#annx").onclick=()=>annExcel().catch(e=>alert(e.message));
  }catch(e){$("#annr").innerHTML=`<div class="msg err">${esc(e.message.includes("annuaire_personnel")?"Fonction manquante : lancez supabase-ajout25.sql dans Supabase.":e.message)}</div>`}
}
