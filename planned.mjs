// Unfinished features look unfinished (mobile review: "giving these destinations the prominence of finished features").
// Each one gets a plain badge saying what isn't connected, a quieter style, and moves after the finished sections on
// its page. Nothing is hidden or removed: the honest descriptions stay readable.
export const PLANNED=[
 {heading:/^Your club profile$/i,badge:'Device-only draft · not an account'},
 {heading:/^Private trading club$/i,badge:'Not connected yet'},
 {heading:/^Membership/i,badge:'Planned · billing not connected'},
 {heading:/^Connections$/i,badge:'No provider connected yet'},
 {heading:/^Strategy notebook$/i,badge:'Drafts · not backtested'},
 {heading:/^Your rule sets$/i,badge:'Drafts · not backtested'},
];

export function plannedBadge(text){const b=document.createElement('span');b.className='planned-badge';b.textContent=text;return b;}

/** Mark and move planned sections. Safe to call more than once. */
export function demotePlanned(root=document){
 for(const h of root.querySelectorAll('.settings-card > h2')){
  const rule=PLANNED.find(r=>r.heading.test(h.textContent.trim()));if(!rule)continue;
  let card=h.parentElement;if(card.classList.contains('is-planned'))continue;
  // A card that starts with finished content (the wallet balance before "Connections") keeps that part in place;
  // only the planned heading and what follows it move.
  if(h.previousElementSibling){const split=document.createElement('section');split.className=card.className;let n=h;while(n){const next=n.nextElementSibling;split.appendChild(n);n=next;}card.after(split);card=split;}
  card.classList.add('is-planned');h.after(plannedBadge(rule.badge));
  const parent=card.parentElement;if(parent)parent.appendChild(card);
 }
 for(const club of root.querySelectorAll('.club-entry:not(.is-planned)')){club.classList.add('is-planned');club.querySelector('.club-card-heading b')?.after(plannedBadge('Not connected yet'));}
 // A "Coming soon" fold always closes its page section, after every finished and planned card.
 for(const fold of root.querySelectorAll('details.coming-soon'))if(fold.parentElement&&fold.parentElement.lastElementChild!==fold)fold.parentElement.appendChild(fold);
}

// Basic shows modules that are not connected yet as one "Coming soon" line (user test, 5 Dec 2026, fix 14). The full
// cards, with every honest note (no fake members; NAVAURIC never asks for passwords or seed phrases), stay one tap away
// inside the fold.
export const CLUB_SOON=['Private Club','messages'];
export const PROFILE_SOON=['Private Club','messages','membership','wallet connections'];
export const WALLET_SOON=['wallet and brokerage connections'];
/** "Coming soon: A, B and C. Nothing is connected yet." or '' when there is nothing to list. */
export function comingSoonLine(names=[]){const n=names.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim());if(!n.length)return '';return 'Coming soon: '+(n.length===1?n[0]:n.slice(0,-1).join(', ')+' and '+n.at(-1))+'. Nothing is connected yet.';}
/** A closed <details class="coming-soon"> whose summary is the line and whose body holds the given nodes. */
export function comingSoonFold(names,nodes=[]){
 const fold=document.createElement('details'),summary=document.createElement('summary'),label=document.createElement('b'),body=document.createElement('div');
 fold.className='coming-soon';body.className='coming-soon-body';label.textContent='Coming soon:';summary.append(label,comingSoonLine(names).replace(/^Coming soon:/,''));
 fold.append(summary,body);for(const node of nodes)body.appendChild(node);return fold;
}

// Developer-only tools (user test, 5 Dec 2026, fix 11). The API origin box can repoint the app's data source, so
// ordinary visitors never see it. ?dev=1 turns developer mode on in this browser until ?dev=0 turns it off.
export const DEV_KEY='navauric.developer.v1',API_KEY='navauric.api';
/** Pure: {on, store}. store is '1' to remember, null to forget, undefined to leave storage alone. */
export function developerMode(search='',stored=null){const v=new URLSearchParams(search).get('dev');if(v==='1')return {on:true,store:'1'};if(v==='0')return {on:false,store:null};return {on:stored==='1',store:undefined};}
/** Reads and remembers the choice. Off whenever storage is unavailable and the link does not say ?dev=1. */
export function rememberDeveloperMode(search=globalThis.location?.search||'',storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){
 let stored=null;try{stored=storage?.getItem(DEV_KEY)??null;}catch{}const mode=developerMode(search,stored);
 try{if(mode.store==='1')storage?.setItem(DEV_KEY,'1');else if(mode.store===null)storage?.removeItem(DEV_KEY);}catch{}return mode.on;
}
/** ?api=reset forgets a saved API origin, so nobody is stuck on a wrong source while the box is hidden. */
export function resetApiOrigin(search=globalThis.location?.search||'',storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){if(new URLSearchParams(search).get('api')!=='reset')return false;try{storage?.removeItem(API_KEY);}catch{}return true;}
