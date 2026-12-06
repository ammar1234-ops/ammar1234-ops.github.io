import {storedDockState} from './ux-rules.mjs';
// Personal AI QUANT docked into every page: a side rail on desktop, a bottom bar on phones.
// The command bar operates the site through allowlisted actions; market questions go to the evidence pipeline.
import {parseCommand,describe,PAGES} from './quant-commands.mjs';
import {readSavedIndicators,writeSavedIndicators,applyIndicatorOp} from './chart-indicators.mjs';
import {contextHref} from './workspace-state.mjs';
import {mountQisPortfolio} from './qis-portfolio-ui.mjs';
import {mountQuantChat} from './quant-chat.mjs';
const STORE='navauric.quant.dock.v1';
const wide=()=>matchMedia('(min-width:1120px)').matches;
const key=()=>STORE+(wide()?'.wide':'.narrow');
function chosen(){try{const v=storedDockState(localStorage.getItem(key()),wide());if(v==='open'||v==='collapsed')return v;}catch{}return null;}
function readState(){return chosen()||(wide()?'open':'collapsed');}
function saveState(v){try{const keep=storedDockState(v,wide());if(keep)localStorage.setItem(key(),keep);else localStorage.removeItem(key());}catch{}}
export function mountQuantDock(assistant,{toggle,basic=false}={}){
 if(!assistant||assistant.__dock)return assistant?.__dock;
 if(!document.querySelector('link[data-quant-dock]')){const css=document.createElement('link');css.rel='stylesheet';css.href='quant-dock.css';css.dataset.quantDock='';document.head.appendChild(css);}
 if(assistant.open&&assistant.matches(':modal'))assistant.close();
 assistant.classList.add('assistant-docked');assistant.setAttribute('aria-modal','false');
 const bar=document.createElement('form');bar.className='quant-command';bar.setAttribute('aria-label','Tell Personal AI QUANT what to do');
 bar.innerHTML='<label class="quant-command-label visually-hidden" for="quantCommand">Ask Personal AI QUANT</label><div class="quant-command-row"><input id="quantCommand" name="command" maxlength="1000" autocomplete="off" enterkeyhint="send" placeholder="Ask about the market, or say “open BTC”"><button type="submit" aria-label="Send">Ask</button></div>';
 const page=assistant.querySelector('.assistant-page'),head=assistant.querySelector('.dialog-head');(page||head)?(page||head).after(bar):assistant.prepend(bar);
 const input=bar.querySelector('input');
 const dockHead=assistant.querySelector('.dialog-head');if(dockHead){assistant.prepend(dockHead);dockHead.classList.add('dock-head');const x=dockHead.querySelector('button');if(x){x.textContent='×';x.setAttribute('aria-label','Close Personal AI QUANT');x.dataset.assistantClose='';}}
 const scrim=document.createElement('div');scrim.className='quant-scrim';scrim.setAttribute('aria-hidden','true');document.body.appendChild(scrim);
 const product=()=>{const p=new URLSearchParams(location.search).get('product');if(p&&/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(p))return p;try{const saved=JSON.parse(localStorage.getItem('navauric.workspace.context.v1')||'{}');if(typeof saved.product==='string'&&/^[A-Z0-9][A-Z0-9:._-]{0,31}$/.test(saved.product))return saved.product;}catch{}return 'ETH-USD';};
 // One conversation: thread and suggestions above the single input. Everything specialist folds into one place below.
 const chat=mountQuantChat(assistant,{bar,input,product});
 const more=document.createElement('details');more.className='quant-more';more.innerHTML='<summary>Specialist tools</summary><p class="fine">Preset readings, the code engine, a 15-minute paper watch and the portfolio optimizer.</p>';
 for(const el of [...assistant.children])if(el.matches('.coded-quant'))more.appendChild(el);
 const qisHost=document.createElement('div');more.appendChild(qisHost);const qis=mountQisPortfolio(qisHost);bar.before(more);
 const say=(text,kind='done')=>chat.note(text,kind==='warn'?'warn':'info');
 function setState(v,{focus=false,remember=true}={}){assistant.dataset.dock=v;document.body.dataset.quantDock=v;if(!assistant.open)assistant.setAttribute('open','');if(remember)saveState(v);toggle?.setAttribute('aria-expanded',String(v==='open'));if(focus)input.focus();}
 const dashboard=()=>!!window.__navauricDashboard;
 const go=(path,extra={})=>{const url=new URL(contextHref(path,location.search),location.href);for(const [k,v] of Object.entries(extra))if(v!==undefined&&v!==null)url.searchParams.set(k,v);location.href=url.pathname+url.search;};
 function run(action){
  switch(action.type){
   case 'help':case 'refuse':say(describe(action),action.type==='refuse'?'warn':'info');if(action.then)run(action.then);return;
   case 'navigate':say(describe(action));go(PAGES[action.page]||'/');/* one app: Home is always / (APR-000455) */return;
   case 'club':{const button=document.querySelector('.club-entry [data-club="'+action.view+'"]');say(describe(action));if(button){if(!wide())setState('collapsed');button.click();}else go('profile.html',{club:action.view});return;}
   case 'market':say(describe(action));if(dashboard())dispatchEvent(new CustomEvent('navauric-command',{detail:action}));else go('trade.html',{product:action.product});return;
   case 'timeframe':case 'chart':say(describe(action));if(dashboard())dispatchEvent(new CustomEvent('navauric-command',{detail:action}));else go('trade.html',action.type==='timeframe'?{tf:action.frame}:{});return;
   case 'indicators':{say(describe(action));if(dashboard()){dispatchEvent(new CustomEvent('navauric-command',{detail:action}));return;}writeSavedIndicators(applyIndicatorOp(readSavedIndicators(),action));go('trade.html');return;}
   case 'portfolio':say(describe(action));setState('open',{remember:false});more.open=true;if(action.tickers.length>=2)void qis.run(action.tickers);else qis.element.open=true;return;
   case 'focus':say(describe(action));if(!wide())setState('collapsed');dispatchEvent(new CustomEvent('navauric-quant-action',{detail:{type:'focus_tool',tool:action.tool}}));return;
  }
 }
 function ask(question){setState('open',{remember:false});void chat.ask(question);}
 bar.addEventListener('submit',e=>{e.preventDefault();const text=input.value.trim();if(!text)return;input.value='';const {actions,question}=parseCommand(text);for(const a of actions)run(a);if(question)ask(question);});
 toggle?.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();setState(assistant.dataset.dock==='open'?'collapsed':'open',{focus:true});},{capture:true});
 const close=()=>{setState('collapsed');if(!wide())toggle?.focus({preventScroll:true});};
 assistant.querySelectorAll('[data-assistant-close],[data-close="'+assistant.id+'"]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();close();},{capture:true}));
 scrim.addEventListener('click',close);
 assistant.addEventListener('close',()=>{assistant.dataset.dock='collapsed';document.body.dataset.quantDock='collapsed';saveState('collapsed');toggle?.setAttribute('aria-expanded','false');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&assistant.dataset.dock==='open'&&!document.querySelector('dialog[open]:modal')&&(!wide()||assistant.contains(document.activeElement))){e.preventDefault();close();}});
 assistant.addEventListener('cancel',e=>{e.preventDefault();setState('collapsed');});
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'')&&!document.querySelector('dialog[open]:modal')){e.preventDefault();setState('open',{focus:true});}});
 setState(readState(),{remember:false});matchMedia('(min-width:1120px)').addEventListener('change',()=>{if(!chosen())setState(readState(),{remember:false});});
 const api={setState,run,say,input,element:assistant};assistant.__dock=api;return api;
}
