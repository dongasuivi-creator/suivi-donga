/* ====== v67 : classes déjà prises, message de bienvenue, relance groupée ====== */
const _nomMat=m=>(typeof NOM_MAT!=="undefined"&&NOM_MAT[m])||m;
function msgBienvenueAE(x){
  const et=x.etablissements&&x.etablissements.nom?x.etablissements.nom:"";
  return "Bonjour "+(x.nom||"")+",\n\nBienvenue sur la plateforme de suivi hebdomadaire de la progression (Donga). Vous êtes enregistré(e) comme Animateur d'Établissement (AE) en "+_nomMat(x.matiere)+(et?" au "+et:"")+".\n\n1) Ouvrez : "+SITE_URL+"\n2) Choisissez « AE / Censeur / Directeur » et connectez-vous avec votre e-mail"+(x.email?" ("+x.email+")":"")+" : un code à 8 chiffres vous est envoyé.\n3) Dans l'onglet « Enseignants », ajoutez vos collègues (bouton « Choisir dans le recensement ») et indiquez leurs classes.\n\nMerci.";
}
function msgBienvenueEns(nom,w,code){
  return "Bonjour "+nom+",\n\nBienvenue sur la plateforme de suivi hebdomadaire de la progression (Donga).\n\n1) Ouvrez : "+SITE_URL+"\n2) Connectez-vous avec votre numéro WhatsApp : "+w+" et votre code personnel : "+code+"\n3) Chaque semaine, cochez les séquences exécutées et envoyez votre point.\n\nNe partagez pas votre code. Merci.";
}
function bienvenueApres(zone,x){
  if(!zone)return;
  const t=msgBienvenueAE(x);
  zone.innerHTML=`<div class="msg good">AE ajouté. Envoyez-lui son message de bienvenue :<br>${typeof ctcLiens==="function"?ctcLiens(x,t,"Bienvenue sur la plateforme"):""}</div>`;
}

/* ---- 1. Classes déjà attribuées : grisées dans la liste ---- */
const _aeEns=aeEns;
aeEns=async function(){
  await _aeEns();
  try{
    const c=AE.cur,z=$("#zone");
    const [cls,ens]=await Promise.all([
      rest(`classes_enseignant?select=enseignant_id,classe_code,division&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}`),
      rest(`enseignants?select=id,nom&etablissement_id=eq.${c.etablissement_id}&matiere=eq.${c.matiere}`)]);
    const nom={};ens.forEach(e=>nom[e.id]=e.nom);
    const pris={};cls.forEach(x=>{pris[x.classe_code+"|"+normDiv(x.division)]={id:x.enseignant_id,nom:nom[x.enseignant_id]||"un collègue"}});
    const marque=id=>{
      const sn=z.querySelector('[data-cn="'+id+'"]'),sd=z.querySelector('[data-cd="'+id+'"]');if(!sn||!sd)return;
      [...sd.options].forEach(o=>{
        if(!o.dataset.t)o.dataset.t=o.textContent;
        const p=pris[sn.value+"|"+normDiv(o.value)];
        if(p&&p.id!==id){o.disabled=true;o.textContent=o.dataset.t+" — déjà : "+p.nom}
        else{o.disabled=false;o.textContent=o.dataset.t}
      });
      if(sd.selectedOptions[0]&&sd.selectedOptions[0].disabled){const ok=[...sd.options].find(o=>!o.disabled);if(ok)sd.value=ok.value}
    };
    z.querySelectorAll("[data-cn]").forEach(sn=>{const id=sn.dataset.cn;marque(id);sn.addEventListener("change",()=>marque(id))});
  }catch(e){}
};

/* ---- 3. Relance groupée (message unique pour tous les collègues sans point) ---- */
const _carteSans=carteSans;
carteSans=function(ens,rows,cls,s,mat){
  const h=_carteSans(ens,rows,cls,s,mat);
  if(!h)return h;
  try{
    const envoye=new Set(rows.filter(r=>r.statut!=="rejete").map(r=>r.enseignant_id+"|"+r.classe_code+"|"+normDiv(r.division)));
    const aEnv=new Set(rows.map(r=>r.enseignant_id));
    const L=[];
    ens.forEach(e=>{
      const dec=cls.filter(x=>x.enseignant_id===e.id);
      if(!dec.length){if(!aEnv.has(e.id))L.push(e.nom);return}
      const m=dec.filter(x=>!envoye.has(e.id+"|"+x.classe_code+"|"+normDiv(x.division)));
      if(m.length)L.push(e.nom+" ("+m.map(x=>clsLibAE(mat,x.classe_code,x.division)).join(", ")+")");
    });
    if(!L.length)return h;
    const j=new Date().getDay(),tard=(j===4||j===5||j===6||j===0);
    const txt="📌 *Point de la semaine "+s+" — "+_nomMat(mat)+"*\n\nChers collègues, merci d'envoyer votre point de progression sur la plateforme : "+SITE_URL+"\n\nPas encore reçu :\n"+L.map(x=>"• "+x).join("\n")+"\n\nPensez à cocher aussi toutes les séquences déjà exécutées. Merci.";
    window.__relG=txt;
    const carte=`<div class="card" style="${tard?"border:2px solid #d97706":""}"><h3>${tard?"⏰ Rappel de fin de semaine":"Relance groupée"} (${L.length})</h3>
      <p class="mut">Un seul message pour tous ceux qui n'ont pas encore envoyé. Touchez « Envoyer sur WhatsApp », puis choisissez votre groupe de collègues.</p>
      <textarea rows="${Math.min(10,4+L.length)}" readonly id="relgt">${esc(txt)}</textarea>
      <a href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener"><button class="ok sm" type="button">Envoyer sur WhatsApp</button></a><button class="sec sm" type="button" id="relgc">Copier le message</button></div>`;
    setTimeout(()=>{const b=$("#relgc");if(b)b.onclick=async()=>{try{await navigator.clipboard.writeText(window.__relG)}catch(e){$("#relgt").select();document.execCommand("copy")}b.textContent="Copié ✔"}},0);
    return carte+h;
  }catch(e){return h}
};
