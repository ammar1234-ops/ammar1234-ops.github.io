// Small pure rules for Home from the 5 Dec 2026 user test (fixes 8 and 9). No DOM, so they are unit-tested.
import {escape} from './terminal-core.mjs';
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** A source time in ms, or null when it is missing or is not a date. Only non-empty strings count as times. */
export const stampMs=v=>{if(typeof v!=='string'||!v.trim())return null;const t=Date.parse(v);return Number.isFinite(t)?t:null;};
/** "5 Dec 2026 · 02:11 UTC", or the plain unavailable wording. Home shows times in UTC. */
export const utcLabel=t=>{if(!Number.isFinite(t))return 'Time unavailable';const d=new Date(t),p=n=>String(n).padStart(2,'0');return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;};
/** Newest first by timeOf; missing or invalid times go last; equal times keep the source order (stable tie-break). */
export function newestFirst(items,timeOf){return (Array.isArray(items)?items:[]).filter(x=>x&&typeof x==='object').map((x,i)=>({x,i,t:timeOf(x)})).sort((a,b)=>(a.t===null)-(b.t===null)||(a.t===null?0:b.t-a.t)||a.i-b.i).map(r=>r.x);}

// Fix 9: headlines are shown and sorted on one field, published_at, so the order can never disagree with the time shown.
export const headlineTime=n=>stampMs(n?.published_at);
export const sortHeadlines=items=>newestFirst(items,headlineTime);

// Fix 8: Home's "Market signals" reads the same evidence store as Live (/api/intelligence/events) with Live's honesty
// labels. Live lists an event by published_at, else event_at; Home shows and sorts on that same time.
export const SIGNAL_LIMIT=5,LIVE_HREF='live.html';
export const EVENTS_PATH='/api/intelligence/events?'+new URLSearchParams({limit:100,q:''});
export const eventTime=e=>stampMs(e?.published_at)??stampMs(e?.event_at);
export const hasCoordinates=e=>Number.isFinite(e?.location?.lat)&&Number.isFinite(e?.location?.lon)&&Math.abs(e.location.lat)<=90&&Math.abs(e.location.lon)<=180;
const plain=s=>{const t=String(s||'reported').replace(/_/g,' ').trim()||'reported';return t[0].toUpperCase()+t.slice(1);};
const sourceUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}};
const valid=p=>typeof p==='string'&&/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(p);
function row(e){const located=hasCoordinates(e);return {id:String(e.id??''),title:String(e.title||'').trim()||'Untitled source event',source:String(e.source?.name||'Source'),verification:plain(e.verification?.status),time:eventTime(e),located,place:located?String(e.location.name||'Source coordinates'):null,lat:located?e.location.lat:null,lon:located?e.location.lon:null,url:sourceUrl(e.source?.url),products:(Array.isArray(e.linked_assets)?e.linked_assets:[]).map(a=>a?.product).filter(valid).slice(0,8)};}
const count=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
/** The store's own event count (the API's `total`), or null when it is missing or smaller than the page it came with. */
export const storeTotal=(data,loaded)=>Number.isInteger(data?.total)&&data.total>=loaded?data.total:null;
/** Turn an evidence-store response into Home's panel: a plain status line, the newest few rows, and map pins.
 * The request returns one page (up to 100); the count comes from the store's `total`, and the located count says it covers only the loaded page. */
export function homeSignals(data,limit=SIGNAL_LIMIT){
 if(!data||typeof data!=='object'||!Array.isArray(data.events))return {state:'unavailable',rows:[],pins:[],line:'The event store can’t be reached right now. No events are invented.'};
 const all=newestFirst(data.events,eventTime).map(row),pins=all.filter(r=>r.located);
 if(!all.length)return {state:data.status==='unavailable'?'unavailable':'empty',rows:[],pins:[],line:data.status==='unavailable'?'The event store answered but has no events available right now. No events are invented.':'No source events are recorded yet. None are invented.'};
 const shown=Math.min(limit,all.length),total=storeTotal(data,all.length),note=data.status&&data.status!=='live'?` Store status: ${String(data.status)}.`:'';
 const head=total===null?`Newest ${shown} recorded ${shown===1?'event':'events'}.`:`Newest ${shown} of ${count(total)} recorded ${total===1?'event':'events'}.`,scope=total===all.length?'':total===null?` of the ${count(all.length)} loaded`:` of the newest ${count(all.length)}`;
 return {state:'live',rows:all.slice(0,limit),pins,total,loaded:all.length,line:`${head} ${pins.length}${scope} ${pins.length===1?'has':'have'} a source location.${note}`};
}
/** One row, linking to Live. Unlocated reports say "location unverified", as Live does. */
export const signalRowHtml=r=>`<a class="event-button" href="${LIVE_HREF}" title="Open in Live intelligence"><b>${r.located?'◎ ':'≡ '}${escape(r.title)}</b><small>${escape(r.source)} · ${escape(r.verification)}<br>${escape(utcLabel(r.time))} · ${r.located?escape(r.place):'location unverified'}</small></a>`;
