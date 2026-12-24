/* Authenticated access to private Lab COAs. No service key in browser. */
const PJReports=(()=>{
 const base='https://dsgwmhurihhjmprlofdy.supabase.co',key="sb_publishable_Ao3s4XucmE57E0iFGUUucg_ZZDMtYIH",storage='pj-private-session',bucket='pj-private-reports';
 const path=s=>s.split('/').map(encodeURIComponent).join('/');
 const duration=86400000;
 function clear(){try{localStorage.removeItem(storage);sessionStorage.removeItem(storage)}catch{}}
 function store(s){if(!s){clear();return null}const v={...s,pj_signed_in_at:s.pj_signed_in_at||Date.now(),expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)};localStorage.setItem(storage,JSON.stringify(v));sessionStorage.removeItem(storage);return v}
 function session(){try{const s=JSON.parse(localStorage.getItem(storage)||'null');if(!s?.access_token)return null;if(!s.pj_signed_in_at||Date.now()-s.pj_signed_in_at>=duration){clear();return null}return s}catch{return null}}
 let pending;
 async function refresh(force=false,previous){const work=async()=>{let s=session();if(!s?.access_token)throw Error('Sign in again.');if((!force||previous&&previous!==s.access_token)&&s.expires_at*1000>Date.now()+30000)return s;const r=await fetch(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token}),cache:'no-store'});if(!r.ok){const current=session();if(current?.user?.id===s.user?.id&&current.refresh_token!==s.refresh_token&&current.expires_at*1000>Date.now()+30000)return current;if([400,401,403].includes(r.status)&&current?.refresh_token===s.refresh_token){let code;try{code=(await r.json()).error_code}catch{}if(['refresh_token_not_found','refresh_token_already_used','session_not_found'].includes(code))clear()}throw Error('Unable to refresh session. Try again or sign in.')}const next=await r.json();const current=session();if(current?.refresh_token!==s.refresh_token){if(current?.user?.id===s.user?.id&&current.expires_at*1000>Date.now()+30000)return current;throw Error('Session changed. Try again.')}return store({...next,pj_signed_in_at:s.pj_signed_in_at})};if(!pending)pending=(navigator.locks?navigator.locks.request('pj-auth-refresh',work):work()).finally(()=>{pending=null});return pending}
 async function token(){return (await refresh()).access_token}
 async function request(endpoint,opts={}){
   const owner=session()?.user?.id;const t=await token();if(!owner||session()?.user?.id!==owner)throw Error('Session changed. Sign in again.');
   const send=t=>fetch(base+endpoint,{...opts,cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+t,...opts.headers}});let r=await send(t);if(r.status===401){if(session()?.user?.id!==owner)throw Error('Session changed.');const next=await refresh(true,t);if(next.user?.id!==owner)throw Error('Session changed.');r=await send(next.access_token)}if(session()?.user?.id!==owner)throw Error('Session changed.');
   if(!r.ok){let msg='Access denied or request unavailable.';try{const body=await r.json();if(endpoint.startsWith('/functions/'))msg=body.error||msg}catch{}const error=new Error(r.status===401?'Session expired. Sign in again.':msg);error.status=r.status;throw error}
   return r.status===204?null:r.json();
 }
 async function member(){const r=await request('/rest/v1/pj_inventory_members?select=slot');if(!Array.isArray(r)||r.length!==1)throw Error('Authorized membership required.');return r[0]}
 async function get(id){await member();return request('/rest/v1/pj_testing_reports?select=report_number,online_url,storage_path&peptide_id=eq.'+encodeURIComponent(id)+'&order=report_number')}
 async function sign(pathname){
   await member();
   const r=await request('/storage/v1/object/sign/'+bucket+'/'+path(pathname),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:60})});
   const raw=r.signedURL||r.signedUrl;if(typeof raw!=='string')throw Error('Report unavailable.');
   const u=new URL(raw.startsWith('/object/')?'/storage/v1'+raw:raw,base);
   if(u.origin!==base||!u.pathname.startsWith('/storage/v1/object/sign/'+bucket+'/'))throw Error('Invalid document URL.');
   return u.href;
 }
 async function admin(token,body){return request('/functions/v1/pj-report-admin',{method:'POST',headers:{'x-pj-github':token,...(body instanceof FormData?{}:{'Content-Type':'application/json'})},body:body instanceof FormData?body:JSON.stringify(body)})}
 function signInHref(){return 'account.html?return='+encodeURIComponent(location.pathname.split('/').pop()+location.search)}
 function openWindow(){const w=window.open('about:blank','_blank');if(!w)throw Error('Allow pop-ups to open the report.');w.opener=null;return w}
 async function open(id,n,type){
   const w=openWindow();
   try{const r=(await get(id)).find(x=>x.report_number===n);if(!r)throw Error('Report unavailable.');
     const href=type==='file'?await sign(r.storage_path):r.online_url;
     const u=new URL(href);if(!['http:','https:'].includes(u.protocol))throw Error('Invalid report URL.');
     w.location.replace(u.href);
   }catch(e){w.close();throw e}
 }
 async function catalogMetadata(){await member();const rows=await request('/rest/v1/pj_private_catalog_metadata?select=peptide_id,metadata');return Object.fromEntries(rows.map(r=>[r.peptide_id,r.metadata]));}
 async function seller(id){await member();const rows=await request('/rest/v1/pj_seller_details?select=seller_name,seller_website,seller_contact,batch_number&peptide_id=eq.'+encodeURIComponent(id));return rows[0]||{seller_name:'',seller_website:'',seller_contact:'',batch_number:''}}
 async function sellerNames(){await member();const rows=await request('/rest/v1/pj_seller_details?select=peptide_id,seller_name');return Object.fromEntries(rows.map(r=>[r.peptide_id,r.seller_name]));}
 async function batchNumbers(){await member();const rows=await request('/rest/v1/pj_seller_details?select=peptide_id,batch_number');return Object.fromEntries(rows.map(r=>[r.peptide_id,r.batch_number]));}
 return {session,store,clear,refresh,request,member,get,sign,admin,catalogMetadata,seller,sellerNames,batchNumbers,signInHref,open,hasSession:()=>!!session()?.access_token};
})();