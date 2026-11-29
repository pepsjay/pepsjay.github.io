/* Landing film: first Home visit per page load; same video docks into the page. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id), frame=$('launchFrame'),stage=$('launchStage'),video=$('launchVideo'),close=$('closeLaunch'),sound=$('soundLaunch'),start=$('startLaunch'),status=$('launchStatus'),replay=$('replayLaunch'),home=$('home');
 const total=4654287,partSize=307200,count=16;
 let nativeFailed=false,launched=false,sourcePromise=null,sourceUrl='',open=false,autoWanted=false,sequence=0,priorOverflow='',priorFocus=null,previousInert=[];
 const reduce=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function say(message){status.textContent=message;status.hidden=!message}
 function setInert(on){
   if(on){previousInert=[document.querySelector('header'),document.querySelector('footer'),document.querySelector('.launch-caption'),document.querySelector('.recent-section'),document.querySelector('.pj-premium-hero'),document.querySelector('.pj-feature-strip')].filter(Boolean).map(el=>[el,el.inert]);for(const [el] of previousInert)el.inert=true}
   else{for(const [el,old] of previousInert)el.inert=old;previousInert=[]}
 }
 let nativeReady;const prepareNative=()=>nativeReady||=(async()=>{if(!navigator.serviceWorker)return false;try{await navigator.serviceWorker.register('launch-media-sw.js');if(navigator.serviceWorker.controller)return true;return await new Promise(resolve=>{const done=()=>resolve(!!navigator.serviceWorker.controller);navigator.serviceWorker.addEventListener('controllerchange',done,{once:true});setTimeout(done,2500)})}catch{return false}})();
 async function getMedia(){
   if(sourceUrl)return sourceUrl;
   if(sourcePromise)return sourcePromise;
   sourcePromise=(async()=>{
     say('Loading launch film…');
     if(!nativeFailed&&await prepareNative()){sourceUrl='media/launch-v2/stream.mp4';video.defaultMuted=true;video.muted=true;video.playsInline=true;video.autoplay=autoWanted;video.src=sourceUrl;video.load();return sourceUrl;}
     const parts=new Array(count);let next=0;
     await Promise.all(Array.from({length:4},async()=>{while(next<count){const i=next++,path='media/launch-v2/part-'+String(i).padStart(2,'0')+'.bin';const response=await fetch(path,{cache:'force-cache'});if(!response.ok)throw Error('Video unavailable');const bytes=await response.arrayBuffer();if(bytes.byteLength!==Math.min(partSize,total-i*partSize))throw Error('Incomplete video');parts[i]=bytes;}}));
     const media=new Blob(parts,{type:'video/mp4'});if(media.size!==total)throw Error('Incomplete video');
     sourceUrl=URL.createObjectURL(media);video.defaultMuted=true;video.muted=true;video.playsInline=true;video.autoplay=autoWanted;video.src=sourceUrl;video.load();say('');return sourceUrl;
   })().catch(e=>{sourcePromise=null;say('Video could not load. Select Play to try again.');start.hidden=false;throw e});
   return sourcePromise;
 }
 async function play(ticket){
   start.hidden=true;
   try{if(!sourceUrl)await getMedia();if(ticket!==sequence||home.hidden){start.hidden=false;return}await video.play();if(ticket!==sequence||home.hidden){video.pause();start.hidden=false;return}say('')}
   catch{if(ticket===sequence){start.hidden=false;if(sourceUrl)say('Select Play to start the film.');}}
 }
 function expand(){
   if(home.hidden)return;
   if(open){video.currentTime=0;play(++sequence);return}
   priorFocus=document.activeElement;priorOverflow=document.body.style.overflow;open=true;autoWanted=true;launched=true;
   document.body.style.overflow='hidden';setInert(true);stage.classList.add('is-launch-open');stage.setAttribute('role','dialog');stage.setAttribute('aria-modal','true');close.hidden=false;sound.hidden=false;sound.textContent=video.muted?'Sound on':'Sound off';close.focus({preventScroll:true});
   if(sourceUrl&&video.ended)video.currentTime=0;
   play(++sequence);
 }
 function dock(animate=true){
   if(!open)return;
   autoWanted=false;video.autoplay=false;++sequence;video.pause();const rect=stage.getBoundingClientRect();open=false;
   stage.classList.remove('is-launch-open');stage.removeAttribute('role');stage.removeAttribute('aria-modal');close.hidden=true;sound.hidden=true;document.body.style.overflow=priorOverflow;setInert(false);
   if(!home.hidden&&animate&&!reduce()&&stage.animate){const end=stage.getBoundingClientRect();if(end.width&&end.height){stage.animate([{transformOrigin:'top left',transform:'translate('+(rect.left-end.left)+'px,'+(rect.top-end.top)+'px) scale('+rect.width/end.width+','+rect.height/end.height+')',borderRadius:'0px'},{transformOrigin:'top left',transform:'translate(0,0) scale(1)',borderRadius:'18px'}],{duration:650,easing:'cubic-bezier(.2,.75,.2,1)'});}}
   start.hidden=false;
   start.textContent=video.ended?'▶ Replay launch film':'▶ Play launch film';
   if(!home.hidden){(priorFocus&&priorFocus!==document.body&&home.contains(priorFocus)?priorFocus:replay).focus({preventScroll:true});}
 }
 close.onclick=()=>dock();
 replay.onclick=()=>{if(sourceUrl)video.currentTime=0;expand()};
 sound.onclick=()=>{video.muted=!video.muted;sound.textContent=video.muted?'Sound on':'Sound off';sound.setAttribute('aria-label',video.muted?'Enable sound':'Mute sound')};
 video.addEventListener('volumechange',()=>{sound.textContent=video.muted?'Sound on':'Sound off'});
 video.addEventListener('ended',()=>{if(open)dock();start.hidden=false;start.textContent='▶ Replay launch film'});
 video.addEventListener('play',()=>{start.hidden=true;say('')});
 video.addEventListener('error',()=>{if(sourceUrl){const wasNative=!sourceUrl.startsWith('blob:');if(!wasNative)URL.revokeObjectURL(sourceUrl);else nativeFailed=true;sourceUrl='';sourcePromise=null;if(wasNative&&autoWanted&&open){play(++sequence);return;}}say('Video playback unavailable. Select Play to retry.');start.hidden=false;});
 start.onclick=()=>{if(video.ended&&sourceUrl)video.currentTime=0;play(++sequence)};
 document.addEventListener('keydown',e=>{if(open&&e.key==='Escape'){e.preventDefault();dock()}else if(open&&e.key==='Tab'&&!stage.contains(document.activeElement)){e.preventDefault();close.focus()}});
 function route(name,autoplay=false){
   if(name!=='home'){video.autoplay=false;if(open)dock(false);++sequence;video.pause();return}
   if(autoplay&&!launched&&!reduce()){video.defaultMuted=true;video.muted=true;video.playsInline=true;video.autoplay=true;expand()}else if(!sourceUrl&&!reduce()){getMedia().catch(()=>{});}
 }
 function updates(records){
   const list=$('recentUpdates');list.replaceChildren();
   const entries=records.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&Number.isFinite(Date.parse(p.created))).slice().sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)).slice(0,6);
   if(!entries.length){const p=document.createElement('p');p.textContent='No recent additions yet.';list.append(p);return}
   const formatter=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
   for(const p of entries){const link=document.createElement('a');link.className='recent-card';link.href='peptide.html?id='+encodeURIComponent(p.id);const kind=document.createElement('span');kind.className='recent-type';kind.innerHTML="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 34 34\" width=\"34\" height=\"34\"><defs><linearGradient id=\"glass\"><stop stop-color=\"#a8bac4\"/><stop offset=\".24\" stop-color=\"#f8ffff\"/><stop offset=\".72\" stop-color=\"#dce8ed\"/><stop offset=\"1\" stop-color=\"#8fa5b1\"/></linearGradient></defs><rect x=\"9\" y=\"2\" width=\"16\" height=\"5\" rx=\"2\" fill=\"#087b73\"/><rect x=\"10\" y=\"7\" width=\"14\" height=\"4\" rx=\"1\" fill=\"#9caab2\"/><path d=\"M12 11h10v3l4 4v11q0 3-3 3H11q-3 0-3-3V18l4-4z\" fill=\"url(#glass)\" stroke=\"#81939d\" stroke-width=\".7\"/><rect x=\"9\" y=\"19\" width=\"16\" height=\"10\" rx=\"1\" fill=\"#fff\"/><text x=\"17\" y=\"25\" font-family=\"Arial,sans-serif\" font-size=\"6.5\" font-weight=\"bold\" text-anchor=\"middle\" fill=\"#087b73\">New</text><text x=\"17\" y=\"28\" font-family=\"Arial,sans-serif\" font-size=\"3\" text-anchor=\"middle\" fill=\"#35434a\">3 mL</text></svg>";kind.setAttribute('aria-hidden','true');const heading=document.createElement('h2');heading.textContent=p.name;const date=document.createElement('time');date.dateTime=p.created;date.textContent='Added '+formatter.format(new Date(p.created));const meta=document.createElement('p');meta.className='recent-meta';meta.textContent=[p.mass?'Mass: '+p.mass:'',p.purity?'Purity: '+String(p.purity).replace(/%$/,'')+'%':''].filter(Boolean).join(' · ');const view=document.createElement('span');view.className='recent-open';view.textContent='›';view.setAttribute('aria-hidden','true');const body=document.createElement('div');body.className='recent-card-body';body.append(heading,meta,date);link.append(kind,body,view);list.append(link)}
 }
 window.PJHome={route,updates,status(message){$('updatesStatus').textContent=message||''}};
})();