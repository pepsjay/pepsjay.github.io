const JA_DB="https://dsgwmhurihhjmprlofdy.supabase.co", JA_KEY="sb_publishable_Ao3s4XucmE57E0iFGUUucg_ZZDMtYIH";
const JA_TABLES=['compounds','protocols','vial_setups','products','experts','categories','references'];
async function jaRequest(path,{method='GET',token,body,prefer}={}){const r=await fetch(JA_DB+path,{method,headers:{apikey:JA_KEY,Authorization:'Bearer '+(token||JA_KEY),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error('Request failed ('+r.status+')');return r.status===204?null:r.json()}
function jaRows(table,token){if(!JA_TABLES.includes(table))throw Error('Unknown table');return jaRequest('/rest/v1/ja_v4_'+table+'?select=record_id,data&order=record_id',{token})}
function jaText(tag,value){let e=document.createElement(tag);e.textContent=String(value??'');return e}
