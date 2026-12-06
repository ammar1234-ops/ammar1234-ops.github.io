// Personal AI QUANT site commands. Deterministic, allowlisted, user-typed only.
// It never places orders, never sends messages and never changes accounts.
import {INDICATOR_ALIASES} from './chart-indicators.mjs';
export const PAGES=Object.freeze({home:'/',live:'live.html',news:'live.html',markets:'markets.html',research:'research.html',dashboard:'trade.html',chart:'trade.html',trade:'trade.html',wallet:'wallet.html',profile:'profile.html',settings:'profile.html'});
const PAGE_WORDS=[['private club','club'],['club','club'],['messages','messages'],['inbox','messages'],['news','news'],['live','live'],['markets','markets'],['market list','markets'],['research','research'],['strategies','research'],['trading hub','dashboard'],['trade hub','dashboard'],['dashboard','dashboard'],['terminal','dashboard'],['wallet','wallet'],['profile','profile'],['settings','settings'],['home','home']];
export const TOOLS=Object.freeze({'order book':'flow','book':'flow','depth':'liquidity','liquidity':'liquidity','spread':'liquidity','prints':'prints','tape':'prints','trades':'prints','recent trades':'prints','flow':'flow','ticket':'ticket','order ticket':'ticket','paper ticket':'ticket','kalshi':'kalshi','odds':'kalshi','reading':'reading','readings':'reading','account':'account','positions':'account','options':'options','context':'context','compare':'compare','scalp':'scalp','scalp desk':'scalp','impulse':'impulse','price speed':'impulse','levels':'levels','highs and lows':'levels','delta':'delta','trade delta':'delta','relative volume':'volume'});
const FRAMES=[[/\b(1|one)\s*(m|min|mins|minute|minutes)\b/,'1m'],[/\b(5|five)\s*(m|min|mins|minute|minutes)\b/,'5m'],[/\b(15|fifteen)\s*(m|min|mins|minute|minutes)\b/,'15m'],[/\b(30|thirty)\s*(m|min|mins|minute|minutes)\b/,'30m'],[/\b(1|one)\s*(h|hr|hour)\b|\bhourly\b/,'1h'],[/\b(4|four)\s*(h|hr|hour|hours)\b/,'4h'],[/\b(6|six)\s*(h|hr|hour|hours)\b/,'6h'],[/\b(1\s*d|daily|day chart|1 day)\b/,'1D'],[/\b(1\s*w|weekly|week chart)\b/,'1W'],[/\b(1\s*month|monthly)\b/,'1M'],[/\bytd\b|year to date/,'YTD']];
const CRYPTO={bitcoin:'BTC-USD',btc:'BTC-USD',ethereum:'ETH-USD',eth:'ETH-USD',ether:'ETH-USD',solana:'SOL-USD',sol:'SOL-USD'};
const STOP=new Set(['THE','A','AN','TO','ON','OF','ME','IT','AND','CHART','PRICE','MARKET','PLEASE','SHOW','OPEN','UP','NOW','PAGE','ADD','IS','FOR','WITH','ALL','LIVE','NEWS']);
const norm=s=>' '+String(s).toLowerCase().replace(/[^a-z0-9.:\-\s]/g,' ').replace(/\s+/g,' ').trim()+' ';
const has=(text,word)=>norm(text).includes(' '+word+' ');
export function indicatorIdsIn(text){const t=norm(text),found=[];for(const [id,words] of Object.entries(INDICATOR_ALIASES))if(words.some(w=>t.includes(' '+w+' ')))found.push(id);
 // "ema" or "moving average" alone means the 20/50 pair.
 if(!found.some(id=>id.startsWith('ema'))&&/ (ema|emas|exponential moving average) /.test(t))found.push('ema20','ema50');
 if(!found.some(id=>id.startsWith('sma'))&&/ (sma|moving average|moving averages) /.test(t)&&!/ exponential /.test(t))found.push('sma20','sma50');
 return [...new Set(found)];}
function productIn(raw){const t=norm(raw);for(const [w,p] of Object.entries(CRYPTO))if(t.includes(' '+w+' '))return p;
 const m=String(raw).match(/\b([A-Za-z]{1,6}(?:[-:][A-Za-z]{2,5})?)\b/g)||[];for(const word of m){const u=word.toUpperCase();if(STOP.has(u)||u.length<2)continue;if(/^[A-Z]{2,6}-[A-Z]{2,5}$/.test(u))return u;}
 const ticker=String(raw).match(/\$?\b([A-Z]{2,5})\b/);return ticker&&!STOP.has(ticker[1])?ticker[1]:null;}
// Parse one clause into an action, or null when it is not a site command.
export function parseClause(input){
 const raw=String(input||'').trim();if(!raw||raw.length>300)return null;const t=norm(raw);
 if(/ (buy|sell|long|short) \d|place (an )?order|execute|send order|market order|limit order/.test(t))return {type:'refuse',reason:'orders',message:'I never place orders. I opened the paper ticket so you can review one yourself.',then:{type:'focus',tool:'ticket'}};
 if(/^ (help|what can you do|commands) $/.test(t))return {type:'help'};
 if(/ (optimi[sz]e|optimi[sz]er|portfolio|allocate|allocation|cvar) /.test(t)){const words=String(raw).toUpperCase().replace(/[^A-Z0-9.:\-\s,]/g,' ').split(/[\s,]+/),names={BITCOIN:'BTC',ETHEREUM:'ETH',SOLANA:'SOL'},skip=new Set([...STOP,'OPTIMIZE','OPTIMISE','OPTIMIZER','PORTFOLIO','ALLOCATE','ALLOCATION','CVAR','MY','ACROSS','BETWEEN','USING','QISCP','RUN','FIND','BEST','MIX','WEIGHTS','RISK','LOWEST','MINIMUM','MIN','IN','OR','BY','WHAT','HOW','SHOULD','I','SPLIT','MONEY']);const tickers=[...new Set(words.map(w=>names[w]||w).filter(w=>w&&!skip.has(w)&&/^[A-Z0-9][A-Z0-9.:-]{0,19}$/.test(w)&&!/^\d+$/.test(w)))].slice(0,12);return {type:'portfolio',tickers};}
 if(/ (fit|reset zoom|zoom to fit) /.test(t)&&/ chart| fit /.test(t))return {type:'chart',op:'fit'};
 if(/ (save|download|screenshot|export) /.test(t)&&/ (chart|png|image|screenshot) /.test(t))return {type:'chart',op:'save'};
 const ids=indicatorIdsIn(raw);
 if(/ (clear|remove all|hide all|no) (indicators|studies) /.test(t))return {type:'indicators',op:'set',ids:[]};
 if(/ (reset|default) (indicators|studies) /.test(t))return {type:'indicators',op:'reset'};
 if(ids.length){const op=/ (remove|hide|turn off|disable|drop|without|delete) /.test(t)?'remove':/ only | just /.test(t)?'set':'add';return {type:'indicators',op,ids};}
 for(const [re,frame] of FRAMES)if(re.test(t)&&/ (chart|timeframe|candles|candle|bars|switch|change|show|set|use|go|view)? ?/.test(t)&&!/ (session|window|watch) /.test(t))return {type:'timeframe',frame};
 for(const [phrase,tool] of Object.entries(TOOLS).sort((a,b)=>b[0].length-a[0].length))if(t===' '+phrase+' '||t.includes(' '+phrase+' ')&&/ (show|open|focus|see|view|go|bring|display|where) /.test(t))return {type:'focus',tool};
 for(const [word,page] of PAGE_WORDS)if(t===' '+word+' '||t.includes(' '+word+' ')&&/ (go|open|take|show|navigate|switch|back|visit|bring|to) /.test(t))return page==='club'||page==='messages'?{type:'club',view:page}:{type:'navigate',page};
 if(/ (open|switch to|show|trade|load|go to|chart|pull up|change to) /.test(t)){const product=productIn(raw.replace(/^(please\s+)?(open|switch to|show|trade|load|go to|chart|pull up|change to)\s+/i,''));if(product)return {type:'market',product};}
 return null;
}
// Split "open BTC and add RSI, then 5m" into clauses. Returns {actions, question}.
export function parseCommand(input){
 const raw=String(input||'').trim().slice(0,1000);if(!raw)return {actions:[],question:''};
 // A portfolio request lists tickers with commas and "and"; keep it whole.
 const whole=raw.length<=300?parseClause(raw):null;if(whole?.type==='portfolio')return {actions:[whole],question:''};
 const clauses=raw.split(/\s*(?:,|;|\bthen\b|\band then\b|\band\b(?=\s+(?:open|show|add|remove|hide|switch|go|fit|save|clear|reset|turn|take|focus|use|set|change|load|pull)))\s*/i).filter(Boolean);
 const actions=clauses.map(parseClause);
 // Anything not recognised as a command is a market question for the evidence pipeline.
 if(actions.every(Boolean))return {actions,question:''};
 if(actions.some(Boolean)&&actions.filter(a=>!a).length===1&&clauses.length>1)return {actions:actions.filter(Boolean),question:clauses[actions.indexOf(null)]};
 return {actions:[],question:raw};
}
export const HELP_TEXT='Try: "open BTC", "optimize BTC ETH QQQ NVDA", "5m chart", "add RSI and MACD", "only EMA 20 and VWAP", "clear indicators", "show order book", "fit chart", "go to news", "markets", "research", "wallet", "open private club", "messages". Anything else is read as a market question. I never place orders.';
export function describe(action){switch(action?.type){
 case 'navigate':return 'Opening '+(action.page==='dashboard'?'the Dashboard':action.page)+'.';case 'club':return 'Opening '+(action.view==='messages'?'Messages':'Private Club')+'.';case 'market':return 'Switching the market to '+action.product+'.';
 case 'timeframe':return 'Chart timeframe: '+action.frame+'.';case 'focus':return 'Showing '+action.tool+'.';case 'chart':return action.op==='fit'?'Fitting the chart.':'Saving the chart image.';
 case 'indicators':return action.op==='reset'?'Indicators reset to EMA 20, EMA 50 and volume.':action.op==='set'&&!action.ids.length?'All indicators removed.':(action.op==='remove'?'Removing ':action.op==='set'?'Showing only ':'Adding ')+action.ids.join(', ')+'.';
 case 'portfolio':return action.tickers.length?'Optimizing a paper portfolio of '+action.tickers.join(', ')+' with QISCP.':'Opening the QISCP portfolio optimizer.';case 'refuse':return action.message;case 'help':return HELP_TEXT;default:return '';}}
