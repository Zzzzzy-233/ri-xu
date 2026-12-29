  /* ---------------- today focus & light scheduling ---------------- */
  function focusCandidateTasks(){
    const ranked=RIXU_CORE.rankFocusTasks(tasks,Date.now(),todayKey(),{deadlineMs:deadlineMs,estimateMinutes:taskEstimateMinutes});
    return typeof examPrioritizeFocusTasks==='function'?examPrioritizeFocusTasks(ranked):ranked;
  }
  function focusScore(task){
    return RIXU_CORE.scoreTask(task,Date.now(),todayKey(),{deadlineMs:deadlineMs,estimateMinutes:taskEstimateMinutes});
  }
  function focusReason(task){
    const ms=deadlineMs(task), now=Date.now();
    const pri=Number(task.priority)||1;
    const priText=pri===3?'紧急':(pri===2?'重要':'');
    if(ms&&ms<now){
      const days=Math.max(1,Math.ceil((now-ms)/86400000));
      return '已逾期 '+days+' 天，先把它补上'+(priText?' · '+priText:'');
    }
    if(ms){
      return escapeHTML(deadlineAbsoluteFromMs(ms))+' 截止'+(priText?' · '+priText:'');
    }
    return '还没有截止时间'+(priText?' · '+priText:'');
  }
  function renderFocusBoard(){
    if(!els.focusBoard||!els.focusList) return;
    if(selectedDate!==todayKey()){
      els.focusBoard.hidden=true;
      return;
    }
    els.focusBoard.hidden=false;
    const candidates=focusCandidateTasks();
    if(!candidates.length){
      const hasTask=tasks.some(function(t){return !t.demo;});
      els.focusList.innerHTML='<div class="focus-empty"><b>'+(hasTask?'今天的焦点已经清空':'还没有待办任务')+'</b>'+(hasTask?'做得很好，剩下的时间留给自己。':'添加一件小事，日序会帮你判断先做哪几件。')+'</div>';
      els.focusRefresh.hidden=true;
      if(els.focusRandomBtn) els.focusRandomBtn.hidden=true;
      els.planOpenBtn.hidden=true;
      if(els.weekPlanOpenBtn) els.weekPlanOpenBtn.hidden=true;
      els.focusHint.textContent='按截止时间、优先级和预计耗时推荐。只是建议，不会自动改动任务。';
      return;
    }
    const maxOffset=candidates.length>3?Math.min(3,candidates.length-3):0;
    if(focusOffset>maxOffset) focusOffset=0;
    els.focusRefresh.hidden=false;
    if(els.focusRandomBtn) els.focusRandomBtn.hidden=false;
    els.planOpenBtn.hidden=false;
    if(els.weekPlanOpenBtn) els.weekPlanOpenBtn.hidden=false;
    const picks=candidates.slice(focusOffset,focusOffset+3);
    els.focusList.innerHTML=picks.map(function(task,index){
      const course=taskCourse(task);
      const meta=[];
      if(typeof examBoostForTask==='function'&&examBoostForTask(task)>0) meta.push('<span class="exam-focus-flag">考试周</span>');
      meta.push('<span>预计 <b>'+escapeHTML(estimateLabel(taskEstimateMinutes(task)))+'</b></span>');
      if(course) meta.push('<span>'+escapeHTML(course)+'</span>');
      else if(task.category) meta.push('<span>'+escapeHTML(task.category)+'</span>');
      if(task.startTime) meta.push('<span>已排 '+escapeHTML(task.startTime+(task.endTime?'–'+task.endTime:''))+'</span>');
      return '<article class="focus-card" data-focus-card="'+escapeHTML(task.id)+'">'+
        '<div class="focus-rank" aria-hidden="true">'+pad(index+1+focusOffset)+'</div>'+
        '<div class="focus-body">'+
          '<h3 class="focus-title">'+escapeHTML(task.title)+'</h3>'+
          '<p class="focus-reason">'+focusReason(task)+'</p>'+
          '<div class="focus-meta">'+meta.join('<span class="focus-dot" aria-hidden="true"></span>')+'</div>'+
          '<div class="focus-actions">'+
            '<button type="button" class="text-btn" data-focus-view="'+escapeHTML(task.id)+'">查看</button>'+
            '<button type="button" class="btn btn-outline btn-sm" data-focus-plan="'+escapeHTML(task.id)+'">排时间</button>'+
            '<button type="button" class="btn btn-outline btn-sm focus-start-mini" data-focus-task="'+escapeHTML(task.id)+'">专注</button>'+
          '</div>'+
        '</div>'+
      '</article>';
    }).join('');
    els.focusRefresh.hidden=candidates.length<=3;
    els.planOpenBtn.hidden=false;
    if(els.weekPlanOpenBtn) els.weekPlanOpenBtn.hidden=false;
    els.focusHint.textContent='按截止时间、优先级和预计耗时推荐。只是建议，不会自动改动任务。';
  }
  function planClock(minutes){
    const m=Math.max(0,Math.min(23*60+59,Math.round(minutes)));
    return pad(Math.floor(m/60))+':'+pad(m%60);
  }
  function planDayLabel(dateKey,startMin){
    const diff=Math.round((parseKey(dateKey)-startOfDay(new Date()))/86400000);
    if(diff===0) return startMin>=18*60?'今晚':'今天';
    if(diff===1) return startMin>=18*60?'明晚':'明天';
    if(diff===2) return startMin>=18*60?'后天晚上':'后天';
    return weekdayShort(parseKey(dateKey))+' · '+mdLabel(parseKey(dateKey));
  }
  function mergePlanIntervals(list){
    return RIXU_CORE.mergeIntervals(list);
  }
  function planBusyIntervals(dateKey){
    const intervals=[];
    classesForDay(dateKey).forEach(function(cls){
      const a=CLASS_TIMES[cls.startPeriod], b=CLASS_TIMES[cls.endPeriod];
      if(!a||!b) return;
      intervals.push([Math.max(0,toMinutes(a[0])-10),Math.min(24*60,toMinutes(b[1])+10)]);
    });
    tasks.forEach(function(task){
      if(task.date!==dateKey||task.done||!task.startTime) return;
      intervals.push([Math.max(0,toMinutes(task.startTime)),Math.min(24*60,taskEndMinutes(task))]);
    });
    return mergePlanIntervals(intervals);
  }
  function findPlanSlot(busy,startMin,endMin,duration){
    return RIXU_CORE.findFreeSlot(busy,startMin,endMin,duration);
  }
  function suggestPlanBlocks(task){
    return RIXU_CORE.suggestPlanSlots(task,{
      now:new Date(),
      nowMs:Date.now(),
      todayKey:todayKey(),
      estimateMinutes:taskEstimateMinutes,
      deadlineMs:deadlineMs,
      toKey:toKey,
      addDays:addDays,
      getBusy:planBusyIntervals,
      getDayLabel:planDayLabel
    });
  }
  function suggestWeekPlan(){
    return RIXU_CORE.suggestWeekPlan(focusCandidateTasks().slice(0,3),{
      now:new Date(),
      nowMs:Date.now(),
      todayKey:todayKey(),
      estimateMinutes:taskEstimateMinutes,
      deadlineMs:deadlineMs,
      toKey:toKey,
      addDays:addDays,
      getBusy:planBusyIntervals,
      getDayLabel:planDayLabel
    });
  }
  function renderWeekPlan(){
    if(!els.weekPlanList) return;
    const rows=suggestWeekPlan();
    if(!rows.length){
      els.weekPlanList.innerHTML='<div class="plan-empty">今天还没有待安排的任务。先添加一件待办吧。</div>';
      return;
    }
    els.weekPlanList.innerHTML=rows.map(function(row,index){
      const task=row.task;
      if(row.slot){
        return '<div class="plan-slot">'+
          '<div class="plan-slot-main">'+
            '<span class="plan-slot-day">'+pad(index+1)+' · '+escapeHTML(task.title)+'</span>'+
            '<div class="plan-slot-time">'+escapeHTML(planClock(row.slot.start))+'–'+escapeHTML(planClock(row.slot.end))+'</div>'+
            '<span class="plan-slot-reason">'+escapeHTML(row.slot.dayLabel+' · '+row.slot.reason)+'</span>'+
          '</div>'+
          '<button type="button" class="btn btn-dark" data-week-plan-add="1" data-week-task-id="'+escapeHTML(task.id)+'" data-week-date="'+escapeHTML(row.slot.date)+'" data-week-start="'+row.slot.start+'" data-week-end="'+row.slot.end+'">放进去</button>'+
        '</div>';
      }
      return '<div class="plan-slot">'+
        '<div class="plan-slot-main">'+
          '<span class="plan-slot-day">'+pad(index+1)+' · '+escapeHTML(task.title)+'</span>'+
          '<span class="plan-slot-reason">'+escapeHTML(row.note)+'</span>'+
        '</div>'+
      '</div>';
    }).join('');
  }
  function openWeekPlanDialog(){
    if(!els.weekPlanDialog||!els.weekPlanList) return;
    if(!focusCandidateTasks().length){
      showToast('还没有可安排的任务','先添加一件待办，或者去完成已有任务吧。',{icon:'clock'});
      return;
    }
    renderWeekPlan();
    if(!els.weekPlanDialog.open) els.weekPlanDialog.showModal();
  }
  function openPlanDialog(taskId){
    if(!els.planDialog||!els.planTask) return;
    const candidates=focusCandidateTasks();
    if(!candidates.length){
      showToast('还没有可安排的任务','先添加一件待办，或者去完成已有任务吧。',{icon:'clock'});
      return;
    }
    els.planTask.innerHTML=candidates.map(function(task){
      return '<option value="'+escapeHTML(task.id)+'">'+escapeHTML(task.title)+' · '+escapeHTML(estimateLabel(taskEstimateMinutes(task)))+'</option>';
    }).join('');
    const wanted=taskId&&candidates.some(function(t){return t.id===taskId;})?taskId:candidates[0].id;
    els.planTask.value=wanted;
    renderPlanSuggestions();
    if(!els.planDialog.open) els.planDialog.showModal();
  }
  function renderPlanSuggestions(){
    if(!els.planTask||!els.planList) return;
    const task=tasks.find(function(t){return t.id===els.planTask.value;});
    if(!task){
      els.planList.innerHTML='<div class="plan-empty">没有找到这个任务。</div>';
      return;
    }
    const ms=deadlineMs(task);
    els.planTaskMeta.innerHTML='预计 <b>'+escapeHTML(estimateLabel(taskEstimateMinutes(task)))+'</b> · 截止 <b>'+escapeHTML(ms?deadlineAbsoluteFromMs(ms):'未设置')+'</b>'+(task.startTime?' · 现在已经排在 '+escapeHTML(task.startTime+(task.endTime?'–'+task.endTime:'')):'');
    const slots=suggestPlanBlocks(task);
    if(!slots.length){
      els.planList.innerHTML='<div class="plan-empty">未来 7 天没有找到足够长的连续空档。可以缩短预计耗时，或者手动安排。</div>';
      return;
    }
    const hasTime=!!task.startTime;
    els.planList.innerHTML=slots.map(function(slot){
      return '<div class="plan-slot">'+
        '<div class="plan-slot-main">'+
          '<span class="plan-slot-day">'+escapeHTML(slot.dayLabel)+'</span>'+
          '<div class="plan-slot-time">'+escapeHTML(planClock(slot.start))+'–'+escapeHTML(planClock(slot.end))+'</div>'+
          '<span class="plan-slot-reason">'+escapeHTML(slot.reason)+'</span>'+
        '</div>'+
        '<button type="button" class="btn btn-dark" data-plan-add="1" data-plan-date="'+escapeHTML(slot.date)+'" data-plan-start="'+slot.start+'" data-plan-end="'+slot.end+'">'+(hasTime?'改到这段时间':'放进去')+'</button>'+
      '</div>';
    }).join('');
  }
  function scheduleTaskAt(taskId,date,startMin,endMin){
    const task=tasks.find(function(t){return t.id===taskId;});
    if(!task) return null;
    const index=tasks.indexOf(task);
    const start=planClock(startMin),end=planClock(endMin);
    const updated=normalizeTask(Object.assign({},task,{date:date,startTime:start,endTime:end,updatedAt:Date.now()}));
    if(!updated) return null;
    tasks[index]=updated;
    clearNotifyKeysForTask(task.id);
    saveTasks();
    return updated;
  }
  function applyPlanSlot(date,startMin,endMin){
    const taskId=els.planTask.value;
    const updated=scheduleTaskAt(taskId,date,startMin,endMin);
    if(!updated) return;
    if(els.planDialog.open) els.planDialog.close();
    selectDate(date);
    showToast('已放进日程',updated.title+' · '+planDayLabel(date,startMin)+' '+planClock(startMin)+'–'+planClock(endMin),{icon:'check'});
  }
  function applyWeekPlanSlot(taskId,date,startMin,endMin){
    const updated=scheduleTaskAt(taskId,date,startMin,endMin);
    if(!updated) return;
    if(els.weekPlanDialog&&els.weekPlanDialog.open) els.weekPlanDialog.close();
    selectDate(date);
    showToast('已放进日程',updated.title+' · '+planDayLabel(date,startMin)+' '+planClock(startMin)+'–'+planClock(endMin),{icon:'check'});
  }
  function bindPlanningEvents(){
    if(els.focusRefresh) els.focusRefresh.addEventListener('click',function(){
      const candidates=focusCandidateTasks();
      const maxOffset=candidates.length>3?Math.min(3,candidates.length-3):0;
      focusOffset=focusOffset===0?maxOffset:0;
      renderFocusBoard();
    });
    if(els.planOpenBtn) els.planOpenBtn.addEventListener('click',function(){openPlanDialog();});
    if(els.weekPlanOpenBtn) els.weekPlanOpenBtn.addEventListener('click',openWeekPlanDialog);
    if(els.weekPlanClose) els.weekPlanClose.addEventListener('click',function(){if(els.weekPlanDialog.open) els.weekPlanDialog.close();});
    if(els.weekPlanCancel) els.weekPlanCancel.addEventListener('click',function(){if(els.weekPlanDialog.open) els.weekPlanDialog.close();});
    if(els.weekPlanList) els.weekPlanList.addEventListener('click',function(e){
      const btn=e.target.closest('[data-week-plan-add]');
      if(!btn) return;
      applyWeekPlanSlot(btn.dataset.weekTaskId,btn.dataset.weekDate,Number(btn.dataset.weekStart),Number(btn.dataset.weekEnd));
    });
    if(els.focusList) els.focusList.addEventListener('click',function(e){
      const view=e.target.closest('[data-focus-view]');
      if(view){focusTask(view.dataset.focusView);return;}
      const plan=e.target.closest('[data-focus-plan]');
      if(plan){openPlanDialog(plan.dataset.focusPlan);return;}
    });
    if(els.planClose) els.planClose.addEventListener('click',function(){if(els.planDialog.open) els.planDialog.close();});
    if(els.planCancel) els.planCancel.addEventListener('click',function(){if(els.planDialog.open) els.planDialog.close();});
    if(els.planTask) els.planTask.addEventListener('change',renderPlanSuggestions);
    if(els.planList) els.planList.addEventListener('click',function(e){
      const btn=e.target.closest('[data-plan-add]');
      if(!btn) return;
      applyPlanSlot(btn.dataset.planDate,Number(btn.dataset.planStart),Number(btn.dataset.planEnd));
    });
  }
  function renderCourseFilter(){
    const dayTasks=getDayTasks(selectedDate);
    const counts={};
    const courses=[];
    dayTasks.forEach(function(task){
      const course=taskCourse(task);
      if(!course) return;
      if(!counts[course]) courses.push(course);
      counts[course]=(counts[course]||0)+1;
    });
    if(courseFilter&&courses.indexOf(courseFilter)===-1) courseFilter='';
    if(!courses.length){
      els.courseFilter.hidden=true;
      els.courseFilter.innerHTML='';
      return;
    }
    els.courseFilter.hidden=false;
    let html='<button type="button" class="course-pill '+(courseFilter?'':'is-active')+'" data-course="">全部<span>'+dayTasks.length+'</span></button>';
    courses.forEach(function(course){
      const color=courseColor(course);
      html+='<button type="button" class="course-pill '+(courseFilter===course?'is-active':'')+'" data-course="'+escapeHTML(course)+'" style="--course-fg:'+color.fg+';--course-bg:'+color.bg+'" title="只看「'+escapeHTML(course)+'」"><i style="background:'+color.fg+'"></i>'+escapeHTML(course)+'<span>'+counts[course]+'</span></button>';
    });
    if(courseFilter){
      html+='<button type="button" class="course-pill" data-course="">清除筛选 ×</button>';
      html+='<button type="button" class="course-open-link" data-open-course="'+escapeHTML(courseFilter)+'">打开「'+escapeHTML(courseFilter)+'」主页 →</button>';
    }
    els.courseFilter.innerHTML=html;
  }
  function deadlineAbsoluteFromMs(ms){
    const d=new Date(ms), n=new Date();
    const t=pad(d.getHours())+':'+pad(d.getMinutes());
    if(sameDay(d,n)) return '今天 '+t;
    if(sameDay(d,addDays(n,1))) return '明天 '+t;
    return (d.getMonth()+1)+'/'+d.getDate()+' '+t;
  }

  function renderWeek(){
    const start=startOfWeek(parseKey(selectedDate));
    weekStart=start;
    const dates=[];
    for(let i=0;i<7;i++) dates.push(addDays(start,i));
    const first=dates[0], last=dates[6];
    els.weekRange.textContent=mdLabel(first)+' — '+mdLabel(last)+(first.getFullYear()!==last.getFullYear()?' · 跨年':'');
    const today=todayKey();
    const isThis=dates.some(d=>toKey(d)===today);
    els.weekChip.textContent=isThis?'本周':'周览';
    els.weekChip.style.display=isThis?'':'none';
    els.weekGrid.innerHTML=dates.map(function(d){
      const key=toKey(d);
      const dayTasks=getDayTasks(key);
      const open=dayTasks.filter(t=>!t.done);
      const dots=dayTasks.slice(0,4).map(function(task){
        const ddlDay=task.deadline?task.deadline.slice(0,10)===key:false;
        return '<i class="dot '+(task.done?'done':(ddlDay?'ddl':''))+'" aria-hidden="true"></i>';
      }).join('');
      return '<button type="button" class="day-cell '+(key===today?'is-today ':'')+(key===selectedDate?'is-selected':'')+'" data-date="'+key+'" aria-pressed="'+(key===selectedDate?'true':'false')+'" aria-label="'+escapeHTML(mdLabel(d)+' '+WEEKDAYS_LONG[d.getDay()]+'，'+dayTasks.length+' 项日程')+'">'+
        '<span class="wd">周'+WEEKDAYS[d.getDay()]+'</span>'+
        '<span class="dnum">'+d.getDate()+'</span>'+
        (key===today?'<span class="today-mark">今天</span>':'')+
        '<span class="dots">'+dots+'</span>'+
        '<span class="count">'+(dayTasks.length?dayTasks.length+' 件':'—')+'</span>'+
      '</button>';
    }).join('');
  }

  function getDayTasks(key){return tasks.filter(t=>t.date===key).sort(sortTasks);}

  function renderDay(){
    const d=parseKey(selectedDate);
    const today=todayKey();
    const allDayTasks=getDayTasks(selectedDate);
    const dayTasks=courseFilter?allDayTasks.filter(t=>taskCourse(t)===courseFilter):allDayTasks;
    const open=dayTasks.filter(t=>!t.done);
    const done=dayTasks.filter(t=>t.done);
    els.dayTitle.textContent=mdLabel(d);
    els.dayWeekday.textContent=WEEKDAYS_LONG[d.getDay()];
    els.relativePill.textContent=selectedDate===today?'今天':relativeDay(selectedDate);
    els.relativePill.hidden=selectedDate===today;
    let mins=0;
    dayTasks.forEach(function(t){
      if(t.startTime&&t.endTime){
        const s=toMinutes(t.startTime), e=toMinutes(t.endTime);
        if(e>s) mins+=e-s;
      }
    });
    const hours=Math.round(mins/6)/10;
    let meta=open.length+' 项待办 · 共 '+dayTasks.length+' 项';
    if(hours>0) meta+=' · 预计 '+hours+' 小时';
    if(courseFilter) meta+=' · 筛选：'+courseFilter;
    els.dayMeta.textContent=meta;

    if(allDayTasks.length===0){
      els.taskList.innerHTML='<div class="empty-day"><div class="empty-mark" aria-hidden="true">留</div><h3>这一天还是空白的</h3><p>没有安排也没关系。给自己留一点余地，或者只加一件真正重要的小事。</p><button type="button" class="btn btn-dark btn-sm" data-empty-add>＋ 添加第一件</button></div>';
      return;
    }
    if(dayTasks.length===0&&courseFilter){
      els.taskList.innerHTML='<div class="empty-day"><div class="empty-mark" aria-hidden="true">筛</div><h3>今天没有「'+escapeHTML(courseFilter)+'」的安排</h3><p>换一个课程看看，或者清除筛选，查看这一天的全部日程。</p><button type="button" class="btn btn-outline btn-sm" data-clear-course>清除筛选</button></div>';
      return;
    }
    const groups=[
      {id:'morning',label:'上午',time:'06:00 – 12:00',items:open.filter(t=>startMinutes(t)<12*60)},
      {id:'afternoon',label:'下午',time:'12:00 – 18:00',items:open.filter(t=>startMinutes(t)>=12*60&&startMinutes(t)<18*60)},
      {id:'evening',label:'晚上',time:'18:00 – 24:00',items:open.filter(t=>startMinutes(t)>=18*60&&startMinutes(t)<24*60)},
      {id:'anytime',label:'随时 / 仅截止',time:'未排具体时段',items:open.filter(t=>!t.startTime)}
    ].filter(g=>g.items.length);
    const now=new Date(),nowMin=now.getHours()*60+now.getMinutes();
    const nowPeriod=nowMin>=360&&nowMin<720?'morning':(nowMin>=720&&nowMin<1080?'afternoon':(nowMin>=1080?'evening':''));
    let html='';
    if(open.length===0&&done.length>0){
      html+='<div class="all-done"><span class="done-seal">'+ICON.check+'</span><span>今天的安排都完成了。可以安心收工，去散个步。</span></div>';
    }
    groups.forEach(function(group){
      const nowHtml=(selectedDate===today&&group.id===nowPeriod)?'<div class="now-line">现在 '+pad(now.getHours())+':'+pad(now.getMinutes())+'</div>':'';
      html+='<section class="task-group"><div class="group-head"><span class="group-name">'+group.label+'</span><span class="group-time">'+group.time+'</span><span class="group-line"></span><span class="group-count">'+group.items.length+' 件</span></div><div class="tasks">'+nowHtml+group.items.map(taskHTML).join('')+'</div></section>';
    });
    if(done.length){
      html+='<section class="task-group completed-tag"><div class="group-head"><span class="group-name">已完成</span><span class="group-time">今天完成 '+done.length+' 件</span><span class="group-line"></span><span class="group-count">'+done.length+' 件</span></div><div class="tasks">'+done.map(taskHTML).join('')+'</div></section>';
    }
    els.taskList.innerHTML=html;
    if(flashId){
      const id=flashId;flashId=null;
      requestAnimationFrame(function(){
        const node=document.querySelector('[data-task-id="'+cssEscape(id)+'"]');
        if(node){node.scrollIntoView({behavior:'smooth',block:'center'});node.classList.add('flash');setTimeout(function(){node.classList.remove('flash');},1600);}
      });
    }
  }
  function startMinutes(t){return t.startTime?toMinutes(t.startTime):25*60;}
  function toMinutes(t){const p=String(t).split(':');return (+p[0]||0)*60+(+p[1]||0);}
  function cssEscape(s){return String(s).replace(/["\\]/g,'\\$&');}

  function taskCourse(task){
    const course=String(task.course||'').trim();
    if(course) return course;
    const m=/^课程[：:]\s*([^·|\n]+)/.exec(String(task.note||''));
    return m?m[1].trim():'';
  }
  function courseColor(course){
    const text=String(course||'');
    let hash=0;
    for(let i=0;i<text.length;i++) hash=(hash*31+text.charCodeAt(i))>>>0;
    return COURSE_PALETTE[hash%COURSE_PALETTE.length];
  }
  function courseChipHTML(course){
    if(!course) return '';
    const color=courseColor(course);
    return '<button type="button" class="chip chip-course" data-open-course="'+escapeHTML(course)+'" style="--course-fg:'+color.fg+';--course-bg:'+color.bg+'" title="打开课程主页">'+escapeHTML(course)+'</button>';
  }
  function repeatLabel(repeat){
    return {daily:'每天',weekly:'每周',biweekly:'每两周',monthly:'每月'}[repeat]||'';
  }
  function nextRepeatDate(dateKey,repeat){
    const d=parseKey(dateKey);
    if(repeat==='daily') d.setDate(d.getDate()+1);
    else if(repeat==='weekly') d.setDate(d.getDate()+7);
    else if(repeat==='biweekly') d.setDate(d.getDate()+14);
    else if(repeat==='monthly'){
      const day=d.getDate();
      d.setDate(1);d.setMonth(d.getMonth()+1);
      const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
      d.setDate(Math.min(day,last));
    }else return null;
    return toKey(d);
  }
  function ensureNextOccurrence(task){
    if(!task||!task.repeat||!task.done) return null;
    const nextDate=nextRepeatDate(task.date,task.repeat);
    if(!nextDate) return null;
    const seriesId=task.seriesId||task.id;
    if(tasks.some(function(t){return t.id!==task.id&&t.seriesId===seriesId&&t.date===nextDate&&!t.done;})){
      return null;
    }
    const now=Date.now();
    const deadline=task.deadline?nextDate+'T'+task.deadline.slice(11,16):'';
    const next=normalizeTask({
      id:uid(),title:task.title,date:nextDate,startTime:task.startTime,endTime:task.endTime,
      deadline:deadline,category:task.category,priority:task.priority,course:task.course,
      note:task.note,reminderMinutes:task.reminderMinutes,done:false,completedAt:null,
      source:task.source,externalId:task.externalId,nextStep:task.nextStep,
      subtasks:(task.subtasks||[]).map(function(s){return {text:s.text,done:false};}),
      links:task.links,repeat:task.repeat,seriesId:seriesId,createdAt:now,updatedAt:now
    });
    if(!next) return null;
    tasks.push(next);
    saveTasks();
    return next;
  }
  function stripCourseNote(text){
    return String(text||'').replace(/^课程[：:][^·\n]{0,60}(?:\s*·\s*|\s*$)/,'').trim();
  }
  function taskDisplayNote(task){
    let text=String(task.note||'');
    const course=String(task.course||'').trim();
    if(course){
      const body=stripCourseNote(text);
      text=('课程：'+course+(body?' · '+body:'')).slice(0,300);
    }
    return text;
  }
  function taskHTML(task){
    const cat=CATEGORIES[task.category]||CATEGORIES['其他'];
    const shownNote=taskDisplayNote(task);
    const course=taskCourse(task);
    const cls=deadlineClass(task);
    const dl=task.deadline?deadlineAbsolute(task.deadline):'未设置截止';
    const countdown=task.deadline?relativeDeadlineLabel(deadlineMs(task)):'';
    const showReminder=Number(task.reminderMinutes)>=0&&task.deadline;
    const priorityChip=task.priority>=2?'<span class="chip chip-prio '+(task.priority===3?'p3':'')+'">'+(task.priority===3?'紧急':'重要')+'</span>':'';
    const subtasks=Array.isArray(task.subtasks)?task.subtasks:[];
    const links=Array.isArray(task.links)?task.links:[];
    const extraParts=[];
    if(task.nextStep) extraParts.push('<div class="task-next"><b>下一步</b><span>'+escapeHTML(task.nextStep)+'</span></div>');
    if(subtasks.length){
      extraParts.push('<div class="subtask-list">'+subtasks.map(function(s,i){
        return '<label class="subtask '+(s.done?'is-done':'')+'"><input type="checkbox" data-subtask-index="'+i+'" '+(s.done?'checked':'')+'><span>'+escapeHTML(s.text)+'</span></label>';
      }).join('')+'</div>');
    }
    if(links.length){
      extraParts.push('<div class="task-links">'+links.map(function(l){
        return '<a class="task-link" href="'+escapeHTML(l.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(l.label)+'</a>';
      }).join('')+'</div>');
    }
    if(Array.isArray(task.deadlineHistory)&&task.deadlineHistory.length){
      const h=task.deadlineHistory[task.deadlineHistory.length-1];
      extraParts.push('<div class="task-history">截止时间已变更：'+escapeHTML((h.from||'').replace('T',' '))+' → '+escapeHTML((h.to||'').replace('T',' '))+'</div>');
    }
    const extraHTML=extraParts.length?'<div class="task-extra">'+extraParts.join('')+'</div>':'';
    const bodyHTML=(task.body&&task.body.length>Math.max(180,(shownNote||'').length+30))?'<details class="task-body"><summary>展开完整正文</summary><p>'+escapeHTML(task.body)+'</p></details>':'';
    return '<article class="task '+(task.done?'done':'')+'" data-task-id="'+escapeHTML(task.id)+'"'+(task.done?'':' draggable="true"')+' style="--cat:'+cat.color+';--cat-bg:'+cat.bg+'">'+
      '<button type="button" class="task-check" data-action="toggle" role="checkbox" aria-checked="'+(task.done?'true':'false')+'" aria-label="'+(task.done?'标记为未完成':'完成')+'：'+escapeHTML(task.title)+'">'+ICON.check+'</button>'+
      '<div class="task-main">'+
        '<div class="task-title-row"><span class="task-time">'+(task.done?timeText(task):timeText(task))+'</span><h3 class="task-title">'+escapeHTML(task.title)+'</h3>'+(task.priority>=2?'<span class="prio-mark '+(task.priority===3?'p3':'')+'" aria-hidden="true"></span>':'')+'</div>'+
        '<div class="task-meta">'+
          (course?courseChipHTML(course):'')+
          '<span class="chip chip-cat">'+escapeHTML(task.category)+'</span>'+
          (task.source==='pibb'?'<span class="chip chip-src" title="来自 PIBB 日历同步">PIBB</span>':'')+
          (task.priority>=2?priorityChip:'')+
          (task.repeat?'<span class="chip chip-repeat">'+escapeHTML(repeatLabel(task.repeat))+'</span>':'')+
          '<span class="chip chip-ddl '+cls+'" title="截止：'+escapeHTML(dl)+'">'+escapeHTML(dl)+(task.done?'':' · '+escapeHTML(countdown))+'</span>'+
          (showReminder?'<span class="chip chip-bell" title="提前提醒">'+ICON.bell+escapeHTML(reminderShort(task.reminderMinutes))+'</span>':'')+
        '</div>'+
        (!task.done?'<div class="task-quick">'+
          '<button type="button" class="task-quick-btn" data-action="focus" data-focus-task="'+escapeHTML(task.id)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>专注</button>'+
          '<button type="button" class="task-quick-btn" data-action="reschedule"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.7L20 8"/><path d="M20 4v4h-4"/><path d="M20 12a8 8 0 0 1-13.7 5.7L4 16"/><path d="M4 20v-4h4"/></svg>改期</button>'+
        '</div>':'')+
        (shownNote?'<p class="task-note" title="'+escapeHTML(shownNote)+'">'+escapeHTML(shownNote)+'</p>':'')+
        bodyHTML+
        extraHTML+
      '</div>'+
      '<div class="task-actions">'+
        '<button type="button" class="icon-mini" data-action="edit" aria-label="编辑：'+escapeHTML(task.title)+'" title="编辑">'+ICON.edit+'</button>'+
        '<button type="button" class="icon-mini danger" data-action="delete" aria-label="删除：'+escapeHTML(task.title)+'" title="删除">'+ICON.trash+'</button>'+
      '</div>'+
    '</article>';
  }
  function reminderShort(mins){
    if(mins===0) return '准时';
    if(mins<60) return mins+' 分钟前';
    if(mins<1440) return Math.round(mins/60)+' 小时前';
    return Math.round(mins/1440)+' 天前';
  }

  function ddlItemHTML(task){
    const cls=deadlineClass(task);
    const d=parseDateTime(task.deadline);
    const course=taskCourse(task);
    const color=course?courseColor(course):null;
    return '<button type="button" class="ddl-item '+cls+'" data-ddl-task="'+escapeHTML(task.id)+'" title="查看 '+escapeHTML(task.title)+'">'+
      '<span class="ddl-when"><b class="'+(cls==='overdue'?'overdue':'')+'">'+escapeHTML(relativeDay(toKey(d)))+'</b><span>'+pad(d.getHours())+':'+pad(d.getMinutes())+'</span></span>'+
      '<span class="ddl-info"><h3>'+escapeHTML(task.title)+'</h3><p>'+(course?'<b class="ddl-course" style="--course-fg:'+color.fg+'"><i class="course-dot"></i>'+escapeHTML(course)+'</b> · ':'')+escapeHTML(task.category)+' · <span class="cd">'+escapeHTML(relativeDeadlineLabel(deadlineMs(task)))+'</span></p></span>'+
      '<span class="ddl-dot" aria-hidden="true"></span>'+
    '</button>';
  }
  function ddlGroupHTML(id,label,items){
    if(!items.length) return '';
    const collapsible=id==='overdue';
    const expanded=!collapsible||ddlOverdueOpen;
    const head=collapsible
      ? '<button type="button" class="ddl-group-head" data-ddl-group="overdue" aria-expanded="'+(expanded?'true':'false')+'"><span>'+label+'</span><span class="ddl-group-line"></span><span class="ddl-group-count">'+items.length+'</span><svg class="ddl-group-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>'
      : '<div class="ddl-group-head"><span>'+label+'</span><span class="ddl-group-line"></span><span class="ddl-group-count">'+items.length+'</span></div>';
    return '<section class="ddl-group '+(collapsible?'overdue-group':'')+'">'+head+(expanded?items.map(ddlItemHTML).join(''):'')+'</section>';
  }
  function renderDdl(){
    const open=tasks.filter(t=>!t.done&&t.deadline&&parseDateTime(t.deadline));
    open.sort(function(a,b){return deadlineMs(a)-deadlineMs(b);});
    els.ddlCount.textContent=open.length;
    els.ddlCount.classList.toggle('is-zero',open.length===0);
    const now=Date.now();
    const today=todayKey();
    const overdue=open.filter(t=>deadlineMs(t)<now);
    const todayItems=open.filter(t=>deadlineMs(t)>=now&&toKey(parseDateTime(t.deadline))===today);
    const soonItems=open.filter(function(t){
      const diff=deadlineMs(t)-now;
      return diff>=0&&diff<=48*3600000&&toKey(parseDateTime(t.deadline))!==today;
    });
    const laterItems=open.filter(function(t){
      const diff=deadlineMs(t)-now;
      return diff>48*3600000&&toKey(parseDateTime(t.deadline))!==today;
    });
    const soon=todayItems.length+soonItems.length;
    if(open.length===0){
      els.ddlSub.textContent='暂时没有待截止的 DDL，享受这份轻松。';
    }else if(overdue.length>0){
      els.ddlSub.innerHTML='<strong>'+overdue.length+' 个</strong> 已逾期，先处理最急的。';
    }else if(soon>0){
      els.ddlSub.innerHTML='<strong>'+soon+' 个</strong> DDL 将在 48 小时内到期，先处理最急的。';
    }else{
      els.ddlSub.textContent='最近的截止时间，按紧急程度排好。';
    }
    if(!open.length){
      els.ddlList.innerHTML='<div class="ddl-empty"><div class="empty-check">'+ICON.check+'</div>没有悬着的截止日期。<br>今天可以安心一点。</div>';
    }else{
      els.ddlList.innerHTML=
        ddlGroupHTML('overdue','已逾期',overdue)+
        ddlGroupHTML('today','今天',todayItems)+
        ddlGroupHTML('soon','48 小时内',soonItems)+
        ddlGroupHTML('later','之后',laterItems);
    }
    els.ddlFoot.textContent='共 '+open.length+' 个待截止';
    if(els.cleanupDdlBtn){
      els.cleanupDdlBtn.hidden=!tasks.some(function(task){return task.deadline&&task.deadline.slice(0,10)<=today;});
    }
  }

  function renderCalendar(){
    const y=calCursor.getFullYear(),m=calCursor.getMonth();
    els.calTitle.textContent=y+'年'+(m+1)+'月';
    const first=new Date(y,m,1);
    const firstMon=addDays(first,-((first.getDay()||7)-1));
    const today=todayKey();
    const cells=[];
    for(let i=0;i<42;i++){
      const d=addDays(firstMon,i);
      const key=toKey(d);
      const inMonth=d.getMonth()===m;
      const dayTasks=tasks.filter(t=>t.date===key);
      const hasDdl=tasks.some(t=>!t.done&&t.deadline&&t.deadline.slice(0,10)===key);
      cells.push('<button type="button" class="cal-day '+(inMonth?'':'out')+' '+(key===today?'today ':'')+(key===selectedDate?'selected ':'')+(dayTasks.length&&!hasDdl?'has-regular ':'')+'" data-date="'+key+'" aria-label="'+escapeHTML(mdLabel(d)+'，'+dayTasks.length+' 项日程')+'" aria-pressed="'+(key===selectedDate?'true':'false')+'">'+d.getDate()+(dayTasks.length?'<span class="cal-dot" aria-hidden="true"></span>':'')+'</button>');
    }
    els.calGrid.innerHTML=cells.join('');
  }

  function renderSampleBanner(){
    const hasDemo=tasks.some(t=>t.demo);
    els.sampleBanner.hidden=!hasDemo;
  }
