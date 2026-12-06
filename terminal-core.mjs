export function number(value){if(value===null||value===undefined||typeof value==='boolean'||typeof value==='string'&&!value.trim())return null;const n=Number(value);return Number.isFinite(n)?n:null;}
export const validProduct=value=>typeof value==='string'&&/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(value);
export function liveQuote(quote,product,now=Date.now()){const t=Date.parse(quote?.observed_at);return quote?.product===product&&quote.status==='live'&&number(quote.last)>0&&Number.isFinite(t)&&t<=now+5000&&now-t<=90000;}
export function ema(bars,period){if(!Number.isInteger(period)||period<1)throw Error('Invalid EMA period');const alpha=2/(period+1),out=[];let previous;for(const b of bars){if(!(number(b.c)>0)||!Number.isFinite(b.t))continue;previous=previous===undefined?b.c:alpha*b.c+(1-alpha)*previous;out.push({time:b.t,value:previous});}return out;}
export function vwap(bars){let cost=0,volume=0;const out=[];for(const b of bars){if(!['h','l','c','v','t'].every(k=>Number.isFinite(b[k]))||b.v<0)continue;cost+=(b.h+b.l+b.c)/3*b.v;volume+=b.v;if(volume>0)out.push({time:b.t,value:cost/volume});}return out;}
export function paperIntent({product,side,amount,quote,book,now=Date.now(),currency='USD'}){
 if(!validProduct(product)||!['buy','sell'].includes(side))throw Error('Invalid paper market or side');
 if(currency!=='USD')throw Error('USD paper entry is unavailable for this quote currency');
 if(!liveQuote(quote,product,now))throw Error('A fresh live quote is required for paper entry');
 if(book?.mode!=='paper'||number(book.cash)===null||!Array.isArray(book.positions))throw Error('Paper account is unavailable');
 if(!(number(amount)>0))throw Error('Enter a positive dollar amount');
 const qty=number(amount)/quote.last,held=book.positions.filter(p=>p.product===product).reduce((sum,p)=>sum+(number(p.qty)||0),0);
 if(side==='buy'&&amount>book.cash)throw Error('Insufficient paper cash');
 if(side==='sell'&&qty>held+1e-10)throw Error('Insufficient paper holdings; this ticket does not open shorts');
 return {product,side,qty,type:'market',amount:number(amount),review_price:quote.last,reviewed_at:quote.observed_at};
}
export function kalshiOdds(row,now=Date.now()){
 const strike=number(row?.floor_strike),bid=number(row?.yes_bid),ask=number(row?.yes_ask),close=Date.parse(row?.close_at);
 if(row?.status!=='live'||!(strike>0)||bid===null||ask===null||bid<0||ask>1||ask<=0||bid>ask||!Number.isFinite(close)||close<=now)return null;
 const mid=(bid+ask)/2,percent=Math.round(mid*10000)/100,up_percent=Math.round(percent);return {strike,bid,ask,mid,percent,up_percent,down_percent:100-up_percent,close};
}
export const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const decimal=(value,digits=2)=>number(value)===null?'—':Number(value).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
export const clock=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleTimeString('en-US',{hour12:false,timeZone:'UTC'})+' UTC':'Source time unavailable';
export function quoteCurrency(product,group){const pair=product.replace(/^C:/,'');return group==='fx'?(/^[A-Z]{6}$/.test(pair)?pair.slice(3):null):'USD';}
