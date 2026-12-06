// Chart indicator registry. Pure functions over loaded source bars {t,o,h,l,c,v}.
// Every value is computed from bars on screen; nothing is fetched or invented.
const finite=Number.isFinite;
const good=bars=>(Array.isArray(bars)?bars:[]).filter(b=>b&&['t','o','h','l','c'].every(k=>finite(b[k]))&&b.c>0);
const point=(t,value)=>({time:t,value});

export function smaValues(values,period){const out=Array(values.length).fill(null);let sum=0;for(let i=0;i<values.length;i++){sum+=values[i];if(i>=period)sum-=values[i-period];if(i>=period-1)out[i]=sum/period;}return out;}
export function emaValues(values,period){const out=Array(values.length).fill(null);if(values.length<period)return out;const k=2/(period+1);let prev=values.slice(0,period).reduce((s,v)=>s+v,0)/period;out[period-1]=prev;for(let i=period;i<values.length;i++){prev=values[i]*k+prev*(1-k);out[i]=prev;}return out;}
function wilder(values,period){const out=Array(values.length).fill(null);if(values.length<period)return out;let prev=values.slice(0,period).reduce((s,v)=>s+v,0)/period;out[period-1]=prev;for(let i=period;i<values.length;i++){prev=(prev*(period-1)+values[i])/period;out[i]=prev;}return out;}
const series=(bars,values)=>values.flatMap((v,i)=>v===null||!finite(v)?[]:[point(bars[i].t,v)]);

export function rsiValues(closes,period=14){const out=Array(closes.length).fill(null);if(closes.length<=period)return out;let gain=0,loss=0;for(let i=1;i<=period;i++){const d=closes[i]-closes[i-1];gain+=Math.max(d,0);loss+=Math.max(-d,0);}gain/=period;loss/=period;const value=()=>gain===0&&loss===0?50:loss===0?100:100-100/(1+gain/loss);out[period]=value();for(let i=period+1;i<closes.length;i++){const d=closes[i]-closes[i-1];gain=(gain*(period-1)+Math.max(d,0))/period;loss=(loss*(period-1)+Math.max(-d,0))/period;out[i]=value();}return out;}
function trueRanges(bars){return bars.map((b,i)=>i===0?b.h-b.l:Math.max(b.h-b.l,Math.abs(b.h-bars[i-1].c),Math.abs(b.l-bars[i-1].c)));}

const line=(key,color,extra={})=>({key,type:'line',color,lineWidth:1,...extra});
const ma=(kind,period,color,extra)=>({id:kind+period,label:(kind==='sma'?'SMA ':'EMA ')+period,group:'overlay',series:[line('value',color,extra)],compute(bars){const v=(kind==='sma'?smaValues:emaValues)(bars.map(b=>b.c),period);return {value:series(bars,v)};}});

export const INDICATORS=Object.freeze([
 ma('ema',9,'#f5c26b'),ma('ema',20,'#68a7ff'),ma('ema',50,'#929aaa',{lineStyle:2}),ma('ema',200,'#c792ea'),
 ma('sma',20,'#7fd1b9'),ma('sma',50,'#e6a07a'),ma('sma',200,'#ff8fa3'),
 {id:'bb20',label:'Bollinger 20, 2σ',group:'overlay',series:[line('upper','#8fb8ff',{lineStyle:2}),line('middle','#5d7aa6'),line('lower','#8fb8ff',{lineStyle:2})],compute(bars){const c=bars.map(b=>b.c),mid=smaValues(c,20),up=[],lo=[];for(let i=0;i<c.length;i++){if(mid[i]===null){up.push(null);lo.push(null);continue;}const rows=c.slice(i-19,i+1),sd=Math.sqrt(rows.reduce((s,v)=>s+(v-mid[i])**2,0)/20);up.push(mid[i]+2*sd);lo.push(mid[i]-2*sd);}return {upper:series(bars,up),middle:series(bars,mid),lower:series(bars,lo)};}},
 {id:'donchian20',label:'Donchian 20',group:'overlay',series:[line('high','#35cb96',{lineStyle:3}),line('low','#f16779',{lineStyle:3})],compute(bars){const hi=[],lo=[];for(let i=0;i<bars.length;i++){if(i<19){hi.push(null);lo.push(null);continue;}const w=bars.slice(i-19,i+1);hi.push(Math.max(...w.map(b=>b.h)));lo.push(Math.min(...w.map(b=>b.l)));}return {high:series(bars,hi),low:series(bars,lo)};}},
 {id:'vwap',label:'VWAP (loaded window)',group:'overlay',series:[line('value','#e6edf7',{lineStyle:3})],compute(bars){let cost=0,vol=0;const out=[];for(const b of bars){if(!finite(b.v)||b.v<0)continue;cost+=(b.h+b.l+b.c)/3*b.v;vol+=b.v;if(vol>0)out.push(point(b.t,cost/vol));}return {value:out};}},
 {id:'volume',label:'Volume',group:'volume',series:[{key:'value',type:'histogram'}],compute(bars){return {value:bars.filter(b=>finite(b.v)&&b.v>=0).map(b=>({time:b.t,value:b.v,color:b.c>=b.o?'#35cb9638':'#f1677938'}))};}},
 {id:'rsi14',label:'RSI 14',group:'pane',levels:[70,30],series:[line('value','#c792ea')],compute(bars){return {value:series(bars,rsiValues(bars.map(b=>b.c),14))};}},
 {id:'macd',label:'MACD 12, 26, 9',group:'pane',levels:[0],series:[{key:'histogram',type:'histogram'},line('line','#68a7ff'),line('signal','#f5c26b')],compute(bars){const c=bars.map(b=>b.c),f=emaValues(c,12),s=emaValues(c,26),m=c.map((_,i)=>f[i]===null||s[i]===null?null:f[i]-s[i]),start=m.findIndex(v=>v!==null),sig=Array(c.length).fill(null);if(start>=0){const e=emaValues(m.slice(start),9);e.forEach((v,i)=>sig[start+i]=v);}const hist=m.map((v,i)=>v===null||sig[i]===null?null:v-sig[i]);return {line:series(bars,m),signal:series(bars,sig),histogram:hist.flatMap((v,i)=>v===null?[]:[{time:bars[i].t,value:v,color:v>=0?'#35cb9688':'#f1677988'}])};}},
 {id:'atr14',label:'ATR 14',group:'pane',series:[line('value','#f5c26b')],compute(bars){return {value:series(bars,wilder(trueRanges(bars),14))};}},
 {id:'stoch14',label:'Stochastic 14, 3',group:'pane',levels:[80,20],series:[line('k','#68a7ff'),line('d','#f5c26b',{lineStyle:2})],compute(bars){const k=bars.map((b,i)=>{if(i<13)return null;const w=bars.slice(i-13,i+1),hi=Math.max(...w.map(x=>x.h)),lo=Math.min(...w.map(x=>x.l));return hi===lo?50:(b.c-lo)/(hi-lo)*100;}),start=k.findIndex(v=>v!==null),d=Array(k.length).fill(null);if(start>=0)smaValues(k.slice(start),3).forEach((v,i)=>d[start+i]=v);return {k:series(bars,k),d:series(bars,d)};}},
 {id:'obv',label:'On-balance volume',group:'pane',series:[line('value','#7fd1b9')],compute(bars){let total=0;const out=[];bars.forEach((b,i)=>{if(!finite(b.v))return;if(i>0)total+=b.c>bars[i-1].c?b.v:b.c<bars[i-1].c?-b.v:0;out.push(point(b.t,total));});return {value:out};}}
]);
const byId=new Map(INDICATORS.map(i=>[i.id,i]));
export const DEFAULT_INDICATORS=Object.freeze(['ema20','ema50','volume']);
export const indicatorById=id=>byId.get(id)||null;
export function cleanSelection(ids){const seen=new Set();for(const id of Array.isArray(ids)?ids:[])if(typeof id==='string'&&byId.has(id))seen.add(id);return INDICATORS.filter(i=>seen.has(i.id)).map(i=>i.id);}
export function computeIndicator(id,bars){const def=byId.get(id);if(!def)return null;return def.compute(good(bars));}
export const INDICATOR_STORE='navauric.chart.indicators.v1';
export function readSavedIndicators(storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){try{const raw=JSON.parse(storage?.getItem(INDICATOR_STORE)||'null');if(Array.isArray(raw))return cleanSelection(raw);}catch{}return [...DEFAULT_INDICATORS];}
export function writeSavedIndicators(ids,storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){try{storage?.setItem(INDICATOR_STORE,JSON.stringify(cleanSelection(ids)));}catch{}}
// Apply an assistant indicator action {op:'add'|'remove'|'set'|'reset', ids} to a selection.
export function applyIndicatorOp(current,{op,ids=[]}={}){const now=cleanSelection(current),want=cleanSelection(ids);
 if(op==='reset')return [...DEFAULT_INDICATORS];if(op==='set')return want;if(op==='remove')return now.filter(id=>!want.includes(id));if(op==='add')return cleanSelection([...now,...want]);return now;}
// Latest value of each selected indicator, for the live readings strip and the assistant.
export function latestReadings(ids,bars){const out={};for(const id of cleanSelection(ids)){const data=computeIndicator(id,bars);if(!data)continue;out[id]=Object.fromEntries(Object.entries(data).map(([k,rows])=>[k,rows.at(-1)?.value??null]));}return out;}

// Words people use for each indicator, for the Personal AI QUANT command bar.
export const INDICATOR_ALIASES=Object.freeze({
 ema9:['ema 9','ema9','9 ema'],ema20:['ema 20','ema20','20 ema'],ema50:['ema 50','ema50','50 ema'],ema200:['ema 200','ema200','200 ema'],
 sma20:['sma 20','sma20','20 sma','ma 20','20 day'],sma50:['sma 50','sma50','50 sma','ma 50'],sma200:['sma 200','sma200','200 sma','ma 200'],
 bb20:['bollinger','bollinger bands','bands','bb'],donchian20:['donchian','channel','donchian channel'],vwap:['vwap'],volume:['volume','vol'],
 rsi14:['rsi','relative strength'],macd:['macd'],atr14:['atr','average true range','volatility'],stoch14:['stochastic','stoch'],obv:['obv','on balance volume','on-balance volume']
});
