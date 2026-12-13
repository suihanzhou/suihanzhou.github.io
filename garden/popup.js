const art = document.querySelector('#art');
function openCat(){ art.showModal(); }
art.querySelector('button').onclick=()=>art.close();
art.onclick=e=>{if(e.target===art)art.close()};
