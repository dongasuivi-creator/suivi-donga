/* v75 : suivi des envois + la Direction envoie les points manquants au formulaire du département */
/* 1) AE : avertir si le point a déjà été envoyé (par lui ou par la Direction) */
const _fmBloc75=fmBloc;
fmBloc=function(){
  _fmBloc75();
  (async()=>{try{
    const c=AE.cur,s=parseInt(semAE(),10);if(!c||!s||!$("#fm73")||!FM_MAT[c.matiere])return;
    const r=await rpc("envoi_statut",{p_semaine:s,p_etab:c.etablissement_id,p_matiere:c.matiere});
    if(r&&r.existe&&$("#fmb")){
      const q=new Date(r.le).toLocaleString("fr-FR"),p=r.par==="direction"?"la Direction":"vous-même";
      const d=document.createElement("div");d.className="msg ok";
      d.innerHTML="Point de la semaine "+s+" déjà envoyé au formulaire du département le "+esc(q)+" par "+p+". Inutile de le renvoyer.";
      $("#fmb").parentNode.insertBefore(d,$("#fmb"));
      $("#fmb").textContent="Renvoyer quand même";
    }}catch(_){}})();
};
/* 2) Direction : envoyer les points manquants */
const _dirParDisc75=dirParDisc;
dirParDisc=async function(){
  await _dirParDisc75();
  const z=$("#zone");if(!z||$("#env75"))return;
  const d=document.createElement("div");d.className="card";d.id="env75";z.appendChild(d);
  d.innerHTML=`<h3>Envoyer au formulaire les points manquants</h3>
  <p class="mut">Pour la semaine choisie ci-dessus : liste des collèges qui ont des points <b>validés</b> mais dont l'animateur n'a <b>pas</b> envoyé le point au formulaire du département. Le point est calculé comme pour l'animateur et envoyé avec <b>son</b> contact WhatsApp.</p>
  <label>Contact à utiliser si l'animateur n'en a pas</label><input id="e75c" inputmode="tel" placeholder="ex : 01 00 00 00 00">
  <button class="sec" id="e75l">Voir les points à envoyer</button><div id="e75r"></div>`;
  $("#e75l").onclick=()=>env75Lister();
};
function env75Cle(it){return it.etablissement_id+"|"+it.matiere}
async function env75Lister(){
  const R=$("#e75r"),s=parseInt(DIR.sem,10);
  if(!(s>=1&&s<=45)){R.innerHTML='<div class="msg err">Semaine entre 1 et 45</div>';return}
  R.innerHTML="<p>Chargement…</p>";
  try{
    const r=await rpc("envois_a_faire",{p_semaine:s});
    if(r&&r.ok===false)throw new Error(r.message||"Erreur");
    let L=(r.liste||[]).filter(x=>FM_MAT[x.matiere]);
    let deja=[];try{deja=await rest("points_formulaire?select=etablissement,matiere&semaine=eq."+s)}catch(_){}
    const dj=new Set(deja.map(x=>impCle(x.etablissement)+"|"+x.matiere));
    const nbDeja=L.filter(x=>dj.has(impCle(x.nom)+"|"+x.matiere)).length;
    L=L.filter(x=>!dj.has(impCle(x.nom)+"|"+x.matiere));
    ENV75={s,L};
    if(!L.length){R.innerHTML='<div class="msg ok">Rien à envoyer : tous les collèges ayant des points validés ont déjà envoyé'+(nbDeja?" ou figurent dans le formulaire importé ("+nbDeja+")":"")+".</div>";return}
    const dflt=$("#e75c").value.trim();
    R.innerHTML=`<p><b>${L.length}</b> point(s) à envoyer pour la semaine ${s}${nbDeja?` <span class="mut">(${nbDeja} ignoré(s) car déjà dans le formulaire importé)</span>`:""} :</p>
    <div class="scroll"><table><tr><th></th><th>Collège</th><th>Discipline</th><th>Animateur</th><th>Contact</th><th>Points</th></tr>
    ${L.map((x,i)=>{const ct=x.ae_whatsapp||dflt;return `<tr><td><input type="checkbox" class="e75k" data-i="${i}" ${ct?"checked":"disabled"}></td><td>${esc(x.nom)}</td><td>${esc(FM_MAT[x.matiere])}</td><td>${esc(x.ae_nom||"—")}</td><td>${ct?esc(ct)+(x.ae_whatsapp?"":" <span class='mut'>(par défaut)</span>"):"<b style='color:#b03030'>aucun</b>"}</td><td>${x.n}</td></tr>`}).join("")}</table></div>
    <p class="mut">Les lignes « aucun » ne peuvent pas être envoyées : renseignez un contact par défaut ci-dessus puis cliquez de nouveau sur « Voir les points à envoyer ».</p>
    <button class="ok" id="e75e">Envoyer les points cochés</button><div id="e75x"></div>`;
    $("#e75e").onclick=env75Envoyer;
  }catch(e){R.innerHTML=`<div class="msg err">${esc(e.message)}</div>`}
}
let ENV75=null;
async function env75Un(x,s,contact){
  const [rows,cls]=await Promise.all([
    rest(`soumissions?select=*&etablissement_id=eq.${x.etablissement_id}&matiere=eq.${x.matiere}&semaine=eq.${s}&statut=eq.valide`),
    rest(`classes_enseignant?select=enseignant_id,classe_code,division,classe_formulaire&etablissement_id=eq.${x.etablissement_id}&matiere=eq.${x.matiere}`).catch(()=>[])]);
  await chargerMat(x.matiere);
  const dec=new Map();cls.forEach(y=>{if(!dec.has(y.enseignant_id))dec.set(y.enseignant_id,[]);dec.get(y.enseignant_id).push(y)});
  const ok=rows.filter(r=>{const Lc=dec.get(r.enseignant_id);return !Lc||Lc.some(y=>(y.classe_code===r.classe_code&&normDiv(y.division)===normDiv(r.division))||(y.classe_formulaire&&y.classe_formulaire===r.classe_formulaire&&normDiv(y.division)===normDiv(r.division)))});
  const K=fmCalcul(ok,x.matiere);if(!K)throw new Error("aucun point valide");
  const cm=fmCommune(x.commune);if(!cm)throw new Error("commune inconnue ("+(x.commune||"vide")+")");
  const P=new URLSearchParams();
  P.append(FM_E.nom,x.ae_nom||"Animateur d'établissement");P.append(FM_E.contact,contact);P.append(FM_E.matiere,FM_MAT[x.matiere]);P.append(FM_E.commune,cm);P.append(FM_E.etab,fmEtab(x.nom));
  P.append(FM_E.semaine,"Semaine N°"+s);P.append(FM_E.prevu,fmTxt(K.prevu));P.append(FM_E.bas,fmTxt(K.bas));P.append(FM_E.haut,fmTxt(K.haut));
  K.basC.ex.forEach(v=>P.append(FM_E.exBas,v));K.basC.inn.forEach(v=>P.append(FM_E.inBas,v));
  K.hautC.ex.forEach(v=>P.append(FM_E.exHaut,v));K.hautC.inn.forEach(v=>P.append(FM_E.inHaut,v));
  P.append(FM_E.raisons,K.raisons||"RAS");P.append(FM_E.dole,"");
  await fetch("https://docs.google.com/forms/d/e/"+fmId()+"/formResponse",{method:"POST",mode:"no-cors",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:P.toString()});
  await rpc("enregistrer_envoi",{p_semaine:s,p_etab:x.etablissement_id,p_matiere:x.matiere,p_contact:contact,p_par:"direction"});
}
async function env75Envoyer(){
  const sel=[...document.querySelectorAll(".e75k:checked")].map(e=>ENV75.L[+e.dataset.i]),X=$("#e75x"),s=ENV75.s,dflt=$("#e75c").value.trim();
  if(!sel.length){note(X,"Cochez au moins une ligne");return}
  if(!confirm("Envoyer "+sel.length+" point(s) de la semaine "+s+" au formulaire du département ?\nCette action ne peut pas être annulée."))return;
  $("#e75e").disabled=true;let ok=0;const ko=[];
  for(let i=0;i<sel.length;i++){
    const x=sel[i];X.innerHTML="<p>Envoi "+(i+1)+" / "+sel.length+" : "+esc(x.nom)+" · "+esc(FM_MAT[x.matiere])+"…</p>";
    try{await env75Un(x,s,x.ae_whatsapp||dflt);ok++}catch(e){ko.push(x.nom+" · "+FM_MAT[x.matiere]+" : "+e.message)}
    await new Promise(r=>setTimeout(r,700));
  }
  X.innerHTML=`<div class="msg ${ko.length?"err":"ok"}"><b>${ok}</b> envoyé(s) sur ${sel.length}.${ko.length?"<br>Non envoyés :<br>"+ko.map(esc).join("<br>"):""}<br><span class="mut">Google ne confirme pas la réception : demandez au responsable du formulaire de vérifier.</span></div>`;
  $("#e75e").disabled=false;
}
