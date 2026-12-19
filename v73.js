/* v73 : l'AE envoie son point de la semaine au formulaire Google du département */
const FM_ID_PROD="1FAIpQLSftC9nNGyhnNDFmQ-ot8OkrmEDbXVkjr3j3zxVqLLCsYzH1xw";
function fmId(){try{return localStorage.getItem("FORM_ID_TEST")||FM_ID_PROD}catch(_){return FM_ID_PROD}}
const FM_E={nom:"entry.2146493357",contact:"entry.1773379318",matiere:"entry.1515806929",commune:"entry.723676704",etab:"entry.1484452130",semaine:"entry.609443062",prevu:"entry.608493683",bas:"entry.1890831395",exBas:"entry.6634560",inBas:"entry.1276934546",haut:"entry.474993521",exHaut:"entry.275743732",inHaut:"entry.1687376841",raisons:"entry.145202277",dole:"entry.1854302902"};
const FM_MAT={ALLEMAND:"ALLEMAND",ANGLAIS:"ANGLAIS",ECONOMIE:"ECONOMIE",EPS:"EPS",ESPAGNOL:"ESPAGNOL",FRANCAIS:"FRANCAIS",HG:"HIST-GEO",MATHS:"MATHEMATIQUES",PCT:"PCT",PHILO:"PHILOSOPHIE",SVT:"SVT"};
const FM_COMMUNES=["BASSILA","COPARGO","DJOUGOU","OUAKE"];
const FM_TAUX=[0,5.5,10,14.5,19,23.5,28,32.5,37,41.5,46,50.5,55,59.5,64,68.5,73,77.5,82,86.5,91,95.5,100];
const fmTxt=v=>String(v).replace(".",",");
const FM_EX=["3ème","Tle A2","Tle B","Tle C","Tle D","Tle STT","Tle STI"];
const FM_IN=["6ème","5ème","4ème","2nde A2","2nde B","2nde C","2nde D","2nde STT","2nde STI","1ère A2","1ère B","1ère C","1ère D","1ère STT","1ère STI"];
const FM_ETABS=["CEG 1 BASSILA","CEG 2 BASSILA","CEG AKPAO-OGOU","CEG ALEDJO","CEG ALEDJO-PARTAGO","CEG AORO","CEG BIGUINA","CEG BODI","CEG IGBERE","CEG IGBO-DOGUE","CEG KIKELE","CEG KODOWARI","CEG KOÏWALI","CEG KPREKETE","CEG LANTAL","CEG MANIGRI","CEG NAGAYILE","CEG PENESSOULOU","CEG WANNOU","CEG ANANDANA","CEG COPARGO","CEG PABEGOU","CEG TANEKA KOKO","CEG ANOUM","CEG ASSOLINGA","CEG BAKOU","CEG 1 DJOUGOU","CEG 2 DJOUGOU","CEG 3 DJOUGOU","CEG BAREI","CEG BARIENOU","CEG BATOULOU","CEG BELLEFOUNGOU","CEG BOUGOU","CEG DARINGA","CEG DJAKPINGOU","CEG DONGA","CEG FOUMBEA","CEG FOUNGA","CEG GAOUGA","CEG KOLOKONDE","CEG KPATOUGOU","CEG KPEBOUKO","CEG MONE","CEG ONKLOU","CEG PAPARAPANGA","CEG PARTAGO","CEG PELEBINA","CEG SEROU","CEG SOUBROUKOU","CEG TOKO-TOKO","CEG VANHOUI","LTCI DJOUGOU","CEG AGUE GARBA","CEG ALINDAOU","CEG ASSODE","CEG CP DOMPAGO","CEG 2 DOMPAGO","CEG GBAOU","CEG KASSOUA-ALLAH","CEG KOMDE","CEG OUAKE","CEG SEMERE","CEG TCHALINGA"];
const fmN=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"");
const fmProche=v=>FM_TAUX.reduce((b,x)=>Math.abs(x-v)<Math.abs(b-v)?x:b,FM_TAUX[0]);
function fmEtab(nom){const k=impCle(nom);return FM_ETABS.find(x=>impCle(x)===k)||nom}
function fmCommune(t){const n=fmN(t);return FM_COMMUNES.find(x=>fmN(x)===n)||""}
function fmClasseLib(r,mat){return r.classe_formulaire||clsNomAE(mat,r.classe_code)}
function fmCalcul(rows,mat){
  const R=rows.map(r=>({r,v:Number(r.taux_realise),p:Number(r.taux_prevu)})).filter(x=>isFinite(x.v));
  if(!R.length)return null;
  const mn=Math.min(...R.map(x=>x.v)),mx=Math.max(...R.map(x=>x.v));
  const cl=(sel)=>{const ex=new Set(),inn=new Set();
    sel.forEach(x=>{const k=fmN(fmClasseLib(x.r,mat));const e=FM_EX.find(y=>fmN(y)===k),i=FM_IN.find(y=>fmN(y)===k);if(e)ex.add(e);else if(i)inn.add(i)});
    return {ex:ex.size?[...ex]:["Néant"],inn:inn.size?[...inn]:["Néant"]}};
  const bas=cl(R.filter(x=>x.v===mn)),haut=cl(R.filter(x=>x.v===mx));
  const ps=R.map(x=>x.p).filter(isFinite),cnt={};ps.forEach(p=>cnt[p]=(cnt[p]||0)+1);
  const pm=ps.length?Number(Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0]):0;
  const mot=[...new Set(R.filter(x=>x.v===mn).map(x=>(x.r.motif||"").trim()).filter(Boolean))].join(" ; ").slice(0,300);
  const hors=rows.filter(r=>{const k=fmN(fmClasseLib(r,mat));return !FM_EX.concat(FM_IN).some(y=>fmN(y)===k)}).length;
  return {prevu:fmProche(pm),bas:fmProche(mn),haut:fmProche(mx),basC:bas,hautC:haut,raisons:mot,n:R.length,hors};
}
const _aeValider73=aeValider;
aeValider=async function(){await _aeValider73();if(AE.tab==="valider"&&AE.cur&&$("#zone")&&!$("#fm73"))fmBloc()};
function fmBloc(){
  const z=$("#zone"),c=AE.cur,s=semAE();if(!s)return;
  const d=document.createElement("div");d.className="card";d.id="fm73";z.appendChild(d);
  if(!FM_MAT[c.matiere]){d.innerHTML='<h3>Formulaire du département</h3><p class="mut">Cette discipline n\'existe pas dans le formulaire du département.</p>';return}
  const cle="fm_sent|"+c.etablissement_id+"|"+c.matiere+"|"+s;let deja="";try{deja=localStorage.getItem(cle)||""}catch(_){}
  d.innerHTML=`<h3>Envoyer le point au formulaire du département</h3><p class="mut">Prépare la réponse du formulaire « Suivi Progression DONGA » à partir de vos points <b>validés</b> de la semaine ${s}. Vous vérifiez avant l'envoi. Ne remplissez pas aussi le formulaire à la main : la réponse serait en double.</p>
  ${deja?`<div class="msg ok">Déjà envoyé le ${esc(deja)} (cet appareil).</div>`:""}<button class="ok" id="fmb">${deja?"Préparer un nouvel envoi":"Préparer l'envoi"}</button><div id="fmz"></div>`;
  $("#fmb").onclick=()=>fmPrepare(c,s,cle);
}
async function fmPrepare(c,s,cle){
  const zz=$("#fmz");zz.innerHTML="<p>Chargement…</p>";
  try{
    const [rows,cls,et]=await Promise.all([
      rest(`soumissions?select=*&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}&semaine=eq.${s}&statut=eq.valide`),
      rest(`classes_enseignant?select=enseignant_id,classe_code,division,classe_formulaire&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}`).catch(()=>[]),
      rest(`etablissements?select=nom,commune&id=eq.${c.etablissement_id}`).catch(()=>[])]);
    await chargerMat(c.matiere);
    const dec=new Map();cls.forEach(x=>{if(!dec.has(x.enseignant_id))dec.set(x.enseignant_id,[]);dec.get(x.enseignant_id).push(x)});
    const ok=rows.filter(r=>{const L=dec.get(r.enseignant_id);return !L||L.some(x=>(x.classe_code===r.classe_code&&normDiv(x.division)===normDiv(r.division))||(x.classe_formulaire&&x.classe_formulaire===r.classe_formulaire&&normDiv(x.division)===normDiv(r.division)))});
    const K=fmCalcul(ok,c.matiere);
    if(!K){zz.innerHTML='<div class="msg err">Aucun point validé cette semaine : validez d\'abord les points de vos enseignants.</div>';return}
    const nom=(c.etablissements&&c.etablissements.nom)||(et[0]&&et[0].nom)||"",commune=fmCommune(et[0]&&et[0].commune);
    let contact="";try{contact=localStorage.getItem("fm_contact")||""}catch(_){}
    const L=a=>a.join(", ");
    zz.innerHTML=`<div class="card" style="background:#f6f8fb">
    <p><b>${esc(fmEtab(nom))}</b> · ${esc(FM_MAT[c.matiere])} · Semaine N°${s} · ${K.n} point(s) validé(s)</p>
    <div style="display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;margin:8px 0;word-break:break-word">
    <div class="mut">Taux d'exécution prévu</div><div><b>${fmTxt(K.prevu)} %</b></div>
    <div class="mut">Taux le plus bas</div><div><b>${fmTxt(K.bas)} %</b><br>examen : ${esc(L(K.basC.ex))}<br>intermédiaire : ${esc(L(K.basC.inn))}</div>
    <div class="mut">Taux le plus haut</div><div><b>${fmTxt(K.haut)} %</b><br>examen : ${esc(L(K.hautC.ex))}<br>intermédiaire : ${esc(L(K.hautC.inn))}</div></div>
    ${K.hors?`<p class="mut">${K.hors} point(s) d'une classe absente du formulaire (ex. 6ème–3ème, 2nde–Tle) ne sont pas comptés dans les classes.</p>`:""}
    <label>Nom et prénom de l'animateur</label><input id="fmn" value="${esc(c.nom||"")}">
    <label>Contact (WhatsApp)</label><input id="fmc" inputmode="tel" value="${esc(contact)}">
    ${commune?"":`<label>Commune</label><select id="fmm"><option value="">— choisir —</option>${FM_COMMUNES.map(x=>`<option>${x}</option>`).join("")}</select>`}
    <label>Raisons du taux le plus bas</label><textarea id="fmr" rows="2">${esc(K.raisons||"RAS")}</textarea>
    <label>Doléances – suggestions – besoins (facultatif)</label><textarea id="fmd" rows="2"></textarea>
    <button class="ok" id="fme">Envoyer au formulaire du département</button><div id="fmx"></div></div>`;
    $("#fme").onclick=async()=>{
      const m=$("#fmx"),n=$("#fmn").value.trim(),t=$("#fmc").value.trim(),cm=commune||($("#fmm")&&$("#fmm").value);
      if(!n||!t)return note(m,"Nom et contact obligatoires");if(!cm)return note(m,"Choisissez la commune");
      const P=new URLSearchParams();
      P.append(FM_E.nom,n);P.append(FM_E.contact,t);P.append(FM_E.matiere,FM_MAT[c.matiere]);P.append(FM_E.commune,cm);P.append(FM_E.etab,fmEtab(nom));
      P.append(FM_E.semaine,"Semaine N°"+s);P.append(FM_E.prevu,fmTxt(K.prevu));P.append(FM_E.bas,fmTxt(K.bas));P.append(FM_E.haut,fmTxt(K.haut));
      K.basC.ex.forEach(x=>P.append(FM_E.exBas,x));K.basC.inn.forEach(x=>P.append(FM_E.inBas,x));
      K.hautC.ex.forEach(x=>P.append(FM_E.exHaut,x));K.hautC.inn.forEach(x=>P.append(FM_E.inHaut,x));
      P.append(FM_E.raisons,$("#fmr").value.trim()||"RAS");P.append(FM_E.dole,$("#fmd").value.trim());
      try{
        $("#fme").disabled=true;
        await fetch("https://docs.google.com/forms/d/e/"+fmId()+"/formResponse",{method:"POST",mode:"no-cors",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:P.toString()});
        try{localStorage.setItem("fm_contact",t);localStorage.setItem(cle,new Date().toLocaleString("fr-FR"))}catch(_){}
        try{await rpc("enregistrer_envoi",{p_semaine:parseInt(s,10),p_etab:c.etablissement_id,p_matiere:c.matiere,p_contact:t,p_par:"ae"})}catch(_){}
        zz.innerHTML='<div class="msg ok">Envoyé au formulaire du département. Google ne confirme pas la réception à l\'application : demandez au responsable du formulaire de vérifier votre première réponse.</div>';
      }catch(e){$("#fme").disabled=false;note(m,"Envoi impossible : "+e.message+" (connexion ?)")}
    };
  }catch(e){zz.innerHTML='<div class="msg err">'+esc(e.message)+'</div>'}
}
