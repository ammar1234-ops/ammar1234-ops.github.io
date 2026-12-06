// "What am I watching, what changed, how do I resume?" (mobile review step 3): the first card on Home.
// A real-time pipeline in the browser: the public quote refreshes every 5 s, the evidence core's reading every 60 s,
// both pause while the tab is hidden, and nothing older than its freshness limit is shown as live.
import {liveQuote} from './terminal-core.mjs';
import {intelligenceBase} from './intelligence-config.mjs';
import {summarizeReceipt} from './quant-chat.mjs';
import {quantQueryInput,quantRunReceipt} from './quant-intelligence-ui.mjs';
import {contextHref} from './workspace-state.mjs';
import {plainSentence,plainAgainst} from './ux-rules.mjs';

export const QUOTE_EVERY_MS=5000;
export const READING_EVERY_MS=60000;
const PRODUCT=/^[A-Z0-9][A-Z0-9:._-]{0,31}$/;

/** The market this visitor is following: the link first, then their saved context, then ETH-USD. */
export function followedProduct(search=globalThis.location?.search||'',storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){
 const fromLink=new URLSearchParams(search).get('product');if(fromLink&&PRODUCT.test(fromLink))return fromLink;
 try{const saved=JSON.parse(storage.getItem('navauric.workspace.context.v1')||'{}');if(typeof saved.product==='string'&&PRODUCT.test(saved.product))return saved.product;}catch{}
 return 'ETH-USD';
}

/** Price state for display. Only a fresh, matching, positive quote counts as live. */
export function quoteView(quote,product,now=Date.now()){
 const t=Date.parse(quote?.observed_at),age=Number.isFinite(t)?Math.max(0,Math.round((now-t)/1000)):null;
 const live=liveQuote(quote,product,now);
 const last=Number(quote?.last),open=Number(quote?.open_24h);
 const change=live&&open>0?(last/open-1)*100:null;
 return {status:live?'live':quote?.product===product&&Number(quote?.last)>0?'stale':'unavailable',price:Number.isFinite(last)&&last>0?last:null,change,age,source:typeof quote?.source==='string'?quote.source:null};
}

const money=v=>v==null?'—':v.toLocaleString('en-US',{minimumFractionDigits:v<10?4:2,maximumFractionDigits:v<10?4:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ago=s=>s==null?'time unknown':s<60?s+' s ago':Math.round(s/60)+' min ago';

export function mountLiveMarket(host,{apiBase,product=followedProduct(),fetchImpl=fetch,session=null}={}){
 const card=document.createElement('section');card.className='live-market';card.setAttribute('aria-label','Your market, live');
 card.innerHTML='<div class="lm-head"><p class="eyebrow">YOU’RE WATCHING</p><span class="lm-status" data-status="unavailable">Connecting</span></div>'+
  '<div class="lm-price"><h2>'+esc(product)+'</h2><b class="lm-last">—</b><span class="lm-change"></span></div><p class="lm-meta fine"></p>'+
  '<div class="lm-reading" aria-live="polite"><p class="fine">Reading live evidence…</p></div>'+
  '<div class="lm-actions"><a class="primary lm-resume">Resume chart ↗</a><button type="button" class="lm-ask">Ask Quant</button><a class="lm-switch" href="markets.html?view=basic">Change market</a></div>';
 host.prepend(card);
 const $=sel=>card.querySelector(sel);
 const resume=$('.lm-resume');resume.href=contextHref('trade.html','?product='+encodeURIComponent(product)+(session?'&session='+encodeURIComponent(session):''));
 $('.lm-ask').onclick=()=>{const dock=document.querySelector('.assistant-docked')?.__dock;if(dock)dock.setState('open',{focus:true});};
 let quoteTimer=null,readingTimer=null,stopped=false,lastQuote=null;
 // One price on Home (user test, 5 Dec 2026): the card and the Market pulse share whichever quote is newest.
 const newer=(q,than)=>q?.product===product&&Number(q?.last)>0&&(!than||!(Date.parse(q.observed_at)<Date.parse(than.observed_at)));
 function take(q,share){if(!newer(q,lastQuote))return;lastQuote=q;if(share)globalThis.dispatchEvent?.(new CustomEvent('navauric:quote',{detail:q}));}
 globalThis.addEventListener?.('navauric:quote',e=>{if(e.detail!==lastQuote&&newer(e.detail,lastQuote)){lastQuote=e.detail;paintQuote();}});
 function paintQuote(){const v=quoteView(lastQuote,product);const status=$('.lm-status');status.dataset.status=v.status;status.textContent=v.status==='live'?'Live':v.status==='stale'?'Stale · not live':'Unavailable';
  $('.lm-last').textContent=money(v.price);$('.lm-last').dataset.status=v.status;
  const ch=$('.lm-change');ch.textContent=v.change==null?'':(v.change>=0?'+':'')+v.change.toFixed(2)+'% · 24h';ch.dataset.dir=v.change==null?'':v.change>=0?'up':'down';
  $('.lm-meta').textContent=v.price==null?'No quote from the source right now.':(v.source||'Source unknown')+' · updated '+ago(v.age)+(v.status==='live'?'':' · this price is not current');}
 async function pullQuote(){try{const r=await fetchImpl(apiBase+'/api/markets/'+encodeURIComponent(product),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});if(r.ok)take(await r.json(),true);}catch{}paintQuote();}
 async function pullReading(){const box=$('.lm-reading');try{const r=await fetchImpl(intelligenceBase()+'/api/intelligence/v1/query',{method:'POST',credentials:'omit',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(quantQueryInput({product,question:'What is '+product+' doing right now?'})),signal:AbortSignal.timeout(20000)});
   const a=summarizeReceipt(quantRunReceipt(await r.json(),{product}));
   if(a.status==='unsupported'){box.innerHTML='<p class="fine">No reading for this market yet. The evidence core covers ETH-USD, BTC-USD and SOL-USD.</p>';return;}
   const said=[a.lead,...a.support].map(plainSentence).filter(Boolean),but=[...new Set(a.against.map(plainAgainst).filter(Boolean))];
   box.innerHTML='<p class="lm-lead">'+esc(said[0]||'No new reading this minute.')+'</p>'+(said[1]?'<p class="lm-support">'+esc(said[1])+'</p>':'')+(but[0]?'<p class="lm-against"><b>But:</b> '+esc(but[0])+'</p>':'')+'<p class="fine">'+esc([a.window?'source time '+a.window:null,a.live+' live sources','refreshes every minute','no model call'].filter(Boolean).join(' · '))+'</p>';}
  catch{box.innerHTML='<p class="fine">The evidence service didn’t answer. The price above still updates on its own.</p>';}}
 function start(){if(stopped||quoteTimer)return;void pullQuote();void pullReading();quoteTimer=setInterval(pullQuote,QUOTE_EVERY_MS);readingTimer=setInterval(pullReading,READING_EVERY_MS);}
 function pause(){clearInterval(quoteTimer);clearInterval(readingTimer);quoteTimer=readingTimer=null;}
 document.addEventListener('visibilitychange',()=>document.hidden?pause():start());
 const ageTicker=setInterval(()=>{if(!document.hidden&&lastQuote)paintQuote();},1000);
 if(!document.hidden)start();
 return {card,stop(){stopped=true;pause();clearInterval(ageTicker);},refresh:()=>{void pullQuote();void pullReading();}};
}
