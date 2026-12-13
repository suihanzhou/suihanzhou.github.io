document.addEventListener('click',event=>{
 const b=event.target.closest('[data-word="UPLOAD"],[data-action="upload"]');
 if(!b||b.getAttribute('aria-expanded')!=='true')return;
 event.stopImmediatePropagation();
 if(location.pathname==='/')history.replaceState({pull:Number(document.querySelector('#sky-pull').getAttribute('aria-valuenow')),open:document.body.classList.contains('portal-open')},'');
 location.assign('/upload/');
},true);
