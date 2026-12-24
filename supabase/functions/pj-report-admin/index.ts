const bucket='pj-private-reports';
const allowedTypes:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/bmp':'bmp','image/tiff':'tiff','image/avif':'avif','image/heic':'heic','image/heif':'heif'};
function originAllowed(o:string){return o==='https://pepsjay.github.io'||o==='https://pepsjay.vercel.app'||/^https:\/\/pepsjay-[a-z0-9-]+-pepper-64ce\.vercel\.app$/.test(o)}
Deno.serve(async req=>{
 const origin=req.headers.get('Origin')||'', cors={'Access-Control-Allow-Origin':originAllowed(origin)?origin:'https://pepsjay.github.io','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-pj-github','Vary':'Origin','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||(origin&&!originAllowed(origin)))return reply({error:'Forbidden'},403);
 try{
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY')||req.headers.get('apikey');
 const token=req.headers.get('Authorization'),gh=req.headers.get('x-pj-github');
 if(!base||!service||!anon||!token?.startsWith('Bearer ')||!gh)return reply({error:'Sign in and connect GitHub as administrator.'},401);
 const authHeaders={apikey:anon,Authorization:token};
 const user=await fetch(base+'/auth/v1/user',{headers:authHeaders});
 if(!user.ok)return reply({error:'Sign in again.'},401);
 const member=await fetch(base+'/rest/v1/pj_inventory_members?select=slot',{headers:authHeaders});
 if(!member.ok||(await member.json()).length!==1)return reply({error:'Authorized membership required.'},403);
 const repo=await fetch('https://api.github.com/repos/pepsjay/pepsjay.github.io',{headers:{Authorization:'Bearer '+gh,Accept:'application/vnd.github+json','User-Agent':'PepperJayReportAdmin','X-GitHub-Api-Version':'2022-11-28'}});
 if(!repo.ok||!(await repo.json()).permissions?.admin)return reply({error:'GitHub repository administrator permission required.'},403);
 const serviceHeaders={apikey:service,Authorization:'Bearer '+service};
 const validId=(s:string)=>/^[a-zA-Z0-9_-]{1,150}$/.test(s);
 const pathUrl=(s:string)=>s.split('/').map(encodeURIComponent).join('/');
 const mime=req.headers.get('content-type')||'';
 if(mime.includes('multipart/form-data')){
   const fd=await req.formData(),id=String(fd.get('peptide_id')||''),n=Number(fd.get('report_number')),f=fd.get('file');
   if(!validId(id)||![1,2,3].includes(n)||!(f instanceof File)||!allowedTypes[f.type]||f.size<1||f.size>26214400)return reply({error:'Invalid report file or batch.'},400);
   const path='reports/'+id+'-report'+n+'-'+crypto.randomUUID()+'.'+allowedTypes[f.type];
   const up=await fetch(base+'/storage/v1/object/'+bucket+'/'+pathUrl(path),{method:'POST',headers:{...serviceHeaders,'Content-Type':f.type,'x-upsert':'false'},body:f});
   if(!up.ok)return reply({error:'Private upload failed.'},502);
   return reply({storage_path:path});
 }
 const body=await req.json(),id=String(body.peptide_id||'');
 if(body.action==='catalog_metadata'){
   const m=body.metadata;
   if(!validId(id)||!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!['pricePaid','vialCount','sellerPlatforms','reportAvailability'].includes(k))||JSON.stringify(m).length>16000)return reply({error:'Invalid catalog metadata.'},400);
   const save=await fetch(base+'/rest/v1/pj_private_catalog_metadata?on_conflict=peptide_id',{method:'POST',headers:{...serviceHeaders,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({peptide_id:id,metadata:m})});
   return save.ok?reply({ok:true}):reply({error:'Private metadata save failed.'},502);
 }
 if(body.action==='seller'){
   if(!validId(id)||typeof body.batch_number!=='string'||body.batch_number.length>4096||typeof body.seller_name!=='string'||body.seller_name.length>4096||typeof body.seller_website!=='string'||typeof body.seller_contact!=='string'||body.seller_website.length>4096||body.seller_contact.length>16000)return reply({error:'Invalid seller details.'},400);
   const save=await fetch(base+'/rest/v1/pj_seller_details?on_conflict=peptide_id',{method:'POST',headers:{...serviceHeaders,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({peptide_id:id,seller_name:body.seller_name,batch_number:body.batch_number,seller_website:body.seller_website,seller_contact:body.seller_contact})});
   if(!save.ok)return reply({error:'Private seller details could not be saved.'},502);
   return reply({ok:true});
 }
 if(!validId(id)||!Array.isArray(body.reports)||body.reports.length!==3)return reply({error:'Invalid report request.'},400);
 const oldRes=await fetch(base+'/rest/v1/pj_testing_reports?peptide_id=eq.'+encodeURIComponent(id)+'&select=report_number,storage_path',{headers:serviceHeaders});
 if(!oldRes.ok)return reply({error:'Unable to check existing reports.'},502);
 const old=await oldRes.json();
 const rows=[];
 for(const n of [1,2,3]){
   const r=body.reports.find((x:any)=>x.report_number===n);
   if(!r||typeof r.online_url!=='string'||typeof r.storage_path!=='string'||r.online_url.length>4096||r.storage_path.length>300)return reply({error:'Invalid report.'},400);
   if(r.online_url){let u;try{u=new URL(r.online_url)}catch{return reply({error:'Invalid report URL.'},400)}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return reply({error:'Invalid report URL.'},400)}
   if(r.storage_path){
     const existing=old.some((x:any)=>x.report_number===n&&x.storage_path===r.storage_path);
     if(!existing&&!r.storage_path.startsWith('reports/'+id+'-report'+n+'-'))return reply({error:'Invalid report attachment.'},400);
     if(r.storage_path.split('/').length!==2||r.storage_path.includes('..'))return reply({error:'Invalid report attachment.'},400);
     const check=await fetch(base+'/storage/v1/object/info/'+bucket+'/'+pathUrl(r.storage_path),{headers:serviceHeaders});
     if(!check.ok)return reply({error:'Report attachment not found.'},400);
   }
   rows.push({peptide_id:id,report_number:n,online_url:r.online_url,storage_path:r.storage_path});
 }
 const save=await fetch(base+'/rest/v1/pj_testing_reports?on_conflict=peptide_id,report_number',{method:'POST',headers:{...serviceHeaders,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
 if(!save.ok)return reply({error:'Private report metadata could not be saved.'},502);
 return reply({ok:true});
 }catch{return reply({error:'Private report operation failed.'},500)}
});