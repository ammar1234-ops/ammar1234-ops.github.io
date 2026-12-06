import {createChart,CandlestickSeries,HistogramSeries,LineSeries,CrosshairMode} from './vendor/lightweight-charts.mjs';
import {decimal} from './terminal-core.mjs';
import {INDICATORS,DEFAULT_INDICATORS,indicatorById,cleanSelection,computeIndicator,readSavedIndicators,writeSavedIndicators} from './chart-indicators.mjs';
export const savedIndicators=()=>readSavedIndicators();const saveIndicators=writeSavedIndicators;
export function createTerminalChart(element,{indicators}={}){
 const chart=createChart(element,{autoSize:true,layout:{background:{color:'#0c0c0f'},textColor:'#828a9a',fontFamily:'Inter,system-ui,sans-serif',fontSize:10,attributionLogo:true,panes:{separatorColor:'#24262e',separatorHoverColor:'#34465e',enableResize:true}},grid:{vertLines:{color:'#171a22'},horzLines:{color:'#1a1e26'}},crosshair:{mode:CrosshairMode.Normal,vertLine:{color:'#5c6475',labelBackgroundColor:'#303746'},horzLine:{color:'#5c6475',labelBackgroundColor:'#303746'}},rightPriceScale:{borderColor:'#24262e',scaleMargins:{top:0.1,bottom:0.23}},timeScale:{borderColor:'#24262e',timeVisible:true,secondsVisible:true,rightOffset:5,barSpacing:7},handleScroll:true,handleScale:true});
 const candles=chart.addSeries(CandlestickSeries,{upColor:'#35cb96',downColor:'#f16779',borderVisible:false,wickUpColor:'#35cb96',wickDownColor:'#f16779',priceLineVisible:false});
 const legend=document.createElement('div');legend.className='chart-legend';legend.style.cssText='position:absolute;top:9px;left:10px;pointer-events:none;z-index:2;color:#9ca8bc;font:10px ui-monospace,monospace;line-height:1.5';element.appendChild(legend);
 let priceLine=null,digits=2,bars=[],selected=cleanSelection(indicators||savedIndicators()),live=new Map(),listeners=new Set();
 const label=new Map(INDICATORS.map(i=>[i.id,i.label]));
 function build(){
  for(const entry of live.values())for(const s of entry.series.values())chart.removeSeries(s);live.clear();
  while(chart.panes().length>1)chart.removePane(chart.panes().length-1);
  let pane=0;
  for(const id of selected){const def=indicatorById(id);if(!def)continue;const index=def.group==='pane'?++pane:0,entry={def,series:new Map()};
   for(const spec of def.series){const options=spec.type==='histogram'?{priceLineVisible:false,lastValueVisible:false,...(def.group==='volume'?{priceFormat:{type:'volume'},priceScaleId:'volume'}:{})}:{color:spec.color,lineWidth:spec.lineWidth||1,lineStyle:spec.lineStyle||0,priceLineVisible:false,lastValueVisible:def.group==='pane',title:def.group==='pane'&&def.series.length===1?def.label:''};
    entry.series.set(spec.key,chart.addSeries(spec.type==='histogram'?HistogramSeries:LineSeries,options,index));}
   if(def.group==='volume')chart.priceScale('volume').applyOptions({scaleMargins:{top:0.83,bottom:0},visible:false});
   const first=entry.series.values().next().value;for(const level of def.levels||[])first?.createPriceLine({price:level,color:'#3a4150',lineWidth:1,lineStyle:2,axisLabelVisible:false});
   live.set(id,entry);}
  const paneHeight=Math.max(64,Math.min(120,Math.round((element.clientHeight||400)*0.2)));chart.panes().forEach((p,i)=>{if(i>0)p.setHeight(paneHeight);});
  paintAll();for(const fn of listeners)fn(selected);
 }
 function paintAll(){for(const [id,entry] of live){const data=computeIndicator(id,bars)||{};for(const [key,s] of entry.series)s.setData(data[key]||[]);}}
 function paintLast(){for(const [id,entry] of live){const data=computeIndicator(id,bars)||{};for(const [key,s] of entry.series){const last=data[key]?.at(-1);if(last)try{s.update(last);}catch{s.setData(data[key]);}}}}
 chart.subscribeCrosshairMove(p=>{const b=p.seriesData?.get(candles);if(!b){legend.textContent='';return;}const parts=[`O ${decimal(b.open,digits)}  H ${decimal(b.high,digits)}  L ${decimal(b.low,digits)}  C ${decimal(b.close,digits)}`];for(const [id,entry] of live){if(entry.def.group!=='overlay')continue;const values=[...entry.series.values()].map(s=>p.seriesData.get(s)?.value).filter(Number.isFinite);if(values.length)parts.push(label.get(id)+' '+values.map(v=>decimal(v,digits)).join(' / '));}legend.textContent=parts.join('   ');});
 build();
 return {
  setBars(next,{fit=false,precision=2}={}){digits=precision;bars=next;candles.applyOptions({priceFormat:{type:'price',precision,minMove:10**-precision}});candles.setData(bars.map(b=>({time:b.t,open:b.o,high:b.h,low:b.l,close:b.c})));paintAll();if(fit)chart.timeScale().fitContent();},
  tick(bar){if(!bar)return;candles.update({time:bar.t,open:bar.o,high:bar.h,low:bar.l,close:bar.c});paintLast();},
  setPrice(price){if(Number.isFinite(price)&&price>0){if(priceLine)priceLine.applyOptions({price});else priceLine=candles.createPriceLine({price,color:'#68a7ff',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Last',lineVisible:true});}else if(priceLine){candles.removePriceLine(priceLine);priceLine=null;}},
  indicators(){return [...selected];},
  setIndicators(ids){const next=cleanSelection(ids);if(next.join()===selected.join())return selected;selected=next;saveIndicators(selected);build();return [...selected];},
  toggleIndicator(id,on){const has=selected.includes(id),want=on===undefined?!has:!!on;if(want===has)return [...selected];return this.setIndicators(want?[...selected,id]:selected.filter(x=>x!==id));},
  onIndicators(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
  // Kept for older callers: EMA 20/50 pair and VWAP switches.
  ema(visible){this.toggleIndicator('ema20',visible);this.toggleIndicator('ema50',visible);},vwap(visible){this.toggleIndicator('vwap',visible);},
  fit(){chart.timeScale().fitContent();},save(){const a=document.createElement('a');a.download='navauric-chart.png';a.href=chart.takeScreenshot().toDataURL('image/png');a.click();},destroy(){chart.remove();}};
}
// Indicator picker: a checkbox list grouped into price overlays and lower panes.
export function mountIndicatorMenu(button,chart){
 if(!button)return null;const menu=document.createElement('div');menu.className='indicator-menu';menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Chart indicators');
 const groups=[['overlay','On price'],['volume','Volume'],['pane','Lower panes']];
 menu.innerHTML='<div class="indicator-menu-head"><b>Indicators</b><button type="button" data-reset>Reset</button><button type="button" data-none>Clear</button></div>'+groups.map(([g,name])=>'<fieldset><legend>'+name+'</legend>'+INDICATORS.filter(i=>i.group===g).map(i=>'<label><input type="checkbox" value="'+i.id+'">'+i.label+'</label>').join('')+'</fieldset>').join('')+'<p class="fine">Computed from the loaded source bars, including the forming bar. Indicators are not forecasts.</p>';
 button.after(menu);button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
 const sync=ids=>{for(const box of menu.querySelectorAll('input'))box.checked=ids.includes(box.value);button.textContent='Indicators · '+ids.length;};
 sync(chart.indicators());chart.onIndicators(sync);
 menu.addEventListener('change',e=>{if(e.target.matches('input[type=checkbox]'))chart.toggleIndicator(e.target.value,e.target.checked);});
 menu.querySelector('[data-reset]').onclick=()=>chart.setIndicators([...DEFAULT_INDICATORS]);menu.querySelector('[data-none]').onclick=()=>chart.setIndicators([]);
 const close=()=>{menu.hidden=true;button.setAttribute('aria-expanded','false');};
 button.onclick=e=>{e.stopPropagation();menu.hidden=!menu.hidden;button.setAttribute('aria-expanded',String(!menu.hidden));};
 document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&e.target!==button)close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){close();button.focus();}});
 return {menu,close};
}
