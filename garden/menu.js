const menu = document.querySelector('.word-triggers');
const hand = document.querySelector('#custom-cursor');
const dialog = document.querySelector('#art');
const finePointer = matchMedia('(hover:hover) and (pointer:fine)');
function press(pressed) {
  hand.classList.toggle('is-pressed',pressed);
  hand.src = pressed ? '/cursor-closed.png' : '/cursor-open.png';
}
window.addEventListener('pointermove',event => {
  if (!finePointer.matches || event.pointerType === 'touch') return;
  hand.style.setProperty('--cursor-x',event.clientX+'px');
  hand.style.setProperty('--cursor-y',event.clientY+'px');
  hand.classList.add('is-visible');
},{capture:true,passive:true});
window.addEventListener('pointerdown',()=>press(true),true);
for (const type of ['pointerup','pointercancel','blur']) window.addEventListener(type,()=>press(false),true);
document.addEventListener('pointerout',event=>{if (!event.relatedTarget) hand.classList.remove('is-visible')});
new MutationObserver(() => {
  const host = dialog.open ? dialog : document.body;
  host.append(menu,hand);
}).observe(dialog,{attributes:true,attributeFilter:['open']});
menu.addEventListener('click',event=>{
  const button=event.target.closest('.word-trigger');
  if (!button) return;
  const expanded=button.getAttribute('aria-expanded')==='true';
  button.setAttribute('aria-expanded',String(!expanded));
  if (!expanded) return;
  if (button.dataset.word==='BACK') {
    if (dialog.open) dialog.close();
    else if (document.referrer && new URL(document.referrer).origin===location.origin && history.length>1) history.back();
    else location.assign('/#world');
  } else if (button.dataset.word==='FABLE') location.assign('/story/index.html');
});
