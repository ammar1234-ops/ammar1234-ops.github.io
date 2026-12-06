import {escape,decimal} from './terminal-core.mjs';
// Search results put the instrument the visitor typed first (mobile review: NVDA came behind related ETFs and indices).
// Stable: within each rank the source's own order is kept. Only reorders the page the source returned.
export function rankSearch(rows,query){
 const q=String(query||'').trim().toUpperCase();if(!q||!Array.isArray(rows))return rows;
 const score=r=>{const s=String(r?.symbol||'').toUpperCase(),n=String(r?.name||'').toUpperCase();
  if(s===q)return 0;if(n===q)return 1;if(s.startsWith(q))return 2;if(n.split(/[^A-Z0-9]+/).includes(q))return 3;if(n.startsWith(q))return 4;return 5;};
 return rows.map((r,i)=>[score(r),i,r]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
}

// The live crypto markets NAVAURIC charts (Coinbase public feeds). The reference catalog has none, so a search for
// "bitcoin", "ETH" or "solana" used to return only stocks, ETFs and indices (user test, 5 Dec 2026).
export const CRYPTO=Object.freeze([
 {symbol:'BTC-USD',name:'Bitcoin / US Dollar',group:'crypto',aliases:['BTC','BITCOIN','XBT']},
 {symbol:'ETH-USD',name:'Ethereum / US Dollar',group:'crypto',aliases:['ETH','ETHEREUM','ETHER']},
 {symbol:'SOL-USD',name:'Solana / US Dollar',group:'crypto',aliases:['SOL','SOLANA']}
]);
export function cryptoMatches(query){
 const q=String(query||'').trim().toUpperCase();if(!q)return CRYPTO.map(({aliases,...r})=>r);
 return CRYPTO.filter(c=>c.symbol.startsWith(q)||c.symbol===q||c.aliases.some(a=>a.startsWith(q))||c.name.toUpperCase().split(/[^A-Z0-9]+/).some(w=>w&&w.startsWith(q))&&q.length>=3).map(({aliases,...r})=>r);
}

// Change column for reference rows (user test 5 Dec 2026, fix 10). change24h is "percent vs prior session close" from daily
// closes. On 5 Dec the live API sent exactly 0 for every priced stock and ETF (987 of 987) while indices, FX and metals moved,
// because the backend compared the latest close with itself, so "+0.00%" was shown for changes nobody measured.
// Rule: null or missing is unavailable; an exact 0 is shown only when the row carries the prior close it was measured against
// (prev_close) and they agree; a prev_close that disagrees with change24h is unavailable. Never invents or recomputes a change.
const finite=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const UNKNOWN=Object.freeze({text:'—',tone:'',note:'change unavailable',known:false});
export function changeCell(row){
 const price=finite(row?.price),change=finite(row?.change24h),prev=finite(row?.prev_close);
 if(!(price>0)||change===null)return UNKNOWN;
 if(prev!==null?!(prev>0)||Math.abs((price/prev-1)*100-change)>0.01:change===0)return UNKNOWN;
 // A measured move too small to show at 2 decimals reads as flat, never as a signed "+0.00%" or "-0.00%".
 if(Math.abs(change)<0.005)return {text:'0.00%',tone:'',note:'vs prior close',known:true};
 return {text:(change>0?'+':'')+decimal(change)+'%',tone:change>0?'up':'down',note:'vs prior close',known:true};
}
export function referenceRow(r){const c=changeCell(r),priced=typeof r?.price==='number';return `<a class="catalog-row" href="trade.html?product=${encodeURIComponent(r.symbol)}"><span><b>${escape(r.symbol)} ↗</b><small>${escape(r.name)}</small></span><span class="tag">${escape(r.group)}</span><span>${priced?decimal(r.price):'—'}<small>${priced?'Daily reference · not a live tick':'Quote unavailable'}</small></span><span class="catalog-change${c.tone?' '+c.tone:''}"${c.known?'':' title="Not shown: the source gave no change that could be confirmed against a prior close."'}>${c.text}<small>${c.note}</small></span></a>`;}
