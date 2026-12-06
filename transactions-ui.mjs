// Transactions, directly under Buy/Sell (Ammar, 6 Dec 2026, APR-000508: "You aren't able to see your trade you made
// anywhere. We need "transactions". Even if a paper trade is made, if should pop up directly under showing cash or add
// leverage or edit tp or stop loss"). Shows cash, every open paper position with add leverage, take profit and stop loss,
// and the recent closed ones. Paper only, on this device: no order leaves the browser.
import {positionPnl,stopHit} from './hub-core.mjs';
import {readBook,paperEnabled,paperTotals,closePaper,stopsPaper,leveragePaper} from './hub-store.mjs';
import {escape,decimal,clock} from './terminal-core.mjs';

const REASON={manual:'Closed',take_profit:'Take profit hit',stop_loss:'Stop loss hit'};
const money=v=>'$'+decimal(v);

export function mountTransactions({anchor,request,notify,quotes,onChange}){
 if(!anchor)return {render(){}};
 const box=document.createElement('section');box.className='transactions';box.id='transactions';box.setAttribute('aria-labelledby','transactionsTitle');
 anchor.after(box);
 let open=null,signature=null,busy=false,checking=false;
 const fresh=async product=>{const q=await request('/api/markets/'+encodeURIComponent(product));quotes[product]=q;return q;};
 async function act(fn,done){if(busy)return;busy=true;try{await fn();open=null;signature=null;notify(done);onChange?.();}catch(e){const err=box.querySelector('[data-tx-error]');if(err)err.textContent=e.message;}finally{busy=false;render();}}

 function positionCard(p){
  const m=positionPnl(p,quotes[p.product]),long=p.side==='buy',editing=open?.id===p.id?open.kind:null;
  const stops=`<span>TP <b data-mono>${p.tp?decimal(p.tp):'—'}</b></span><span>SL <b data-mono>${p.sl?decimal(p.sl):'—'}</b></span>`;
  let editor='';
  if(editing==='stops')editor=`<form class="tx-editor" data-tx-form="stops"><label>Take profit<input name="tp" type="number" inputmode="decimal" step="any" min="0" value="${p.tp??''}" placeholder="${long?'Above':'Below'} ${m?decimal(m.mark):'the price'}"></label><label>Stop loss<input name="sl" type="number" inputmode="decimal" step="any" min="0" value="${p.sl??''}" placeholder="${long?'Below':'Above'} ${m?decimal(m.mark):'the price'}"></label><p class="fine">Leave a box empty to clear it. Checked whenever NAVAURIC has a fresh price for this market on this device (for example while its chart is open). It closes at the price seen then, which can be past your level.</p><p class="field-message" data-tx-error role="status"></p><div class="tx-buttons"><button type="submit" class="primary">Save</button><button type="button" class="secondary" data-tx-cancel>Cancel</button></div></form>`;
  if(editing==='leverage')editor=`<form class="tx-editor" data-tx-form="leverage"><label>New leverage<div class="leverage-row"><input name="leverage" type="range" min="${p.leverage+1}" max="100" step="1" value="${Math.min(100,p.leverage+1)}"><output data-tx-lev>${Math.min(100,p.leverage+1)}x</output></div></label><p class="fine" data-tx-preview></p><p class="field-message" data-tx-error role="status"></p><div class="tx-buttons"><button type="submit" class="primary">Add leverage</button><button type="button" class="secondary" data-tx-cancel>Cancel</button></div></form>`;
  return `<article class="tx-position" data-tx-id="${escape(p.id)}">
   <header><b>${escape(p.product)}</b><span class="tx-side ${long?'up':'down'}">${long?'Long':'Short'} · ${p.leverage}x</span><span class="tx-pnl ${m?(m.pnl>=0?'up':'down'):''}" data-mono>${m?(m.pnl>=0?'+':'')+decimal(m.pnl)+' USD':'Price unavailable'}</span></header>
   <div class="tx-facts"><span>Margin <b data-mono>${money(p.margin)}</b></span><span>Size <b data-mono>${money(p.exposure)}</b></span><span>Entry <b data-mono>${decimal(p.entry)}</b></span><span>Now <b data-mono>${m?decimal(m.mark):'—'}</b></span>${stops}</div>
   ${editor||`<div class="tx-buttons"><button type="button" class="secondary" data-tx-open="leverage"${p.leverage>=100?' disabled':''}>Add leverage</button><button type="button" class="secondary" data-tx-open="stops">${p.tp||p.sl?'Edit TP / SL':'Set TP / SL'}</button><button type="button" class="secondary" data-tx-close>Close</button></div>`}
  </article>`;
 }

 function render(){
  const on=paperEnabled();let b=null,error='';
  if(on)try{b=readBook();}catch(e){error=e.message;}
  const key=JSON.stringify([on,error,b,open,Object.fromEntries(Object.entries(quotes).map(([k,q])=>[k,q?.observed_at]))]);
  if(key===signature)return;
  // Do not redraw over a form the person is typing in; marks refresh again after they save or cancel.
  if(open&&box.querySelector('.tx-editor')&&signature!==null&&box.contains(document.activeElement))return;
  signature=key;
  const head=`<h2 id="transactionsTitle">Transactions</h2>`;
  if(!on){box.innerHTML=head+`<p class="tx-empty">Your balance is <b>Real</b>, and no broker is connected in this build, so there are no real trades to show. Switch Balance to <b>Paper</b> to practise; every paper trade appears here.</p>`;return;}
  if(!b){box.innerHTML=head+`<p class="tx-empty">${error?escape(error):'Your paper account starts when you place your first paper trade.'}</p>`;return;}
  if(open&&!b.positions.some(p=>p.id===open.id))open=null; // closed meanwhile (a stop hit, another tab): drop its form
  const t=paperTotals(b,quotes);
  const recent=b.history.slice(0,5).map(h=>`<li><span>${escape(h.product)} · ${h.side==='buy'?'Long':'Short'} ${h.leverage}x</span><span>${REASON[h.close_reason||'manual']}</span><span class="${h.pnl>=0?'up':'down'}" data-mono>${h.pnl>=0?'+':''}${decimal(h.pnl)} USD</span><time>${escape(clock(h.closed_at))}</time></li>`).join('');
  box.innerHTML=head+`<div class="tx-cash"><span>Paper cash <b data-mono>${money(b.cash)}</b></span><span>Equity <b data-mono>${t.equity===null?'—':money(t.equity)}</b></span><span class="paper-badge">PAPER</span></div>`
   +(b.positions.length?b.positions.slice().reverse().map(positionCard).join(''):'<p class="tx-empty">No open paper trades. Tap Buy or Sell to place one; it will show here.</p>')
   +(recent?`<h3>Recent</h3><ul class="tx-recent">${recent}</ul>`:'');
  wire(b);
 }

 function wire(b){
  box.querySelectorAll('[data-tx-open]').forEach(btn=>btn.onclick=()=>{open={id:btn.closest('[data-tx-id]').dataset.txId,kind:btn.dataset.txOpen};signature=null;render();box.querySelector('.tx-editor input')?.focus();});
  box.querySelectorAll('[data-tx-cancel]').forEach(btn=>btn.onclick=()=>{open=null;signature=null;render();});
  box.querySelectorAll('[data-tx-close]').forEach(btn=>btn.onclick=()=>{const id=btn.closest('[data-tx-id]').dataset.txId,p=b.positions.find(p=>p.id===id);if(!p)return;
   if(!confirm('Close your paper '+p.product+' '+(p.side==='buy'?'long':'short')+' at the current price? This is virtual money.'))return;
   act(async()=>closePaper(id,await fresh(p.product)),'Paper trade closed. No real order.');});
  const form=box.querySelector('.tx-editor');if(!form)return;const p=b.positions.find(p=>p.id===open.id);if(!p)return;
  if(form.dataset.txForm==='leverage'){const range=form.elements.leverage,show=()=>{const L=Number(range.value),q=quotes[p.product],px=q&&(p.side==='buy'?q.ask:q.bid)||q?.last;form.querySelector('[data-tx-lev]').textContent=L+'x';form.querySelector('[data-tx-preview]').textContent='Size goes from '+money(p.exposure)+' to '+money(p.margin*L)+' on the same '+money(p.margin)+' margin.'+(px>0?' The extra is added at about '+decimal(px)+', so your average entry moves toward it. Losses grow with leverage.':'');};range.oninput=show;show();}
  form.onsubmit=e=>{e.preventDefault();
   if(form.dataset.txForm==='stops')act(async()=>stopsPaper(p.id,{tp:form.elements.tp.value,sl:form.elements.sl.value},await fresh(p.product)),'Take profit and stop loss saved for this paper trade.');
   else act(async()=>leveragePaper(p.id,Number(form.elements.leverage.value),await fresh(p.product),quotes),'Leverage added to this paper trade.');};
 }

 // Take profit and stop loss: whenever marks refresh, close any paper position whose level the price has reached.
 async function checkStops(){if(checking||!paperEnabled())return;let b;try{b=readBook();}catch{return;}if(!b)return;checking=true;
  try{for(const p of b.positions){const reason=stopHit(p,quotes[p.product]);if(!reason)continue;
   try{await closePaper(p.id,quotes[p.product],reason);notify('Paper '+p.product+': '+REASON[reason].toLowerCase()+'. Closed at the current price. No real order.');onChange?.();}catch{}}}
  finally{checking=false;}}

 addEventListener('navauric-paper',()=>{signature=null;render();});
 return {render(){render();void checkStops();}};
}
