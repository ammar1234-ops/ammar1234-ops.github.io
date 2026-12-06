const safeProduct=value=>typeof value==='string'&&/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(value);
const safeSession=value=>typeof value==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(value);
export function workspaceContext(search='',saved={}){
 const p=new URLSearchParams(search),product=safeProduct(p.get('product'))?p.get('product'):!p.has('product')&&safeProduct(saved.product)?saved.product:null;
 const session=product&&(safeSession(p.get('session'))?p.get('session'):!p.has('session')&&product===saved.product&&safeSession(saved.session)?saved.session:null);
 return {product,session};
}
export function contextHref(path,search='',saved={}){
 const target=new URL(path,'https://navauric.invalid'),context=workspaceContext(search,saved);if(target.origin!=='https://navauric.invalid')throw Error('Internal workspace path required');
 const explicit=target.searchParams.get('product');if(!target.searchParams.has('product')&&context.product)target.searchParams.set('product',context.product);
 if(!target.searchParams.has('session')&&context.session&&(!explicit||explicit===context.product))target.searchParams.set('session',context.session);
 return target.pathname+(target.searchParams.size?'?'+target.searchParams:'')+target.hash;
}
// One app, four tabs (Ammar, 6 Dec 2026, APR-000455: "We need a simpler design and more useful on mobile"). There is
// no Basic/Quant mode any more; the Quant pages (Live, Research, the full Dashboard tools) open from Pro on Trade.
// `basic` is still accepted so older callers keep working, and it no longer changes the tabs.
export const TABS=[['home','Home','/'],['markets','Markets','markets.html'],['trade','Trade','trade.html'],['wallet','Wallet','wallet.html']];
// Which tab a page belongs to. Pro pages sit under Trade; Profile sits under Wallet.
const TAB_OF={home:'home',live:'trade',research:'trade',dashboard:'trade',trade:'trade',markets:'markets',wallet:'wallet',profile:'wallet'};
export function tabFor(page){return TAB_OF[page]||null;}
export function workspaceLinks({search='',saved={}}={}){
 return TABS.map(([id,label,href])=>({id,label,href:contextHref(href,search,saved)}));
}
export function tradePageForWidth(width){return width<1120?'trade-mobile.html':'terminal.html';}
export function mergeSession(current,row,{surface,rename=false,attach=false}={}){
 const previous=current||{},layouts={...(previous.layouts||{})};if(surface&&row.layouts?.[surface])layouts[surface]=row.layouts[surface];
 const unique=new Map();for(const m of [...(previous.messages||[]),...(row.messages||[])])unique.set(m.id||[m.at,m.text,m.product,m.user].join('|'),m);
 return {...previous,...row,name:current&&!rename?previous.name:row.name,strategy_draft:current&&!attach?previous.strategy_draft??null:row.strategy_draft??null,layouts,layout:surface==='desktop'?row.layouts.desktop:previous.layout??row.layout??null,messages:[...unique.values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-100)};
}
export function balanceState({paper=false,book=null}={}){if(!paper)return {mode:'real',available:false,label:'No wallet connected',amount:null,source:'Provider connection unavailable'};if(!book||book.mode!=='paper'||!Number.isFinite(book.cash))return {mode:'paper',available:false,label:'Paper balance unavailable',amount:null,source:'This browser'};return {mode:'paper',available:true,label:'Available paper cash',amount:book.cash,source:'Virtual · this browser'};}
