const handle = document.querySelector('#sky-pull');
const column = document.querySelector('#column-trigger');
const entry = document.querySelector('#portal-entry');
const panel = document.querySelector('#portal-panel');
const back = document.querySelector('[data-word="BACK"]');
const isOpen = () => document.body.classList.contains('portal-open');
function updateColumn() {
  column.hidden = isOpen() || Number(handle.getAttribute('aria-valuenow')) < 99;
}
function revealEntry(focus) {
  if (!isOpen()) return;
  entry.hidden = false;
  if (focus) entry.focus({preventScroll:true});
}
function openPortal(restore = false) {
  document.body.classList.add('portal-open');
  updateColumn();
  if (restore || matchMedia('(prefers-reduced-motion:reduce)').matches) revealEntry(!restore);
}
new MutationObserver(updateColumn).observe(handle,{attributes:true,attributeFilter:['aria-valuenow']});
column.addEventListener('click', () => openPortal());
panel.addEventListener('transitionend', event => {
  if (event.propertyName === 'transform' && entry.hidden) revealEntry(true);
});
entry.addEventListener('animationend', () => entry.classList.add('pulsing'));
document.addEventListener('click', event => {
  if (event.target.closest('#portal-entry,[data-word="FABLE"]')) {
    history.replaceState({pull:Number(handle.getAttribute('aria-valuenow')),open:isOpen()},'');
  }
},true);
back.addEventListener('click', event => {
  if (back.getAttribute('aria-expanded') !== 'true') return;
  event.stopImmediatePropagation();
  back.setAttribute('aria-expanded','false');
  if (isOpen()) {
    document.body.classList.remove('portal-open');
    entry.hidden = true;
    entry.classList.remove('pulsing');
    updateColumn();
    column.focus({preventScroll:true});
  } else {
    handle.dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}));
    handle.focus({preventScroll:true});
  }
  history.replaceState(null,'');
},true);
document.addEventListener('DOMContentLoaded', () => {
  const state = history.state || (location.hash === '#world' ? {pull:100,open:true} : {});
  if (state.pull) handle.dispatchEvent(new CustomEvent('restore-pull',{detail:state.pull / 100}));
  if (state.open) openPortal(true);
  updateColumn();
});
