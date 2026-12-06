// Portfolio X-ray (option 4; Ammar, 4 Dec 2026, APR-000251). Read-only and paper only.
// Takes the paper book's open positions or holdings the user types, values them at live prices, and reports historical
// tail risk (CVaR/VaR 95%), concentration, closely-moving pairs, and QISC's lowest-tail-risk mix of the same tickers.
// Every number names its source and window. Brokerage import is not connected and says so.
import {readBook} from './hub-store.mjs';
import {intelligenceBase} from './intelligence-config.mjs';
import {readKillSwitch,setKillSwitch} from './risk-firewall.mjs';

const TICKER=/^[A-Z0-9][A-Z0-9:._-]{0,31}$/;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(x,d=1)=>x==null||!Number.isFinite(x)?'—':(x*100).toFixed(d)+'%';

/** "BTC-USD 0.5" or "SPY,10" per line; 2 to 12 unique tickers with positive quantities. */
export function parseHoldings(text){
 const rows=[],seen=new Set();
 for(const raw of String(text||'').split(/\r?\n/)){const line=raw.trim();if(!line)continue;const m=line.match(/^([A-Za-z0-9:._-]+)[\s,;]+([0-9]*\.?[0-9]+)$/);if(!m)throw Error('Use one holding per line, like "BTC-USD 0.5".');
  const t=m[1].toUpperCase(),q=Number(m[2]);if(!TICKER.test(t)||!(q>0))throw Error('Check '+line);if(seen.has(t))throw Error(t+' is listed twice.');seen.add(t);rows.push({ticker:t,quantity:q,sign:1});}
 if(rows.length<2||rows.length>12)throw Error('Enter 2 to 12 holdings.');
 return rows;
}
/** Open paper positions, netted per market; shorts count as negative exposure. */
export function paperHoldings(book){
 const net=new Map();for(const p of book?.positions||[])net.set(p.product,(net.get(p.product)||0)+(p.side==='buy'?1:-1)*p.qty);
 return [...net].filter(([,q])=>q!==0).map(([ticker,q])=>({ticker,quantity:Math.abs(q),sign:Math.sign(q)}));
}
/** Pure analysis on aligned daily closes. closes: {ticker: Map(date -> close)}; prices: {ticker: last}. */
export function analyse(holdings,prices,closes){
 const values=holdings.map(h=>h.sign*h.quantity*prices[h.ticker]),gross=values.reduce((s,v)=>s+Math.abs(v),0);
 if(!(gross>0))throw Error('No current prices for these holdings.');
 const weights=values.map(v=>v/gross),tickers=holdings.map(h=>h.ticker);
 const dates=[...closes[tickers[0]].keys()].filter(d=>tickers.every(t=>closes[t].has(d))).sort();
 if(dates.length<60)throw Error('Only '+dates.length+' shared trading days; at least 60 are needed.');
 const R=dates.slice(1).map((d,i)=>tickers.map(t=>closes[t].get(d)/closes[t].get(dates[i])-1));
 const port=R.map(r=>r.reduce((s,x,k)=>s+weights[k]*x,0)),sorted=[...port].sort((a,b)=>a-b),k=Math.max(1,Math.floor(port.length*0.05));
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length,sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1));};
 const corr=(i,j)=>{const a=R.map(r=>r[i]),b=R.map(r=>r[j]),ma=mean(a),mb=mean(b);let n=0,da=0,db=0;for(let t=0;t<a.length;t++){n+=(a[t]-ma)*(b[t]-mb);da+=(a[t]-ma)**2;db+=(b[t]-mb)**2;}return n/Math.sqrt(da*db);};
 const pairs=[];for(let i=0;i<tickers.length;i++)for(let j=i+1;j<tickers.length;j++){const c=corr(i,j);if(c>=0.8)pairs.push({a:tickers[i],b:tickers[j],corr:c});}
 return {tickers,weights,days:port.length,first:dates[0],last:dates.at(-1),cvar95:-mean(sorted.slice(0,k)),var95:-sorted[k-1],annualVol:sd(port)*Math.sqrt(252),
  largest:{ticker:tickers[weights.map(Math.abs).indexOf(Math.max(...weights.map(Math.abs)))],weight:Math.max(...weights.map(Math.abs))},hhi:weights.reduce((s,w)=>s+w*w,0),pairs:pairs.sort((x,y)=>y.corr-x.corr),longOnly:weights.every(w=>w>=0)};
}

export function mountXray(host,{apiBase,fetchImpl=fetch}={}){
 const card=document.createElement('section');card.className='settings-card xray';
 card.innerHTML='<h2>Portfolio X-ray</h2><p class="fine">Historical tail risk of a mix, how concentrated it is, which holdings move together, and QISC’s lowest-tail-risk mix of the same tickers. Paper analysis only: not advice, no orders.</p>'+
  '<div class="xray-source"><label><input type="radio" name="xraySource" value="paper" checked> My paper positions</label><label><input type="radio" name="xraySource" value="typed"> Holdings I type</label></div>'+
  '<textarea id="xrayHoldings" rows="4" placeholder="BTC-USD 0.5&#10;SPY 10&#10;GLD 5" hidden></textarea><button type="button" class="primary" id="xrayRun">Run X-ray</button><div id="xrayOut" aria-live="polite"></div>'+
  '<div class="xray-rows"><div><b>Brokerage import, read-only</b><span class="planned-badge">Not connected yet</span><p class="fine">Needs a provider account in your name (for example SnapTrade) and official OAuth. NAVAURIC never asks for broker passwords.</p></div>'+
  '<div><b>Kill switch</b><button type="button" id="xrayKill"></button><p class="fine">Stops every new paper order at once, on every page, until you turn it off.</p></div></div>';
 host.appendChild(card);
 const $=id=>card.querySelector('#'+id),out=$('xrayOut');
 const paintKill=()=>{const on=readKillSwitch();$('xrayKill').textContent=on?'On · orders stopped':'Off';$('xrayKill').setAttribute('aria-pressed',String(on));$('xrayKill').className=on?'secondary kill-on':'secondary';};
 $('xrayKill').onclick=()=>{setKillSwitch(!readKillSwitch());paintKill();};paintKill();
 card.querySelectorAll('input[name=xraySource]').forEach(r=>r.onchange=()=>{$('xrayHoldings').hidden=card.querySelector('input[name=xraySource]:checked').value!=='typed';});
 const get=async(url,init)=>{const r=await fetchImpl(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000),...init});const j=await r.json();if(!r.ok)throw Error(typeof j.error==='string'?j.error:j.error?.message||j.message||'Source unavailable');return j;};
 $('xrayRun').onclick=async()=>{
  out.innerHTML='<p class="fine">Reading prices and daily history…</p>';
  try{
   const typed=card.querySelector('input[name=xraySource]:checked').value==='typed';
   const holdings=typed?parseHoldings($('xrayHoldings').value):paperHoldings(readBook());
   if(holdings.length<2)throw Error(typed?'Enter 2 to 12 holdings.':'You need open paper positions in at least 2 markets, or type your holdings.');
   const prices={},closes={};
   for(const h of holdings){const q=await get(apiBase+'/api/markets/'+encodeURIComponent(h.ticker));if(!(q.last>0))throw Error('No price for '+h.ticker+'.');prices[h.ticker]=q.last;
    const c=await get(apiBase+'/api/markets/'+encodeURIComponent(h.ticker)+'/candles?granularity=86400&limit=300');closes[h.ticker]=new Map((c.candles||[]).map(b=>[new Date(b.t*1000).toISOString().slice(0,10),b.c]));}
   const a=analyse(holdings,prices,closes);
   let qisc='';
   if(a.longOnly){try{const q=await get(intelligenceBase()+'/api/qis/v1/portfolio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tickers:a.tickers})});
     if(q.status==='ok'||q.status==='suboptimal'){const w=q.solution.weights;qisc='<h3>QISC’s lowest-tail-risk mix of the same tickers</h3><p>'+Object.entries(w).filter(([,x])=>x>0.0005).map(([t,x])=>esc(t)+' '+pct(x)).join(' · ')+'</p><p class="fine">Its CVaR95 on its own window: '+pct(q.solution.cvar,2)+' a day, against yours '+pct(a.cvar95,2)+'. '+esc(q.provenance.algorithm)+', verified '+q.provenance.verified+', quantum '+q.provenance.quantum_used+', $'+q.provenance.compute_cost_usd+'. QISC is proven to cut tail risk, not to make money.</p>';}
     else qisc='<p class="fine">QISC: '+esc(q.reason||q.status)+'</p>';}catch(e){qisc='<p class="fine">QISC unavailable: '+esc(e.message)+'</p>';}}
   else qisc='<p class="fine">QISC’s comparison is long-only, so it’s skipped for a mix with short positions.</p>';
   out.innerHTML='<div class="xray-grid"><div><span>Worst 5% of days, average loss</span><b>'+pct(a.cvar95,2)+'</b></div><div><span>Loss on the 1-in-20 day</span><b>'+pct(a.var95,2)+'</b></div><div><span>Volatility a year</span><b>'+pct(a.annualVol)+'</b></div><div><span>Largest holding</span><b>'+esc(a.largest.ticker)+' '+pct(a.largest.weight)+'</b></div></div>'+
    '<p>'+(a.pairs.length?'Moving together (correlation 0.8 or more): '+a.pairs.map(p=>esc(p.a)+' & '+esc(p.b)+' '+p.corr.toFixed(2)).join(' · '):'No pair moved together at 0.8 or more.')+'</p>'+
    '<p class="fine">Your mix: '+a.tickers.map((t,i)=>esc(t)+' '+pct(a.weights[i])).join(' · ')+'. Daily closes from the NAVAURIC market API, '+a.days+' shared days, '+esc(a.first)+' to '+esc(a.last)+'. Historical, not a forecast.</p>'+qisc;
  }catch(e){out.innerHTML='<p class="field-message">'+esc(e.message)+'</p>';}
 };
 return card;
}
