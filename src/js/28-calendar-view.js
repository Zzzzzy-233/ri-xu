  /* ---------------- calendar: day / week / month ---------------- */
  const CAL_START_MIN = 6 * 60;
  const CAL_END_MIN = 24 * 60;
  const CAL_SPAN_MIN = CAL_END_MIN - CAL_START_MIN;

  function calMinuteText(min){
    const m=Math.max(0,Math.min(CAL_END_MIN,Math.round(min)));
    return pad(Math.floor(m/60))+':'+pad(m%60);
  }
  function calTaskRange(task){
    if(!task.startTime) return null;
    const s=toMinutes(task.startTime);
    if(!isFinite(s)) return null;
    let e=task.endTime?toMinutes(task.endTime):s+30;
    if(!isFinite(e)||e<=s) e=Math.min(CAL_END_MIN,s+30);
    return {start:s,end:e};
  }
  function calItemsForDate(dateKey){
    const out=[];
    tasks.filter(function(t){return t.date===dateKey;}).forEach(function(t){
      const range=calTaskRange(t);
      out.push({
        kind:'task',id:t.id,title:t.title,course:taskCourse(t),done:!!t.done,exam:t.category==='考试',
        timed:!!range,start:range?range.start:null,end:range?range.end:null,deadline:t.deadline||'',
        room:'',task:t
      });
    });
    tasks.forEach(function(t){
      if(t.date===dateKey||t.done||!t.deadline) return;
      if(String(t.deadline).slice(0,10)!==dateKey) return;
      out.push({
        kind:'ddl',id:t.id,title:t.title,course:taskCourse(t),done:false,exam:t.category==='考试',
        timed:false,start:null,end:null,deadline:t.deadline,room:'',task:t
      });
    });
    classesForDay(dateKey).forEach(function(c){
      const start=toMinutes(CLASS_TIMES[c.startPeriod][0]);
      const end=toMinutes(CLASS_TIMES[c.endPeriod][1]);
      out.push({
        kind:'class',id:c.id,title:c.course,course:c.course,done:false,exam:false,
        timed:true,start:start,end:end,deadline:'',room:c.room||'',classItem:c
      });
    });
    return out;
  }
  function calSort(a,b){
    const order={task:0,ddl:1,class:2};
    const ao=order[a.kind],bo=order[b.kind];
    if(ao!==bo) return ao-bo;
    if(a.timed&&b.timed&&a.start!==b.start) return a.start-b.start;
    if(a.timed!==b.timed) return a.timed?-1:1;
    if(a.done!==b.done) return a.done?1:-1;
    return String(a.title).localeCompare(String(b.title),'zh');
  }
  function calPalette(item){
    if(item.kind==='class'){
      const c=courseColor(item.course);
      return {fg:c.fg,bg:c.bg};
    }
    if(item.course){
      const c=courseColor(item.course);
      return {fg:c.fg,bg:c.bg};
    }
    if(item.exam) return {fg:'#b04a31',bg:'#f6dfd5'};
    if(item.done) return {fg:'#4e6d58',bg:'#e4eee3'};
    if(item.kind==='ddl') return {fg:'#9b6a26',bg:'#f5e8d0'};
    if(item.task&&item.task.priority===3) return {fg:'#b04a31',bg:'#f7e3dc'};
    return {fg:'#7a5f45',bg:'#f3ede2'};
  }
  function calStyle(item){
    const p=calPalette(item);
    return '--ev-fg:'+p.fg+';--ev-bg:'+p.bg+';';
  }
  function calDataAttr(item){
    if(item.kind==='class') return 'data-cal-course="'+escapeHTML(item.course)+'"';
    return 'data-cal-task="'+escapeHTML(item.id)+'"';
  }
  function calEventTime(item){
    if(item.timed) return calMinuteText(item.start)+'–'+calMinuteText(item.end);
    if(item.kind==='ddl') return '截止 '+deadlineAbsolute(item.deadline);
    return '全天';
  }
  function calEventHTML(item){
    let top=0,height=0;
    if(item.timed){
      const s=Math.max(CAL_START_MIN,Math.min(CAL_END_MIN,item.start));
      const e=Math.max(s+1,Math.min(CAL_END_MIN,item.end));
      top=(s-CAL_START_MIN)/CAL_SPAN_MIN*100;
      height=(e-s)/CAL_SPAN_MIN*100;
    }
    const time=calEventTime(item);
    const cls='cal-event is-'+item.kind+(item.done?' is-done':'')+(item.exam?' is-exam':'');
    return '<button type="button" class="'+cls+'" '+calDataAttr(item)+' style="'+calStyle(item)+'top:'+top.toFixed(3)+'%;height:'+height.toFixed(3)+'%;--lane:'+(item.lane||0)+';--lanes:'+(item.lanes||1)+'" title="'+escapeHTML(item.title+' · '+time+(item.room?' · '+item.room:''))+'" aria-label="'+escapeHTML(item.title+'，'+time)+'">'+
      '<span class="cal-event-title">'+escapeHTML(item.title)+'</span>'+
      '<span class="cal-event-time">'+escapeHTML(time)+(item.room?' · '+escapeHTML(item.room):'')+'</span>'+
    '</button>';
  }
  function calChipHTML(item,max){
    const label=(item.kind==='ddl'?'截止 · ':'')+item.title;
    const trimmed=max&&label.length>max?label.slice(0,max)+'…':label;
    return '<button type="button" class="cal-chip is-'+item.kind+(item.done?' is-done':'')+'" '+calDataAttr(item)+' style="'+calStyle(item)+'" title="'+escapeHTML(label+' · '+calEventTime(item))+'"><i aria-hidden="true"></i><span>'+escapeHTML(trimmed)+'</span></button>';
  }
  function calTimedItems(items){
    return items.filter(function(i){return i.timed;}).sort(function(a,b){return a.start-b.start||a.end-b.end;});
  }
  function calAllDayItems(items){
    return items.filter(function(i){return !i.timed;}).sort(calSort);
  }
  function calAssignLanes(items){
    const sorted=items.slice().sort(function(a,b){return a.start-b.start||a.end-b.end;});
    const ends=[];
    sorted.forEach(function(item){
      let lane=0;
      while(lane<ends.length&&ends[lane]>item.start) lane++;
      ends[lane]=item.end;
      item.lane=lane;
    });
    const lanes=Math.max(1,ends.length);
    sorted.forEach(function(item){item.lanes=lanes;});
    return sorted;
  }
  function calDayHeadLabel(d){
    return '周'+WEEKDAYS[d.getDay()]+' · '+(d.getMonth()+1)+'/'+d.getDate();
  }
  function calTimelineHTML(dates){
    const multi=dates.length>1;
    const today=todayKey();
    let head='<div class="cal-tl-head"><div class="cal-tl-gutter"></div><div class="cal-tl-days" style="grid-template-columns:repeat('+dates.length+',minmax(0,1fr))">';
    dates.forEach(function(d){
      const key=toKey(d);
      head+='<button type="button" class="cal-tl-dayhead'+(key===today?' is-today':'')+(key===selectedDate?' is-selected':'')+'" data-cal-goto-day="'+key+'" title="打开 '+escapeHTML(mdLabel(d))+' 的日视图">'+
        '<span>周'+WEEKDAYS[d.getDay()]+'</span><b>'+d.getDate()+'</b><small>'+(d.getMonth()+1)+' 月</small></button>';
    });
    head+='</div></div>';
    let allDay='<div class="cal-allday-row"><div class="cal-tl-gutter cal-allday-label">全天</div><div class="cal-allday-cells" style="grid-template-columns:repeat('+dates.length+',minmax(0,1fr))">';
    dates.forEach(function(d){
      const key=toKey(d);
      const list=calAllDayItems(calItemsForDate(key));
      const max=multi?3:99;
      allDay+='<div class="cal-allday-cell">'+(list.length?list.slice(0,max).map(function(item){return calChipHTML(item,multi?10:20);}).join('')+(list.length>max?'<span class="cal-more">+'+(list.length-max)+'</span>':''):'<span class="cal-allday-empty">—</span>')+'</div>';
    });
    allDay+='</div></div>';
    let axis='<div class="cal-tl-axis" aria-hidden="true">';
    for(let h=6;h<=24;h++){
      axis+='<span class="cal-axis-label" style="top:'+((h-6)/18*100)+'%">'+(h===24?'24:00':pad(h)+':00')+'</span>';
    }
    axis+='</div>';
    let cols='<div class="cal-tl-cols" style="grid-template-columns:repeat('+dates.length+',minmax(0,1fr))">';
    dates.forEach(function(d){
      const key=toKey(d);
      const items=calItemsForDate(key);
      const timed=calAssignLanes(calTimedItems(items));
      const now=new Date();
      const nowMinutes=now.getHours()*60+now.getMinutes();
      const showNow=key===today&&nowMinutes>=CAL_START_MIN&&nowMinutes<CAL_END_MIN;
      cols+='<div class="cal-tl-col'+(key===today?' is-today':'')+'" data-cal-col="'+key+'">'+
        '<div class="cal-col-bg" aria-hidden="true"></div>'+
        (showNow?'<div class="cal-now-line" style="top:'+((nowMinutes-CAL_START_MIN)/CAL_SPAN_MIN*100).toFixed(3)+'%"><span>现在 '+(pad(now.getHours())+':'+pad(now.getMinutes()))+'</span></div>':'')+
        timed.map(calEventHTML).join('')+
      '</div>';
    });
    cols+='</div>';
    return '<div class="cal-tl-wrap"><div class="cal-tl-scroll'+(multi?' is-week':'')+'"><div class="cal-tl-inner">'+head+allDay+'<div class="cal-tl-body">'+axis+cols+'</div></div></div>'+
      (multi?'<p class="cal-tl-hint">左右滑动查看整周。点击空白时段可以给那一天加一件事。</p>':'')+'</div>';
  }
  function calSameMonth(key,d){
    if(!key) return false;
    const k=parseKey(key);
    return k.getFullYear()===d.getFullYear()&&k.getMonth()===d.getMonth();
  }
  function calMonthHTML(){
    const y=calendarDate.getFullYear(),m=calendarDate.getMonth();
    const first=new Date(y,m,1);
    const firstMon=addDays(first,-((first.getDay()||7)-1));
    const today=todayKey();
    const selectedKey=calSameMonth(selectedDate,calendarDate)?selectedDate:toKey(first);
    const monthDays=['一','二','三','四','五','六','日'];
    let html='<div class="cal-month"><div class="cal-month-weekdays">'+monthDays.map(function(w){return '<span>周'+w+'</span>';}).join('')+'</div><div class="cal-month-grid" role="grid">';
    for(let i=0;i<42;i++){
      const d=addDays(firstMon,i);
      const key=toKey(d);
      const items=calItemsForDate(key).sort(calSort);
      const chips=items.slice(0,3).map(function(item){return calChipHTML(item,8);}).join('');
      const dots=items.slice(0,5).map(function(item){return '<i class="cal-month-dot" style="background:'+calPalette(item).fg+'"></i>';}).join('');
      html+='<div class="cal-month-cell'+(d.getMonth()!==m?' is-out':'')+(key===today?' is-today':'')+(key===selectedKey?' is-selected':'')+'" data-cal-day="'+key+'" role="gridcell" tabindex="0" aria-selected="'+(key===selectedKey?'true':'false')+'" aria-label="'+escapeHTML(mdLabel(d)+'，'+items.length+' 项安排')+'">'+
        '<div class="cal-month-cellhead"><span class="cal-month-date">'+d.getDate()+'</span>'+(items.length?'<span class="cal-month-count">'+items.length+'</span>':'')+'</div>'+
        '<div class="cal-month-dots">'+dots+'</div>'+
        '<div class="cal-month-chips">'+chips+(items.length>3?'<span class="cal-month-more">+'+(items.length-3)+'</span>':'')+'</div>'+
      '</div>';
    }
    html+='</div></div>';
    return html;
  }
  function calDayItemHTML(item){
    const time=calEventTime(item);
    const label=item.kind==='class'?'课程':(item.kind==='ddl'?'截止':(item.exam?'考试':(item.task&&item.task.category)||'任务'));
    return '<button type="button" class="cal-day-item is-'+item.kind+(item.done?' is-done':'')+'" '+calDataAttr(item)+' style="'+calStyle(item)+'">'+
      '<i aria-hidden="true"></i><span><b>'+escapeHTML(item.title)+'</b><small>'+escapeHTML(label+' · '+time+(item.room?' · '+item.room:''))+'</small></span></button>';
  }
  function calDayPanelHTML(key){
    const d=parseKey(key);
    const items=calItemsForDate(key).sort(calSort);
    const tasksItems=items.filter(function(i){return i.kind==='task'||i.kind==='ddl';});
    const classItems=items.filter(function(i){return i.kind==='class';});
    const section=function(title,list,empty){
      return '<section class="cal-daypanel-section"><h4>'+title+'<span>'+list.length+'</span></h4>'+(list.length?list.map(calDayItemHTML).join(''):'<p class="cal-daypanel-empty">'+empty+'</p>')+'</section>';
    };
    return '<div class="cal-daypanel-head"><div><p class="section-label">SELECTED DAY</p><h3>'+escapeHTML(mdLabel(d)+' · '+WEEKDAYS_LONG[d.getDay()])+'</h3><p>'+items.length+' 项安排</p></div><div class="cal-daypanel-actions">'+
      '<button type="button" class="btn btn-outline btn-sm" data-cal-add-day="'+key+'">＋ 加一件事</button>'+
      '<button type="button" class="btn btn-ghost btn-sm" data-cal-open-day="'+key+'">打开日视图 →</button></div></div>'+
      '<div class="cal-daypanel-grid">'+section('要做的事',tasksItems,'这一天没有待办。')+section('课程',classItems,'这一天没有课。')+'</div>';
  }
  function renderCalendarPage(){
    if(!els.calMain||!els.calendarView) return;
    if(!calendarDate) calendarDate=startOfDay(parseKey(selectedDate));
    const today=todayKey();
    let title='',range='',main='',panel='';
    if(calendarMode==='month'){
      const y=calendarDate.getFullYear(),m=calendarDate.getMonth();
      const last=new Date(y,m+1,0);
      title=y+'年'+(m+1)+'月';
      range=(m+1)+'月1日 — '+(m+1)+'月'+last.getDate()+'日';
      main=calMonthHTML();
      panel=calDayPanelHTML(calSameMonth(selectedDate,calendarDate)?selectedDate:toKey(new Date(y,m,1)));
    }else if(calendarMode==='week'){
      const start=startOfWeek(calendarDate),end=addDays(start,6);
      title=mdLabel(start)+' — '+mdLabel(end);
      range=start.getFullYear()+'年 · 第 '+isoWeek(start)+' 周';
      const dates=[]; for(let i=0;i<7;i++) dates.push(addDays(start,i));
      main=calTimelineHTML(dates);
    }else{
      title=mdLabel(calendarDate);
      range=WEEKDAYS_LONG[calendarDate.getDay()]+' · 第 '+isoWeek(calendarDate)+' 周';
      main=calTimelineHTML([calendarDate]);
    }
    els.calPageTitle.textContent=title;
    els.calPageRange.textContent=range;
    els.calendarSub.textContent=calendarMode==='month'?'月视图 · 点击日期查看当天；点击卡片打开日程。':(calendarMode==='week'?'周视图 · 点击日期标题切到日视图；点击空白时段新建。':'日视图 · 点击空白时段新建；点击卡片打开日程。');
    els.calMain.innerHTML=main;
    els.calDayPanel.innerHTML=panel;
    els.calDayPanel.hidden=calendarMode!=='month';
    if(els.calModeTabs){
      els.calModeTabs.querySelectorAll('[data-cal-mode]').forEach(function(btn){
        const active=btn.dataset.calMode===calendarMode;
        btn.classList.toggle('is-active',active);
        btn.setAttribute('aria-pressed',active?'true':'false');
      });
    }
    if(els.calPageToday) els.calPageToday.disabled=calendarMode==='month'?calSameMonth(today,calendarDate):toKey(calendarDate)===today;
  }
  function moveCalendar(delta){
    if(calendarMode==='month'){
      calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+delta,1);
    }else{
      calendarDate=addDays(calendarDate,delta*(calendarMode==='week'?7:1));
      selectedDate=toKey(calendarDate);
    }
    renderAll();
  }
  function setCalendarMode(mode){
    if(['day','week','month'].indexOf(mode)<0) return;
    if(mode==='month'){
      calendarDate=parseKey(selectedDate);
    }else if(calendarMode==='month'){
      const anchor=calSameMonth(selectedDate,calendarDate)?selectedDate:toKey(calendarDate);
      calendarDate=parseKey(anchor);
      selectedDate=anchor;
    }
    calendarMode=mode;
    renderCalendarPage();
  }
  function calOpenTask(id){
    const task=tasks.find(function(t){return t.id===id;});
    if(task) openTaskModal(task);
  }
  function calAddAt(dateKey,startMin){
    if(startMin!==undefined){
      const end=Math.min(CAL_END_MIN,startMin+60);
      openTaskModal(null,{date:dateKey,startTime:calMinuteText(startMin),endTime:calMinuteText(end),deadline:dateKey+'T'+calMinuteText(end)});
    }else{
      openTaskModal(null,{date:dateKey});
    }
  }
  function calActivate(target,e){
    const taskBtn=target.closest('[data-cal-task]');
    if(taskBtn){calOpenTask(taskBtn.dataset.calTask);return true;}
    const courseBtn=target.closest('[data-cal-course]');
    if(courseBtn){openCourseHome(courseBtn.dataset.calCourse);return true;}
    const gotoDay=target.closest('[data-cal-goto-day]');
    if(gotoDay){
      const key=gotoDay.dataset.calGotoDay;
      calendarDate=parseKey(key); selectedDate=key; calendarMode='day'; renderAll();
      return true;
    }
    const addDay=target.closest('[data-cal-add-day]');
    if(addDay){calAddAt(addDay.dataset.calAddDay);return true;}
    const openDay=target.closest('[data-cal-open-day]');
    if(openDay){
      const key=openDay.dataset.calOpenDay;
      calendarDate=parseKey(key); selectedDate=key; calendarMode='day'; renderAll();
      return true;
    }
    const dayCell=target.closest('[data-cal-day]');
    if(dayCell){
      const key=dayCell.dataset.calDay;
      calendarDate=parseKey(key); selectedDate=key;
      calCursor=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);
      renderAll();
      return true;
    }
    const col=target.closest('[data-cal-col]');
    if(col){
      const key=col.dataset.calCol;
      const rect=col.getBoundingClientRect();
      const y=Math.max(0,Math.min(rect.height,e.clientY-rect.top));
      let start=CAL_START_MIN+Math.round((y/rect.height*CAL_SPAN_MIN)/15)*15;
      start=Math.max(CAL_START_MIN,Math.min(CAL_END_MIN-30,start));
      calAddAt(key,start);
      return true;
    }
    return false;
  }
  function bindCalendarEvents(){
    if(els.calModeTabs){
      els.calModeTabs.addEventListener('click',function(e){
        const btn=e.target.closest('[data-cal-mode]');
        if(btn) setCalendarMode(btn.dataset.calMode);
      });
    }
    if(els.calPagePrev) els.calPagePrev.addEventListener('click',function(){moveCalendar(-1);});
    if(els.calPageNext) els.calPageNext.addEventListener('click',function(){moveCalendar(1);});
    if(els.calPageToday) els.calPageToday.addEventListener('click',function(){
      calendarDate=startOfDay(new Date()); selectedDate=todayKey(); renderAll();
    });
    if(els.calPageAdd) els.calPageAdd.addEventListener('click',function(){
      let key=toKey(calendarDate);
      if(calendarMode==='month'){
        key=calSameMonth(selectedDate,calendarDate)?selectedDate:toKey(new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1));
      }
      calAddAt(key);
    });
    if(els.calMain) els.calMain.addEventListener('click',function(e){
      if(calActivate(e.target,e)) e.stopPropagation();
    });
    if(els.calDayPanel) els.calDayPanel.addEventListener('click',function(e){
      if(calActivate(e.target,e)) e.stopPropagation();
    });
    if(els.calMain) els.calMain.addEventListener('keydown',function(e){
      if(e.key!=='Enter'&&e.key!==' ') return;
      const cell=e.target.closest('[data-cal-day]');
      if(!cell||e.target!==cell) return;
      e.preventDefault();
      const key=cell.dataset.calDay;
      calendarDate=parseKey(key); selectedDate=key;
      calCursor=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);
      renderAll();
    });
  }
