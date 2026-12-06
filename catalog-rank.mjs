// Search results put the instrument the visitor typed first (mobile review: NVDA came behind related ETFs and indices).
// Stable: within each rank the source's own order is kept. Only reorders the page the source returned.
export function rankSearch(rows,query){
 const q=String(query||'').trim().toUpperCase();if(!q||!Array.isArray(rows))return rows;
 const score=r=>{const s=String(r?.symbol||'').toUpperCase(),n=String(r?.name||'').toUpperCase();
  if(s===q)return 0;if(n===q)return 1;if(s.startsWith(q))return 2;if(n.split(/[^A-Z0-9]+/).includes(q))return 3;if(n.startsWith(q))return 4;return 5;};
 return rows.map((r,i)=>[score(r),i,r]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);
}
