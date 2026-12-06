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
}
