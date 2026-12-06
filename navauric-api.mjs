export const DEFAULT_API_BASE = 'https://navauric-api-production.up.railway.app';
export function resolveApiBase({ search = typeof location === 'object' ? location.search : '', configured = typeof window === 'object' ? window.NAVAURIC_API : undefined } = {}) {
 const query = new URLSearchParams(search);
 const value = query.has('api') ? query.get('api') : configured || DEFAULT_API_BASE;
 const url = new URL(value);
 const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
 if (!(url.protocol === 'https:' || url.protocol === 'http:' && loopback) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('API must be an HTTPS origin or an HTTP loopback origin');
 return url.origin;
}
const statuses = ['live', 'estimate', 'stale', 'unavailable', 'retry'];
export const finite = value => typeof value === 'number' && Number.isFinite(value);
export const unavailable = message => ({ status: 'unavailable', message, source: null });
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const records = value => Array.isArray(value) && value.length <= 10000 && value.every(record);

function productPath(product) {
 if (typeof product !== 'string' || !/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(product)) throw new Error('Unsupported product');
 return '/api/markets/' + encodeURIComponent(product);
}

export function normalisePanel(kind, data, product, now = Date.now()) {
 if (!data || typeof data !== 'object' || Array.isArray(data)) return unavailable('Invalid response');
 if (data.product && data.product !== product) return unavailable('Wrong market returned');
 if (kind === 'catalog') return records(data.markets) && data.markets.every(m => typeof m.symbol === 'string' && /^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(m.symbol) && typeof m.name === 'string' && ['crypto','stocks','etfs','indices','fx','commodities'].includes(m.group))
  ? { ...data, status: 'live' } : unavailable('Market catalog unavailable');
 if (kind === 'batch') {
  if (!records(data.markets) || data.markets.length > 8 || data.markets.some(m => typeof m.product !== 'string')) return unavailable('Market batch unavailable');
  const markets = data.markets.map(m => normalisePanel('snapshot',m,m.product,now));
  return {...data,markets,status:markets.some(m=>m.status==='live')?'live':'unavailable'};
 }
 if (kind === 'health') return { ...data, status: data.ok === true ? 'live' : 'unavailable' };
 if (kind === 'book') return data.mode === 'paper' && finite(data.cash) && records(data.positions) && records(data.fills)
  ? { ...data, status: 'live' } : unavailable('Paper book unavailable');
 if (kind === 'note') return typeof data.active === 'boolean' && (data.note === null || typeof data.note === 'string')
  ? { ...data, status: data.active && data.note ? 'live' : 'unavailable' } : unavailable('Quant note unavailable');
 if (!statuses.includes(data.status)) return unavailable('Source status unavailable');
 if (['unavailable', 'retry'].includes(data.status)) return { ...unavailable(data.message || 'Source unavailable'), status: data.status };
 if (kind === 'orderbook' && !['bids', 'asks'].every(side => Array.isArray(data[side]) && data[side].length <= 10000 && data[side].every(row => Array.isArray(row) && row.length >= 2 && row.slice(0, 2).every(value => (typeof value === 'string' || finite(value)) && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0)))) return unavailable('Order book unavailable');
 if (kind === 'context' && !records(data.pairs)) return unavailable('Context unavailable');
 if (kind === 'news' && !records(data.items)) return unavailable('News unavailable');
 if (kind === 'sessions' && !records(data.venues)) return unavailable('Exchange sessions unavailable');
 if (kind === 'geo' && (!records(data.places) || data.places.some(p => !((p.lat === null && p.lon === null) || finite(p.lat) && finite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)))) return unavailable('Geographic news unavailable');
 if (kind === 'fearGreed' && (!finite(data.value) || data.value < 0 || data.value > 100 || typeof data.label !== 'string' || !Number.isFinite(Date.parse(data.observed_at)))) return unavailable('Fear & Greed unavailable');
 if (kind === 'snapshot') {
  const time = typeof data.observed_at === 'string' ? Date.parse(data.observed_at) : NaN;
  if (!finite(data.last) || data.last <= 0 || !['bid','ask'].every(k => data[k] === null || finite(data[k]) && data[k] > 0) || finite(data.bid) && finite(data.ask) && data.bid > data.ask || !Number.isFinite(time) || time > now + 5000) return unavailable('Quote is invalid or lacks a valid source time');
  if (now - time > 90000) return { ...data, status: 'stale' };
 }
 if (kind === 'candles') {
  if (!Array.isArray(data.candles) || data.candles.length > 300) return unavailable('Candles unavailable');
  const seen = new Set();
  for (const c of data.candles) {
   if (!c || !['t', 'o', 'h', 'l', 'c', 'v'].every(k => finite(c[k])) || !Number.isInteger(c.t) || c.t <= 0 || c.t * 1000 > now + 5000 || seen.has(c.t) || c.l <= 0 || c.l > Math.min(c.o, c.c) || c.h < Math.max(c.o, c.c) || c.v < 0) return unavailable('Invalid candle response');
   seen.add(c.t);
  }
  return { ...data, candles: [...data.candles].sort((a, b) => a.t - b.t) };
 }
 return data;
}

export function createNavauricApi({ fetchImpl = fetch, now = Date.now, apiBase = resolveApiBase() } = {}) {
 const base = apiBase === '' ? '' : resolveApiBase({search:'',configured:apiBase});
 async function request(path, options = {}) {
  try {
   const response = await fetchImpl(base + path, { method: 'GET', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000), ...options });
   if (!response.ok) return { ...unavailable('Source unavailable. Try again when the connection is ready.'), http_status: response.status };
   const text = await response.text();
   if (text.length > 1024 * 1024) return unavailable('Response too large');
   const data = JSON.parse(text);
   return data && typeof data === 'object' && !Array.isArray(data) ? data : unavailable('Invalid response');
  } catch { return unavailable('Source connection unavailable'); }
 }
 async function get(kind, product = 'ETH-USD', options = {}) {
  const root = productPath(product);
  const catalog = new URLSearchParams();
  if (kind === 'catalog') {
   if (options.q !== undefined) {if(typeof options.q !== 'string' || options.q.length > 100)throw new Error('Invalid market search');catalog.set('q',options.q);}
   for(const [key,min,max] of [['limit',1,500],['offset',0,Number.MAX_SAFE_INTEGER]])if(options[key]!==undefined){if(!Number.isSafeInteger(options[key])||options[key]<min||options[key]>max)throw new Error('Invalid catalog '+key);catalog.set(key,options[key]);}
   if(options.group!==undefined){if(!['stocks','etfs','indices','commodities','fx'].includes(options.group))throw new Error('Invalid market group');catalog.set('group',options.group);}
  }
  let batch='';
  if(kind==='batch'){if(!Array.isArray(options.products)||options.products.length<1||options.products.length>8)throw new Error('Invalid market batch');options.products.forEach(productPath);batch=new URLSearchParams({products:options.products.join(',')}).toString();}
  const granularity = [60, 300, 900, 3600, 86400].includes(options.granularity) ? options.granularity : 60;
  const paths = {
   catalog: '/api/markets' + (catalog.size?'?'+catalog:''), batch:'/api/markets?'+batch, fearGreed: '/api/fear-greed', geo: '/api/news/geo?timespan=6h&limit=40', sessions: '/api/sessions', tape: root + '/tape',
   snapshot: root, candles: root + '/candles?' + new URLSearchParams({ granularity, limit: 300 }),
   orderbook: root + '/book?level=2', prints: root + '/prints?limit=60', session: root + '/session',
   kalshi: '/api/kalshi/kxeth15m', options: root + '/options-estimate', context: root + '/context',
   news: '/api/news?' + new URLSearchParams({ product, limit: 20 }), book: '/api/paper/book', health: '/api/health',
   note: '/api/quant/note?' + new URLSearchParams({ product, mode: options.mode || 'quant', active: options.active ? '1' : '0' })
  };
  if (!paths[kind]) throw new Error('Unsupported panel');
  return normalisePanel(kind, await request(paths[kind]), product, now());
 }
 async function paperOrder(order) {
  productPath(order.product);
  if (!['buy', 'sell'].includes(order.side) || !finite(order.qty) || order.qty <= 0 || order.type !== 'market') throw new Error('Invalid paper order');
  return normalisePanel('book', await request('/api/paper/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: order.product, side: order.side, qty: order.qty, type: 'market' }) }), order.product, now());
 }
 async function chat(product, message) {
  productPath(product);
  if (typeof message !== 'string' || !message.trim() || message.length > 240) throw new Error('Invalid question');
  const data = await request('/api/quant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product, message }) });
  return typeof data.reply === 'string' && data.reply.trim() ? { status: 'live', reply: data.reply.slice(0, 10000) } : unavailable('Quant chat unavailable');
 }
 async function waitlist(email) {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Valid email required');
  const data = await request('/api/waitlist', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:email.trim(),source:'landing'}) });
  return data.ok === true && typeof data.id === 'string' ? {ok:true,id:data.id,already:data.already === true} : unavailable('Waitlist connection unavailable');
 }
 return { get, paperOrder, chat, waitlist };
}
