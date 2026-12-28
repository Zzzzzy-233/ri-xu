  /* ---------------- global search ---------------- */
  const MEMO_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>';
  function searchTaskHTML(task){
    const course=taskCourse(task);
    const sub=[course,task.category,task.date].filter(Boolean).join(' · ')+(task.done?' · 已完成':'');
    return '<button type="button" class="search-result" data-search-kind="task" data-search-id="'+escapeHTML(task.id)+'">'+
      '<span class="search-result-icon">'+ICON.clock+'</span>'+
      '<span class="search-result-copy"><h4>'+escapeHTML(task.title)+'</h4><p>'+escapeHTML(sub)+'</p></span>'+
      '<span class="search-result-meta">'+escapeHTML(mdLabel(parseKey(task.date)))+'</span>'+
    '</button>';
  }
  function searchMemoHTML(memo){
    return '<button type="button" class="search-result" data-search-kind="memo" data-search-id="'+escapeHTML(memo.id)+'">'+
      '<span class="search-result-icon">'+MEMO_ICON+'</span>'+
      '<span class="search-result-copy"><h4>'+escapeHTML(memo.text)+'</h4><p>备忘'+(memo.done?' · 已完成':'')+'</p></span>'+
      '<span class="search-result-meta">MEMO</span>'+
    '</button>';
  }
  function renderSearch(query){
    const raw=String(query||'').trim();
    const q=raw.toLowerCase();
    let html='';
    if(!q){
      const upcoming=tasks.filter(function(t){return !t.done;}).sort(function(a,b){
        const am=a.deadline?deadlineMs(a):Infinity;
        const bm=b.deadline?deadlineMs(b):Infinity;
        return am-bm;
      }).slice(0,5);
      html+=upcoming.length
        ? '<div class="search-group-label">接下来</div>'+upcoming.map(searchTaskHTML).join('')
        : '<div class="search-empty"><b>想找点什么？</b>输入课程名、作业标题，或备注里的关键词。</div>';
      els.searchResults.innerHTML=html;
      return;
    }
    const matchedTasks=tasks.filter(function(t){
      const hay=String(t.title||'')+' '+String(t.course||'')+' '+String(t.note||'')+' '+String(t.category||'')+' '+String(t.date||'');
      return hay.toLowerCase().indexOf(q)!==-1;
    }).sort(function(a,b){
      return (Number(a.done)-Number(b.done))||String(a.date||'').localeCompare(String(b.date||''))||((a.deadline?deadlineMs(a):Infinity)-(b.deadline?deadlineMs(b):Infinity));
    }).slice(0,8);
    const matchedMemos=memos.filter(function(m){
      return String(m.text||'').toLowerCase().indexOf(q)!==-1;
    }).slice(0,4);
    if(matchedTasks.length){
      html+='<div class="search-group-label">日程 · '+matchedTasks.length+'</div>'+matchedTasks.map(searchTaskHTML).join('');
    }
    if(matchedMemos.length){
      html+='<div class="search-group-label">备忘 · '+matchedMemos.length+'</div>'+matchedMemos.map(searchMemoHTML).join('');
    }
    if(!html){
      html='<div class="search-empty"><b>没有找到</b>换一个更短的关键词试试，或者新建一件日程。</div>';
    }
    els.searchResults.innerHTML=html;
  }
  function openSearch(){
    if(els.searchDialog.open) return;
    els.searchInput.value='';
    renderSearch('');
    els.searchDialog.showModal();
    window.setTimeout(function(){els.searchInput.focus();},60);
  }
  function closeSearch(){
    if(els.searchDialog.open) els.searchDialog.close();
  }
