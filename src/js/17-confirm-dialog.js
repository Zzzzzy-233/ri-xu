  /* ---------------- confirm dialog ---------------- */
  function askConfirm(options){
    return new Promise(function(resolve){
      confirmResolver=resolve;
      els.confirmTitle.textContent=options.title||'确认操作';
      els.confirmCopy.innerHTML='';
      const p=document.createElement('p');
      p.style.margin='0';
      p.innerHTML=options.message||'';
      els.confirmCopy.appendChild(p);
      els.confirmOk.textContent=options.okText||'确认';
      els.confirmOk.className='btn '+(options.danger?'btn-danger-solid':'btn-dark');
      if(els.confirmDialog.open) els.confirmDialog.close();
      els.confirmDialog.showModal();
    });
  }
  function settleConfirm(value){
    if(els.confirmDialog.open) els.confirmDialog.close();
    if(confirmResolver){const r=confirmResolver;confirmResolver=null;r(value);}
  }
