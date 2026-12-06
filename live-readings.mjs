// Per-second live readings from public exchange match messages.
// Coinbase "match" messages report the MAKER side; the aggressor (who crossed the spread) is the opposite side.
const finite=Number.isFinite;
export function matchToPrint(message){
 if(!message||message.type!=='match'&&message.type!=='last_match')return null;
 const price=Number(message.price),size=Number(message.size),t=Date.parse(message.time);
 if(!(price>0)||!(size>0)||!finite(t)||!['buy','sell'].includes(message.side))return null;
 return {t:new Date(t).toISOString(),ms:t,price,size,side:message.side==='buy'?'sell':'buy',trade_id:Number(message.trade_id)||null};
}
export function addPrint(list,print,{max=600,windowMs=120000,now=Date.now()}={}){
 if(!print)return list;if(print.trade_id&&list.some(p=>p.trade_id===print.trade_id))return list;
 const next=[print,...list].sort((a,b)=>b.ms-a.ms).filter(p=>now-p.ms<=windowMs);return next.slice(0,max);
}
// Readings over the last 1, 10 and 60 seconds of observed prints. Null when a window has no prints.
export function liveStats(prints,{now=Date.now(),quote=null}={}){
 const within=ms=>prints.filter(p=>now-p.ms>=0&&now-p.ms<=ms);
 const sum=(rows,side)=>rows.filter(p=>!side||p.side===side).reduce((s,p)=>s+p.size,0);
 const share=rows=>{const total=sum(rows);return total>0?sum(rows,'buy')/total:null;};
 const s1=within(1000),s10=within(10000),s60=within(60000),latest=prints[0]||null;
 const change=ms=>{const rows=within(ms);if(!latest||!rows.length)return null;const first=rows.at(-1).price;return first>0?(latest.price-first)/first:null;};
 const bid=Number(quote?.bid),ask=Number(quote?.ask);
 return {
  last:latest?.price??null,last_age_ms:latest?Math.max(0,now-latest.ms):null,
  prints_1s:s1.length,prints_10s:s10.length,prints_60s:s60.length,
  volume_1s:sum(s1),volume_10s:sum(s10),volume_60s:sum(s60),
  buy_share_10s:share(s10),buy_share_60s:share(s60),
  delta_60s:s60.length?sum(s60,'buy')-sum(s60,'sell'):null,
  high_60s:s60.length?Math.max(...s60.map(p=>p.price)):null,low_60s:s60.length?Math.min(...s60.map(p=>p.price)):null,
  change_10s:change(10000),change_60s:change(60000),
  spread:bid>0&&ask>=bid?ask-bid:null,
  meaning:'Observed public prints in this browser session only; not all venue activity and not a forecast.'
 };
}
// Shape the stream into the same prints panel contract the API returns.
export function printsPanel(prints,{now=Date.now(),product}={}){
 const s60=prints.filter(p=>now-p.ms<=60000),stats=liveStats(prints,{now});
 return {status:prints.length?'live':'unavailable',product,observed_at:prints[0]?.t||null,window_s:60,buy_share:stats.buy_share_60s,print_count:s60.length,source:'coinbase_exchange_stream',prints:prints.slice(0,60).map(({t,side,price,size})=>({t,side,price,size}))};
}
