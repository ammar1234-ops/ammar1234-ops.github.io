// Personal AI QUANT as one conversation: one input, one thread, short answers first.
// Answers come from the same deterministic evidence core as everything else (POST /api/intelligence/v1/query).
// Nothing here invents a reading: the lead, support and contradictions are taken from the saved receipt, and the
// full sentences, sources and run id stay one tap away.
import {intelligenceBase} from './intelligence-config.mjs';
import {quantQueryInput,quantRunReceipt} from './quant-intelligence-ui.mjs';

const STORE='navauric.quant.thread.v1';
const MAX_TURNS=12;
const SOURCE_TIME=/\s*Source time (\d{4}-\d\d-\d\dT[\d:.]+Z)\.?/g;
// Warnings that argue against, or limit, the reading. DESCRIPTIVE_ONLY is the standing disclaimer, shown once in the footer.
const AGAINST=new Set(['OBSERVATIONS_CONFLICT','CAUSE_NOT_VERIFIED']);

const clean=t=>String(t||'').replace(SOURCE_TIME,'').replace(/\s+/g,' ').trim();
const times=t=>[...String(t||'').matchAll(SOURCE_TIME)].map(m=>m[1]);
const hhmmss=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toISOString().slice(11,19)+' UTC':null;};

/** Turn a validated receipt into a compact answer: lead, up to 3 supporting points, what argues against it, detail. */
export function summarizeReceipt(receipt){
 const sentences=(receipt?.answer?.sentences||[]).map(s=>({text:clean(s.text),at:times(s.text),cited:Array.isArray(s.evidence_refs)&&s.evidence_refs.length>0})).filter(s=>s.text);
 const unsupported=receipt?.status==='unsupported';
 const warnings=Array.isArray(receipt?.warnings)?receipt.warnings:[];
 const against=[...new Set(warnings.filter(w=>AGAINST.has(w.code)).map(w=>clean(w.message)))];
 for(const s of receipt?.sources||[])if(s&&s.status&&s.status!=='live')against.push((s.name||s.kind||s.id)+' is '+s.status+(s.reason?' ('+clean(s.reason)+')':''));
 const stamps=sentences.flatMap(s=>s.at).sort();
 const live=(receipt?.sources||[]).filter(s=>s?.status==='live').length;
 return {
  status:unsupported?'unsupported':(receipt?.freshness?.status||receipt?.status||'unavailable'),
  product:receipt?.product||null,
  lead:sentences[0]?.text||'No reading was returned.',
  support:unsupported?[]:sentences.slice(1,4).map(s=>s.text),
  against:unsupported?[]:against.slice(0,4),
  detail:sentences.slice(4).map(s=>s.text),
  cited:sentences.filter(s=>s.cited).length,total:sentences.length,
  sources:(receipt?.sources||[]).slice(0,12).map(s=>({name:s.name||s.kind||s.id,status:s.status,at:s.observed_at||null})),
  live,
  window:stamps.length?(hhmmss(stamps[0])===hhmmss(stamps.at(-1))?hhmmss(stamps[0]):hhmmss(stamps[0]).replace(' UTC','')+'–'+hhmmss(stamps.at(-1))):null,
  observed_at:receipt?.observed_at||null,
  run_id:receipt?.run_id||null,
  model_call:receipt?.model_call===true,
 };
}

/** Suggested questions for the current market. All of them route to implemented readings. */
export function suggestions(product){
 const p=product||'ETH-USD',base=p.split('-')[0];
 return [['What changed in '+base+'?','What is '+p+' doing right now?'],['Buyers or sellers?','Are buyers or sellers in control?'],['Key levels','What are the key levels?'],['Liquidity','How deep is the order book?'],['News context','What news and events are in context?']];
}

export function readThread(storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){try{const v=JSON.parse(storage.getItem(STORE)||'[]');return Array.isArray(v)?v.slice(-MAX_TURNS):[];}catch{return [];}}
export function writeThread(turns,storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){try{storage.setItem(STORE,JSON.stringify(turns.slice(-MAX_TURNS)));}catch{}}

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderAnswer(a){
 const head=a.status==='unsupported'?'<p class="qc-lead">'+esc(a.lead)+'</p><p class="qc-hint">Try one of the suggestions below, or ask about price, buyers and sellers, levels, liquidity, volume, trend or news.</p>'
  :'<p class="qc-lead">'+esc(a.lead)+'</p>'+(a.support.length?'<ul class="qc-support">'+a.support.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+(a.against.length?'<div class="qc-against"><b>What argues against it</b><ul>'+a.against.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></div>':'');
 const meta=[a.product,a.window?'source time '+a.window:null,a.status!=='unsupported'?a.live+' live sources':null,a.model_call?'model call':'no model call'].filter(Boolean).join(' · ');
 const detail=(a.detail.length?'<ul>'+a.detail.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+(a.sources.length?'<p class="qc-sources">'+a.sources.map(s=>esc(s.name)+' <i data-status="'+esc(s.status)+'">'+esc(s.status)+'</i>').join(' · ')+'</p>':'')+'<p class="qc-run">'+a.cited+' of '+a.total+' sentences cite evidence'+(a.run_id?' · run '+esc(a.run_id.slice(0,8)):'')+' · descriptive only, not a forecast</p>';
 return head+'<p class="qc-meta">'+esc(meta)+'</p>'+(a.status==='unsupported'?'':'<details class="qc-detail"><summary>Sources and detail</summary>'+detail+'</details>');
}

export function mountQuantChat(assistant,{bar,input,product,request}){
 const thread=document.createElement('div');thread.className='qc-thread';thread.setAttribute('aria-live','polite');thread.setAttribute('aria-label','Conversation');
 const chips=document.createElement('div');chips.className='qc-chips';chips.setAttribute('aria-label','Suggested questions');
 const tools=document.createElement('div');tools.className='qc-toolbar';tools.innerHTML='<button type="button" class="qc-clear">New conversation</button>';
 bar.before(tools,thread,chips);
 let turns=readThread(),busy=false;
 const send=request||(async body=>{const r=await fetch(intelligenceBase()+'/api/intelligence/v1/query',{method:'POST',credentials:'omit',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const data=await r.json();if(!r.ok)throw Error(typeof data.error==='string'?data.error:data.error?.message||'The evidence service is unavailable.');return data;});
 function bubble(turn){const el=document.createElement('article');el.className='qc-turn';el.dataset.kind=turn.kind;
  if(turn.kind==='q')el.innerHTML='<p class="qc-q">'+esc(turn.text)+'</p>';
  else if(turn.kind==='a')el.innerHTML=renderAnswer(turn.answer);
  else el.innerHTML='<p class="qc-note" data-tone="'+esc(turn.tone||'info')+'">'+esc(turn.text)+'</p>';
  return el;}
 function draw(){thread.replaceChildren(...(turns.length?turns.map(bubble):[Object.assign(document.createElement('p'),{className:'qc-empty',textContent:'Ask about the market in plain words. Answers use live, timestamped evidence and say what they cannot verify.'})]));thread.lastElementChild?.scrollIntoView({block:'end'});
  const p=product();chips.innerHTML=suggestions(p).map(([label,q])=>'<button type="button" data-q="'+esc(q)+'">'+esc(label)+'</button>').join('');}
 function push(turn){turns.push(turn);turns=turns.slice(-MAX_TURNS);writeThread(turns.filter(t=>t.kind==='q'||t.kind==='a'));draw();}
 async function ask(question){
  if(busy)return;busy=true;const p=product();push({kind:'q',text:question});const pending={kind:'pending',text:'Reading live evidence for '+p+'…'};turns.push(pending);draw();
  try{const receipt=quantRunReceipt(await send(quantQueryInput({product:p,question})),{product:p});turns=turns.filter(t=>t!==pending);push({kind:'a',answer:summarizeReceipt(receipt)});}
  catch(e){turns=turns.filter(t=>t!==pending);const offline=e instanceof TypeError||e?.name==='TimeoutError'||e?.name==='AbortError';push({kind:'note',tone:'warn',text:offline?'Couldn’t reach the evidence service, so there is no answer. Check your connection and try again.':(e&&e.message)||'The evidence service is unavailable.'});}
  finally{busy=false;}
 }
 chips.addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(b)void ask(b.dataset.q);});
 tools.querySelector('.qc-clear').onclick=()=>{turns=[];writeThread(turns);draw();input.focus();};
 addEventListener('storage',e=>{if(e.key===STORE){turns=readThread();draw();}});
 addEventListener('navauric-context',draw);
 draw();
 return {ask,note:(text,tone='info')=>push({kind:'note',tone,text}),redraw:draw,element:thread};
}
