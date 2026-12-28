  /* ---------------- toast ---------------- */
  function showToast(title,message,options){
    options=options||{};
    const toast=document.createElement('div');
    toast.className='toast';
    toast.setAttribute('role','status');
    toast.innerHTML='<div class="toast-icon">'+(options.icon==='alert'?ICON.clock:(options.icon==='trash'?ICON.trash:ICON.bell))+'</div>'+
      '<div class="toast-copy"><strong></strong><p></p>'+(options.action?'<button type="button" class="toast-action"></button>':'')+'</div>'+
      '<button type="button" class="toast-close" aria-label="关闭">×</button>';
    toast.querySelector('strong').textContent=title||'提示';
    toast.querySelector('p').textContent=message||'';
    const close=function(){
      if(toast.classList.contains('is-out')) return;
      toast.classList.add('is-out');
      window.setTimeout(function(){toast.remove();},240);
    };
    toast.querySelector('.toast-close').addEventListener('click',close);
    if(options.action){
      const action=toast.querySelector('.toast-action');
      action.textContent=options.action;
      action.addEventListener('click',function(){if(options.onAction) options.onAction();close();});
    }
    els.toastStack.appendChild(toast);
    while(els.toastStack.children.length>3){els.toastStack.firstElementChild.remove();}
    window.setTimeout(close,options.duration||6800);
  }
