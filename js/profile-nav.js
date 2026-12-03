/* BLFesport — avatar du compte connecté */
(() => {
  "use strict";
  const URL="https://qaamyuiwhnarkrpmfahk.supabase.co";
  const KEY="sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const link=document.getElementById("blfUserAvatarLink");
  const label=document.getElementById("blfUserAvatarLinkLabel");
  if(!link||!window.supabase?.createClient)return;
  const client=window.supabase.createClient(URL,KEY);
  const update=async session=>{
    const user=session?.user;
    link.hidden=!user;
    if(!user||!label)return;
    const {data}=await client.from("profiles").select("pseudo,avatar_url").eq("id",user.id).maybeSingle();
    if(data?.avatar_url){
      label.textContent="";
      link.style.backgroundImage='url("'+data.avatar_url.replace(/["\\]/g,"")+'")';
      link.style.backgroundSize="cover";
      link.style.backgroundPosition="center";
    }else{
      link.style.backgroundImage="";
      label.textContent=(data?.pseudo||user.email||"BLF").trim().slice(0,2).toUpperCase();
    }
  };
  client.auth.getSession().then(({data,error})=>{if(!error)update(data?.session||null);});
  client.auth.onAuthStateChange((_event,session)=>update(session));
})();