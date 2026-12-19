/* v74 : lien par collège (?etab=...) — bandeau de bienvenue sur la page d'accueil */
const _accueil74=accueil;
accueil=function(){
  _accueil74();
  try{
    const q=new URLSearchParams(location.search).get("etab");if(!q)return;
    const k=slug(q),c=COLLEGES_OFFICIELS.find(x=>slug(x[1])===k);if(!c)return;
    try{localStorage.setItem("etab_lien",c[1])}catch(_){}
    const d=document.createElement("div");d.className="card";d.style.cssText="background:#e8f1ec;border-color:#3d6b55";
    d.innerHTML='<b style="font-size:17px">'+esc(c[1])+'</b><div class="mut">Bienvenue ! Choisissez votre profil ci-dessous : enseignant, ou animateur d\'établissement (AE), censeur ou directeur.</div>';
    app.insertBefore(d,app.firstChild);
  }catch(_){}
};
