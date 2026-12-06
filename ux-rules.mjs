// Small pure rules from the 5 Dec 2026 user test (Ammar approved fixes 1-6, APR-000358). No DOM, so they are unit-tested.
// Basic Home speaks plainly (user test, 5 Dec 2026): one price, no tool jargon. Quant keeps the exact wording.
const NAMES={kalshi:'The Kalshi reference',prints:'The trade feed',book:'The order book',candles:'The price history',quote:'The price feed',evidence:'The news feed'};
const pct=x=>Math.round(Number(x));
/** Rewrite one evidence-core sentence for Basic, or return null to drop it (the hero already shows the price). */
export function plainSentence(text){
 const t=String(text||'');let m;
 if(/^(?:Historical\/stale: )?The captured last price is/.test(t))return null;
 // A stale reading keeps an "(Older reading)" marker, and the sample caveat stays (Duet review, 5 Dec 2026).
 const old=/^Historical\/stale: /.test(t)?'(Older reading) ':'';
 if((m=t.match(/^(?:Historical\/stale: )?Buyers ([\d.]+)% \/ sellers ([\d.]+)% of observed trade value \((\d+) trades/)))return old+(Number(m[1])>=Number(m[2])?`In a sample of ${m[3]} trades from the last minute, buyers made ${pct(m[1])}% of the trading.`:`In a sample of ${m[3]} trades from the last minute, sellers made ${pct(m[2])}% of the trading.`);
 if((m=t.match(/^(?:Historical\/stale: )?The completed price moved (-?[\d.]+)% over (\d+) minute steps/)))return old+`Over the last ${m[2]} minutes the price ${Number(m[1])>=0?'rose':'fell'} ${Math.abs(Number(m[1])).toFixed(2).replace(/\.?0+$/,'')}%.`;
 return t;
}
/** Rewrite an "against" line for Basic. */
export function plainAgainst(text){
 const t=String(text||'');
 if(/opposing signs/.test(t))return 'Buying and the price are pointing different ways right now. NAVAURIC doesn’t predict which wins.';
 if(/share a sign/.test(t))return 'Buying and the price are pointing the same way right now. That is not a prediction.';
 if(/show what moved and how/.test(t))return 'This shows what moved, not why.';
 const m=t.match(/^(\w+) is (stale|unavailable)/);if(m)return (NAMES[m[1]]||'One source')+(m[2]==='stale'?' is running late, so it was left out.':' is not available right now.');
 return t;
}

// The workspace a visitor last chose. Markets is shared by both, so it follows this instead of switching a Basic
// visitor into Quant (user test, 5 Dec 2026).
export const MODE_KEY='navauric.workspace.mode.v1';
export function rememberedBasic(search=globalThis.location?.search||'',storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){const view=new URLSearchParams(search).get('view');if(view==='basic')return true;if(view==='quant')return false;try{return storage?.getItem(MODE_KEY)==='basic';}catch{return false;}}

// Below 1120 px the panel covers the page, so an open panel is never carried to the next page (user test, 5 Dec 2026):
// it opens only when asked. The conversation itself is kept separately.
export function storedDockState(v,isWide){return !isWide&&v==='open'?null:v;}

// Pro (APR-000455, 6 Dec 2026): the Quant tools live behind one switch on Trade, off unless the visitor turns it on.
export const PRO_KEY='navauric.pro.v1';
// Storage is read inside the try: a browser that blocks storage throws on the localStorage getter itself.
export function proEnabled(storage){try{return (storage===undefined?globalThis.localStorage:storage)?.getItem(PRO_KEY)==='on';}catch{return false;}}
// Markets shows the simple list unless the link asks for the Quant view or Pro is on.
export function marketsBasic(search=globalThis.location?.search||'',storage){const view=new URLSearchParams(search).get('view');if(view==='basic')return true;if(view==='quant')return false;return !proEnabled(storage);}
