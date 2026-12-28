  /* ---------------- memos ---------------- */
  function renderMemos(){
    const ordered=memos.slice().sort(function(a,b){
      return (Number(a.done)-Number(b.done))||((b.updatedAt||0)-(a.updatedAt||0));
    });
    els.memoCount.textContent=memos.length?memos.length+' 条':'空';
    if(!ordered.length){
      els.memoList.innerHTML='<div class="memo-empty">还没有备忘，记下第一件不想忘的事。</div>';
      return;
    }
    els.memoList.innerHTML=ordered.map(function(memo,index){
      const color=MEMO_COLORS[index%MEMO_COLORS.length];
      return '<article class="memo-sticky '+(memo.done?'done':'')+'" data-memo-id="'+escapeHTML(memo.id)+'" style="--memo-bg:'+color.bg+';--memo-ink:'+color.ink+'">'+
        '<button type="button" class="memo-check" data-memo-action="toggle" role="checkbox" aria-checked="'+(memo.done?'true':'false')+'" aria-label="'+(memo.done?'标记备忘为未完成':'完成备忘')+'">'+ICON.check+'</button>'+
        '<button type="button" class="memo-copy" data-memo-action="edit" title="点击编辑备忘"><span class="memo-text">'+escapeHTML(memo.text)+'</span></button>'+
      '</article>';
    }).join('');
  }
  function openMemoModal(memo){
    editingMemoId=memo?memo.id:null;
    els.memoForm.reset();
    els.memoError.hidden=true;
    els.memoModalTitle.textContent=memo?'编辑备忘':'写一条备忘';
    els.memoDelete.hidden=!memo;
    els.memoSave.textContent=memo?'保存修改':'保存备忘';
    els.memoText.value=memo?memo.text:'';
    if(els.memoDialog.open) els.memoDialog.close();
    els.memoDialog.showModal();
    window.setTimeout(function(){
      els.memoText.focus();
      const len=els.memoText.value.length;
      try{els.memoText.setSelectionRange(len,len);}catch(e){}
    },60);
  }
  function closeMemoModal(){
    if(els.memoDialog.open) els.memoDialog.close();
  }
  function submitMemo(e){
    e.preventDefault();
    const text=els.memoText.value.trim();
    if(!text){
      els.memoError.textContent='先写点什么吧，一句话就够了。';
      els.memoError.hidden=false;
      els.memoText.focus();
      return;
    }
    const now=Date.now();
    const existing=editingMemoId?memos.find(m=>m.id===editingMemoId):null;
    if(existing){
      existing.text=text.slice(0,300);
      existing.updatedAt=now;
      clearTombstone('memos',existing.id);
    }else{
      memos.unshift({
        id:'m'+now.toString(36)+Math.random().toString(36).slice(2,6),
        text:text.slice(0,300),
        done:false,
        createdAt:now,
        updatedAt:now
      });
    }
    saveMemos();
    closeMemoModal();
    renderMemos();
    showToast(existing?'备忘已更新':'已记下备忘',text.length>34?text.slice(0,34)+'…':text,{icon:'check',duration:3000});
  }
  function deleteMemoById(id){
    const memo=memos.find(m=>m.id===id);
    if(!memo) return;
    closeMemoModal();
    askConfirm({title:'删除这条备忘？',message:'<b>'+escapeHTML(memo.text)+'</b><br>删除后不可撤销。',okText:'删除',danger:true}).then(function(ok){
      if(!ok) return;
      memos=memos.filter(m=>m.id!==id);
      markTombstone('memos',id);
      saveMemos();
      renderMemos();
      showToast('备忘已删除','「'+memo.text+'」已移除。',{icon:'trash',duration:2600});
    });
  }
