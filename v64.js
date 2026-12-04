/* ====== v64 : pilotage par commune, journal, sauvegardes automatiques, message groupé, classes vues par le directeur ====== */
const fdt=d=>new Date(d).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});

/* ---- 1. Direction / IC : pilotage par commune ---- */
async function dirPilotage(){
  const z=$("#zone");
  z.innerHTML=`<div class="card"><h3>Pilotage par commune</h3><p class="mut">Pour chaque commune : combien de collèges ont un AE, un directeur, des enseignants inscrits et des points envoyés. Pour savoir où relancer.</p>
  <label>Semaine n°</label><div class="row"><input id="ps" inputmode="numeric" value="${esc(DIR.sem)}" style="flex:2"><button id="pok" class="sec" style="margin:0">Afficher</button></div></div><div id="pr"></div>`;
  const go=async()=>{
    const s=parseInt($("#ps").value,10),pr=$("#pr");DIR.sem=$("#ps").value;
    if(!(s>=1&&s<=45)){pr.innerHTML='<div class="msg err">Semaine entre 1 et 45</div>';return}
    pr.innerHTML='<div class="card">Chargement…</div>';
    try{
      const r=await rpc("pilotage_colleges",{p_semaine:s});
      const L=r.liste||[];
      if(!L.length){pr.innerHTML='<div class="msg info">Aucun collège enregistré.</div>';return}
      const pc=(a,b)=>b?Math.round(1000*a/b)/10:0;
      const g={};L.forEach(x=>{const o=g[x.commune]=g[x.commune]||{c:x.commune,n:0,ae:0,dir:0,ens:0,env:0,val:0,att:0,aucun:0};
        o.n++;if(x.nb_ae>0)o.ae++;if(x.nb_dir>0)o.dir++;o.ens+=x.nb_ens;o.env+=x.nb_ens_envoye;o.val+=x.nb_valides;o.att+=x.nb_attente;if(x.nb_points===0)o.aucun++});
      const C=Object.values(g).sort((a,b)=>a.c.localeCompare(b.c,"fr"));
      const T=C.reduce((t,o)=>({c:"Donga",n:t.n+o.n,ae:t.ae+o.ae,dir:t.dir+o.dir,ens:t.ens+o.ens,env:t.env+o.env,val:t.val+o.val,att:t.att+o.att,aucun:t.aucun+o.aucun}),{c:"Donga",n:0,ae:0,dir:0,ens:0,env:0,val:0,att:0,aucun:0});
      const ligne=o=>`<tr><td><b>${esc(o.c)}</b></td><td>${o.n}</td><td>${o.ae}</td><td>${o.dir}</td><td>${o.ens}</td><td>${o.env}</td><td><b>${pc(o.env,o.ens)} %</b></td><td>${o.val}</td><td>${o.att}</td><td>${o.aucun}</td></tr>`;
      const afaire=x=>{const a=[];if(!x.nb_ae)a.push("Pas d'AE");if(!x.nb_dir)a.push("Directeur non enregistré");if(!x.nb_ens)a.push("Aucun enseignant inscrit");else if(!x.nb_points)a.push("Aucun point envoyé");if(x.nb_attente)a.push(x.nb_attente+" à valider");return a.length?a.join(" · "):"OK"};
      pr.innerHTML=`<div class="card"><h3>Semaine ${s}</h3><div class="scroll"><table><tr><th>Commune</th><th>Collèges</th><th>Avec AE</th><th>Avec directeur</th><th>Enseignants inscrits</th><th>Ont envoyé</th><th>Taux d'envoi</th><th>Validés</th><th>À valider</th><th>Collèges sans point</th></tr>${C.map(ligne).join("")}${ligne(T)}</table></div>
        <p class="mut">« Ont envoyé » compte les enseignants qui ont au moins une classe envoyée cette semaine.</p><button class="sec sm" id="pcx">Télécharger en Excel</button></div>
        <div class="card"><h3>Collèges à relancer</h3><label>Commune</label><select id="pcm"><option value="">Toutes</option>${C.map(o=>`<option>${esc(o.c)}</option>`).join("")}</select>
        <div class="scroll" id="pcl"></div></div>`;
      const tab=()=>{const f=$("#pcm").value;$("#pcl").innerHTML=`<table><tr><th>Collège</th><th>Commune</th><th>AE</th><th>Ens.</th><th>Ont envoyé</th><th>À faire</th></tr>`+L.filter(x=>!f||x.commune===f).map(x=>({x,a:afaire(x)})).sort((p,q)=>(p.a==="OK")-(q.a==="OK")||p.x.etablissement.localeCompare(q.x.etablissement,"fr")).map(({x,a})=>`<tr><td>${esc(x.etablissement)}</td><td>${esc(x.commune)}</td><td>${x.nb_ae}</td><td>${x.nb_ens}</td><td>${x.nb_ens_envoye}</td><td>${a==="OK"?"✔ OK":esc(a)}</td></tr>`).join("")+"</table>"};
      $("#pcm").onchange=tab;tab();
      $("#pcx").onclick=()=>{const H=v=>({v,s:3}),Cc=v=>({v,s:2});
        telechargerBlob(classeurXLSX([{nom:"Communes",rows:[{v:[{v:"Pilotage par commune — semaine "+s,s:5}],h:24},[],{v:["Commune","Collèges","Avec AE","Avec directeur","Enseignants inscrits","Ont envoyé","Taux d'envoi (%)","Validés","À valider","Collèges sans point"].map(H),h:32}].concat(C.concat([T]).map(o=>({v:[o.c,o.n,o.ae,o.dir,o.ens,o.env,pc(o.env,o.ens),o.val,o.att,o.aucun].map(Cc),h:22}))),larg:[18,10,10,12,14,12,12,10,10,14],fusions:["A1:J1"]},
          {nom:"Collèges",rows:[{v:["Collège","Commune","AE","Directeur/censeur","Enseignants","Ont envoyé","Validés","À valider","À faire"].map(H),h:30}].concat(L.map(x=>({v:[x.etablissement,x.commune,x.nb_ae,x.nb_dir,x.nb_ens,x.nb_ens_envoye,x.nb_valides,x.nb_attente,afaire(x)].map(Cc),h:22}))),larg:[30,14,8,12,12,12,10,10,50]}]),"Pilotage-Donga-S"+s+".xlsx")};
    }catch(e){pr.innerHTML=`<div class="msg err">${esc(/pilotage_colleges/.test(e.message)?"Mise à jour du serveur à faire : exécutez supabase-ajout33.sql.":e.message)}</div>`}
  };
  $("#pok").onclick=go;$("#ps").onkeydown=e=>{if(e.key==="Enter")go()};go();
}

/* ---- 11. Journal des modifications ---- */
async function journalEcran(z,o){
  o=o||{};
  z.innerHTML=`<div class="card"><h3>Journal des modifications</h3><p class="mut">Qui a envoyé, corrigé, validé ou supprimé un point, et quand. Les 200 dernières actions.</p>
  <div class="row"><div><label>Semaine (facultatif)</label><input id="js" inputmode="numeric" placeholder="Toutes"></div><div><label>Nom de l'enseignant (facultatif)</label><input id="jn"></div></div>
  <button class="sec" id="jok">Afficher</button><div id="jr"></div></div>`;
  const go=async()=>{
    const jr=$("#jr");jr.innerHTML="<p>Chargement…</p>";
    let q="journal_modifs?select=*,etablissements(nom)&order=quand.desc&limit=200";
    if(o.etabs&&o.etabs.length)q+="&etablissement_id=in.("+o.etabs.join(",")+")";
    if(o.matiere)q+="&matiere=eq."+o.matiere;
    const s=parseInt($("#js").value,10);if(s>=1&&s<=45)q+="&semaine=eq."+s;
    const n=$("#jn").value.trim();if(n)q+="&enseignant=ilike.*"+encodeURIComponent(n.replace(/[*,()]/g," "))+"*";
    try{
      const L=await rest(q);
      if(!L.length){jr.innerHTML='<p class="mut">Aucune action enregistrée.</p>';return}
      jr.innerHTML=`<button class="sec sm" id="jcsv">Télécharger (CSV)</button><div class="scroll"><table><tr><th>Date</th><th>Par</th><th>Action</th>${o.col?"<th>Collège</th><th>Disc.</th>":""}<th>Enseignant</th><th>Classe</th><th>S</th><th>Détail</th></tr>${L.map(x=>`<tr><td>${fdt(x.quand)}</td><td>${esc(x.auteur)}</td><td><b>${esc(x.action)}</b></td>${o.col?`<td>${esc((x.etablissements||{}).nom||"")}</td><td>${esc(x.matiere||"")}</td>`:""}<td>${esc(x.enseignant||"")}</td><td>${esc(x.classe||"")}</td><td>${x.semaine||""}</td><td>${esc(x.detail)}</td></tr>`).join("")}</table></div>`;
      $("#jcsv").onclick=()=>telecharger("journal-modifications.csv",csv([["Date","Par","Action","Collège","Discipline","Enseignant","Classe","Semaine","Détail"]].concat(L.map(x=>[fdt(x.quand),x.auteur,x.action,(x.etablissements||{}).nom||"",x.matiere||"",x.enseignant||"",x.classe||"",x.semaine||"",x.detail]))));
    }catch(e){jr.innerHTML=`<div class="msg err">${esc(/journal_modifs/.test(e.message)?"Mise à jour du serveur à faire : exécutez supabase-ajout33.sql.":e.message)}</div>`}
  };
  $("#jok").onclick=go;go();
}
const dirJournal=()=>journalEcran($("#zone"),{col:true});
const aeJournal=()=>{
  const c=AE.cur;
  if(c)return journalEcran($("#zone"),{etabs:[c.etablissement_id],matiere:c.matiere});
  return journalEcran($("#zone"),{etabs:AE.cens.map(x=>x.etablissement_id),col:AE.cens.length>1});
};

/* ---- 10. Sauvegardes automatiques (carte ajoutée à l'onglet Sauvegarde de la Direction) ---- */
async function sauvAutoCarte(z){
  const d=document.createElement("div");d.className="card";d.id="sauvauto";
  d.innerHTML='<h3>Sauvegardes automatiques</h3><p class="mut">Chargement…</p>';z.prepend(d);
  const rendre=async()=>{
    try{
      const r=await rpc("lister_sauvegardes_auto",{}),L=r.liste||[];
      d.innerHTML=`<h3>Sauvegardes automatiques</h3><p class="mut">Une copie des données est faite chaque vendredi vers 3 h, et les 6 dernières sont gardées sur la plateforme. Elle protège contre une erreur de manipulation. Elle ne remplace pas la sauvegarde complète téléchargée sur votre appareil.</p>
      ${L.length?L.map(x=>`<p style="border-top:1px solid var(--br);padding-top:6px"><b>${new Date(x.cree_le).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})}</b> <span class="mut">${(x.resume.soumissions||0)} points · ${(x.resume.enseignants||0)} enseignants · ${(x.resume.affectations||0)} AE</span> <button class="sec sm" data-sa="${x.id}">Télécharger (Excel)</button></p>`).join(""):'<p class="mut">Aucune sauvegarde automatique pour le moment. Elles démarrent après la mise en place du planning dans Supabase (voir le fichier supabase-ajout33.sql). Vous pouvez en lancer une maintenant.</p>'}
      <button class="ok" id="sam">Sauvegarder maintenant</button><div id="sam2"></div>`;
      d.querySelectorAll("[data-sa]").forEach(b=>b.onclick=async()=>{
        const t=b.textContent;b.disabled=true;b.textContent="Préparation…";
        try{
          const q=await rpc("lire_sauvegarde_auto",{p_id:+b.dataset.sa});if(!q.ok)throw new Error("Sauvegarde introuvable");
          const f=Object.keys(q.contenu).map(nom=>{const rows=q.contenu[nom];const cols=rows.length?Object.keys(rows[0]):["(vide)"];
            const cell=v=>v==null?"":(typeof v==="object"?JSON.stringify(v):(typeof v==="string"&&v.length>2000?v.slice(0,2000):v));
            return {nom:nom.slice(0,30),rows:[{v:cols.map(c=>({v:c,s:3}))}].concat(rows.map(x=>cols.map(c=>cell(x[c])))),larg:cols.map(()=>18)}});
          telechargerBlob(classeurXLSX(f),"Sauvegarde-auto-"+(L.find(x=>String(x.id)===b.dataset.sa)||{cree_le:""}).cree_le.slice(0,10)+".xlsx");b.textContent=t;
        }catch(e){b.textContent="Échec : "+e.message}
        b.disabled=false;
      });
      $("#sam").onclick=async()=>{$("#sam").disabled=true;try{await rpc("sauvegarde_auto_maintenant",{});rendre()}catch(e){note($("#sam2"),e.message);$("#sam").disabled=false}};
    }catch(e){d.innerHTML=`<h3>Sauvegardes automatiques</h3><div class="msg err">${esc(/lister_sauvegardes_auto/.test(e.message)?"Mise à jour du serveur à faire : exécutez supabase-ajout33.sql.":e.message)}</div>`}
  };
  rendre();
}
const _dirSauv=dirSauv;dirSauv=async function(){await _dirSauv();const z=$("#zone");if(z&&!$("#sauvauto"))sauvAutoCarte(z)};

/* ---- 2 et 5. Suivi du collège : message groupé pour le groupe des AE + classes de chaque enseignant ---- */
function plusSuiviGroupe(zz,s,nomEtab,D){
  const pb=D.filter(d=>d.att>0||d.sans.length>0);
  if(!pb.length)return;
  const txt="📌 *Point de la semaine "+s+" — "+nomEtab+"*\n\nDisciplines à relancer :\n"+pb.map(d=>"• "+d.nom+" : "+[d.att?d.att+" point(s) à valider":"",d.sans.length?d.sans.length+" enseignant(s) sans point":""].filter(Boolean).join(", ")).join("\n")+"\n\nMerci aux AE concernés de valider et de relancer leurs collègues avant jeudi.\nPlateforme : https://suivi-donga.ddes-donga.workers.dev\n— Le Directeur";
  const c=document.createElement("div");c.className="card";
  c.innerHTML=`<h3>Message groupé aux AE</h3><p class="mut">Un seul message pour toutes les disciplines à relancer. Touchez « Envoyer sur WhatsApp », puis choisissez le groupe des AE de votre collège.</p>
  <textarea rows="${Math.min(10,4+pb.length)}" readonly id="mgt">${esc(txt)}</textarea>
  <a href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener"><button class="ok sm" type="button">Envoyer sur WhatsApp</button></a><button class="sec sm" id="mgc" type="button">Copier le message</button>`;
  zz.insertBefore(c,zz.children[1]||null);
  $("#mgc").onclick=async()=>{try{await navigator.clipboard.writeText(txt)}catch(e){$("#mgt").select();document.execCommand("copy")}$("#mgc").textContent="Copié ✔"};
}
async function plusSuiviClasses(zz,id,s,sou,ens,mats){
  let cls=[];try{cls=await rest("classes_enseignant?select=enseignant_id,classe_code,division&etablissement_id=eq."+id)}catch(e){return}
  for(const m of mats){try{await chargerMat(m)}catch(e){}}
  const nomCl=(m,code)=>{const x=(listeClasses(m)||[]).find(y=>y.code===code);return x?x.nom:code};
  const env=new Set(sou.filter(x=>x.statut!=="rejete").map(x=>x.enseignant_id+"|"+x.classe_code+"|"+String(x.division||"").toUpperCase()));
  const c=document.createElement("div");c.className="card";
  c.innerHTML="<h3>Enseignants et leurs classes</h3><p class=\"mut\">✔ point envoyé cette semaine · ✖ point manquant. Les classes sont renseignées par l'AE.</p>"+
    mats.map(m=>{const E=ens.filter(x=>x.matiere===m);if(!E.length)return"";
      return `<p><b>${esc(NOM_MAT[m]||m)}</b></p>`+E.map(e=>{const dec=cls.filter(x=>x.enseignant_id===e.id);
        return `<p style="margin:2px 0 2px 8px">${esc(e.nom)} : `+(dec.length?dec.map(x=>(env.has(e.id+"|"+x.classe_code+"|"+String(x.division||"").toUpperCase())?"✔ ":"✖ ")+esc(nomCl(m,x.classe_code)+(x.division?" "+x.division:""))).join(" · "):'<span class="mut">classes non renseignées</span>')+"</p>"}).join("")}).join("");
  zz.appendChild(c);
}
const _ds=dirSuivi;
dirSuivi=async function(){
  await _ds();
  try{
    const zz=$("#dsz");if(!zz||!zz.querySelector(".card h3,.card p"))return;
    const dl=AE.cens.filter(x=>x.role==="DIRECTEUR"),et=dl[Math.min(DS.idx,dl.length-1)],s=parseInt(DS.sem,10);
    if(!(s>=1&&s<=45)||!et)return;
    const id=et.etablissement_id;
    const [aff,ens,sou]=await Promise.all([rest("affectations?select=matiere&etablissement_id=eq."+id),rest("enseignants?select=id,nom,matiere&actif=eq.true&etablissement_id=eq."+id+"&order=nom"),rest("soumissions?select=enseignant_id,classe_code,division,statut,matiere&etablissement_id=eq."+id+"&semaine=eq."+s)]);
    const mats=[...new Set(aff.map(x=>x.matiere).concat(ens.map(x=>x.matiere)).concat(sou.map(x=>x.matiere)))].sort();
    const D=mats.map(m=>{const e=ens.filter(x=>x.matiere===m),r=sou.filter(x=>x.matiere===m),envoi=new Set(r.map(x=>x.enseignant_id));return {nom:NOM_MAT[m]||m,att:r.filter(x=>x.statut==="en_attente").length,sans:e.filter(x=>!envoi.has(x.id)).map(x=>x.nom)}});
    plusSuiviGroupe(zz,s,et.etablissements.nom,D);
    await plusSuiviClasses(zz,id,s,sou,ens,mats);
  }catch(e){}
};

/* ---- 8. Hors réseau : bandeau visible + nouvel essai d'envoi toutes les minutes ---- */
function majReseau(){
  let b=document.getElementById("hors");const off=navigator.onLine===false;
  if(off&&!b){b=document.createElement("div");b.id="hors";b.setAttribute("style","position:sticky;top:0;z-index:9999;background:#fff3cd;color:#664d03;padding:8px 12px;font-size:14px;text-align:center;border-bottom:1px solid #e0c36a");
    b.textContent="📴 Pas de réseau. Vous pouvez continuer à cocher vos notions : l'envoi partira dès que la connexion revient.";document.body.prepend(b)}
  else if(!off&&b)b.remove();
}
window.addEventListener("online",majReseau);window.addEventListener("offline",majReseau);majReseau();
setInterval(()=>{try{if(navigator.onLine!==false&&typeof fileLire==="function"&&fileLire().length)fileEssayer()}catch(e){}},60000);
