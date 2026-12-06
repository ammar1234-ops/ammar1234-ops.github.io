import {liveQuote,number,validProduct} from './terminal-core.mjs';
export const FRAMES=[['1m',60,60],['5m',300,300],['15m',900,900],['30m',900,1800],['1h',3600,3600],['4h',3600,14400],['6h',3600,21600],['1D',86400,86400],['1W',86400,604800],['1M',86400,'month'],['YTD',86400,'ytd']].map(([label,source,span])=>({label,source,span}));
export function bucket(time,span){const d=new Date(time*1000);if(span==='month')return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)/1000;if(span===604800)return Math.floor((time-345600)/span)*span+345600;return Math.floor(time/span)*span;}
export function aggregateBars(bars,frame,now=Date.now()){
 const output=[],year=Date.UTC(new Date(now).getUTCFullYear(),0,1)/1000;let previous=-Infinity;
 for(const b of [...bars].sort((a,b)=>a.t-b.t)){
  if(!['t','o','h','l','c','v'].every(k=>Number.isFinite(b[k]))||b.t<=previous||b.t*1000>now+5000||b.l<=0||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||b.v<0)continue;
  previous=b.t;if(frame.span==='ytd'&&b.t<year)continue;
  const t=bucket(b.t,frame.span==='ytd'?86400:frame.span),last=output.at(-1);
  if(last?.t===t){last.h=Math.max(last.h,b.h);last.l=Math.min(last.l,b.l);last.c=b.c;last.v+=b.v;last.count++;}else output.push({t,o:b.o,h:b.h,l:b.l,c:b.c,v:b.v,count:1});
 }
 return output;
}
export function tickBar(bars,tick,frame){
 const stamp=Date.parse(tick.observed_at)/1000,price=number(tick.last);if(!(price>0)||!Number.isFinite(stamp))return null;
 const t=bucket(stamp,frame.span==='ytd'?86400:frame.span),last=bars.at(-1);
 if(last&&t<last.t)return null;
 const next=last?.t===t?{...last,h:Math.max(last.h,price),l:Math.min(last.l,price),c:price}:{t,o:price,h:price,l:price,c:price,v:0,count:0};
 // Tick volume is intentionally not invented from a 24h rolling volume counter.
 if(last?.t===t)bars[bars.length-1]=next;else bars.push(next);if(bars.length>300)bars.shift();return next;
}
export function locatedEvents(data){
 if(data?.status!=='live'||!Array.isArray(data.places))return [];
 return data.places.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180).map(p=>({...p,name:String(p.name||p.place||'Source location'),items:Array.isArray(p.items)?p.items:[]}));
}
export function pressure(data,now=Date.now()){
 const age=now-Date.parse(data?.observed_at),b=number(data?.buy_share);
 if(data?.status!=='live'||!Number.isFinite(age)||age< -5000||age>90000||b===null||b<0||b>1)return null;
 return {buy:b*100,sell:100-b*100,count:data.print_count??data.prints?.length??null,window:data.window_s??null};
}
export const createBook=()=>({version:1,mode:'paper',cash:10000,positions:[],history:[]});
function fillPrice(quote,side){for(const key of ['bid','ask'])if(quote[key]!==undefined&&quote[key]!==null&&!(number(quote[key])>0))throw Error('Invalid bid or ask');if(number(quote.bid)!==null&&number(quote.ask)!==null&&Number(quote.bid)>Number(quote.ask))throw Error('Crossed source quote');return number(side==='buy'?quote.ask:quote.bid)||quote.last;}
export function marginIntent({product,side,margin,leverage,quote,book,now=Date.now()}){
 if(!validProduct(product)||!['buy','sell'].includes(side))throw Error('Choose a market and direction');
 if(!liveQuote(quote,product,now))throw Error('A fresh source quote is required');
 if(!book||book.version!==1||!Number.isFinite(book.cash)||!Array.isArray(book.positions))throw Error('Turn on paper mode to create a virtual account');
 if(!(number(margin)>0)||margin>book.cash)throw Error('Margin must fit your available virtual cash');
 if(!Number.isInteger(leverage)||leverage<1||leverage>100)throw Error('Paper leverage must be 1–100x');
 const entry=fillPrice(quote,side),exposure=Number(margin)*leverage;
 return {product,side,margin:Number(margin),leverage,exposure,qty:exposure/entry,entry,observed_at:quote.observed_at,source:quote.source||'source quote'};
}
export function openPosition(book,intent,id,now=Date.now()){
 if(!id||book.positions.some(p=>p.id===id)||book.history.some(p=>p.id===id))throw Error('Duplicate paper order');
 if(book.positions.length>=1000)throw Error('Close some paper positions before opening more');
 if(!(intent.margin>0)||intent.margin>book.cash)throw Error('Insufficient virtual margin');
 return {...book,cash:book.cash-intent.margin,positions:[...book.positions,{...intent,id,opened_at:new Date(now).toISOString()}]};
}
export function positionPnl(position,quote,now=Date.now()){
 if(!liveQuote(quote,position.product,now))return null;
 let mark;try{mark=fillPrice(quote,position.side==='buy'?'sell':'buy');}catch{return null;}
 return {mark,pnl:(mark-position.entry)*position.qty*(position.side==='buy'?1:-1)};
}
export function closePosition(book,id,quote,now=Date.now()){
 const p=book.positions.find(p=>p.id===id);if(!p)throw Error('This paper position is already closed');
 const mark=positionPnl(p,quote,now);if(!mark)throw Error('A fresh quote is required to close');
 return {...book,cash:book.cash+p.margin+mark.pnl,positions:book.positions.filter(p=>p.id!==id),history:[{...p,...mark,closed_at:new Date(now).toISOString(),close_source:quote.source,close_observed_at:quote.observed_at},...book.history].slice(0,500)};
}
