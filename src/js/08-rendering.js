  /* ---------------- rendering ---------------- */
  function renderAll(){
    renderTopbar();
    renderHero();
    renderFocusBoard();
    renderExamBoard();
    renderWeek();
    renderCourseFilter();
    renderDay();
    renderDdl();
    renderCalendar();
    renderSampleBanner();
    renderMemos();
    renderRhythm();
    renderTodayClasses();
    renderSchedule();
    renderCalendarPage();
    if (typeof nativeSyncSoon === 'function') nativeSyncSoon();
  }

  function renderTopbar(){
    const now=new Date();
    els.topbarDate.textContent=now.getFullYear()+'.'+pad(now.getMonth()+1)+'.'+pad(now.getDate())+' · '+weekdayShort(now);
    if(EXPORTED){
      els.brandSub.textContent='PHONE EDITION';
      const stamp=EXPORT_STAMP?new Date(EXPORT_STAMP):new Date();
      els.footerRight.textContent='手机版 · '+(isNaN(stamp.getTime())?'':mdLabel(stamp)+' 导出');
    }else{
      els.footerRight.textContent='慢慢来，比较快。';
    }
    updateNotifyButton();
  }

  function renderHero(){
    const d=parseKey(selectedDate);
    const t=todayKey();
    els.heroMonth.textContent=MONTHS_EN[d.getMonth()];
    els.heroYear.textContent=String(d.getFullYear());
    els.heroDay.textContent=String(d.getDate());
    els.heroWeekday.textContent=WEEKDAYS_LONG[d.getDay()];
    els.heroWeekno.textContent='第 '+isoWeek(d)+' 周';
    els.heroEyebrow.textContent=greeting()+' · '+(selectedDate===t?'TODAY':relativeDay(selectedDate).toUpperCase());
    if(selectedDate===t){
      els.heroTitle.innerHTML='今天也，<em>一件件来。</em>';
    }else if(selectedDate===toKey(addDays(new Date(),1))){
      els.heroTitle.innerHTML='明天的事，<em>提前看见。</em>';
    }else if(selectedDate< t){
      els.heroTitle.innerHTML='回看这一天，<em>也算数。</em>';
    }else{
      els.heroTitle.innerHTML='把这一天，<em>安排好。</em>';
    }
    const dayTasks=getDayTasks(selectedDate);
    const open=dayTasks.filter(t=>!t.done).length;
    const done=dayTasks.filter(t=>t.done).length;
    const ddlSoon=tasks.filter(t=>!t.done&&t.deadline).map(t=>deadlineMs(t)).filter(Boolean).filter(ms=>ms>Date.now()&&ms-Date.now()<=72*3600000).length;
    els.statOpen.innerHTML=open+'<small>件</small>';
    els.statDdl.innerHTML=ddlSoon+'<small>个</small>';
    const pct=dayTasks.length?Math.round(done/dayTasks.length*100):0;
    els.progressOrb.style.setProperty('--p',pct);
    els.progressOrb.setAttribute('aria-label','当日完成进度 '+pct+'%');
    els.progressText.textContent=done+'/'+dayTasks.length;
    let nearest=null;
    tasks.forEach(function(task){
      if(task.done||!task.deadline) return;
      const ms=deadlineMs(task);
      if(ms&&ms>Date.now()&&(nearest===null||ms<nearest)) nearest=ms;
    });
    if(dayTasks.length===0){
      els.heroSub.innerHTML='这一天还没有安排。留白也很好，或者<strong>加一件小事</strong>。';
    }else{
      const words=[];
      if(open>0) words.push('还有 <strong>'+open+' 件</strong>待办');
      else words.push('今天的安排<strong>已经全部完成</strong>');
      if(open>0&&done>0) words.push('已完成 '+done+' 件');
      if(nearest) words.push('最近一个 DDL 在 <strong>'+escapeHTML(deadlineAbsoluteFromMs(nearest))+'</strong>');
      els.heroSub.innerHTML=words.join(' · ')+'。';
    }
    renderFocus();
  }
  function taskEndMinutes(task){
    if(!task.startTime) return 24*60;
    if(task.endTime) return Math.max(toMinutes(task.startTime),toMinutes(task.endTime));
    return Math.min(24*60,toMinutes(task.startTime)+60);
  }
  function renderFocus(){
    if(selectedDate!==todayKey()){
      focusTaskId=null;
      els.focusStrip.hidden=true;
      return;
    }
    els.focusStrip.hidden=false;
    const now=new Date();
    const nowMin=now.getHours()*60+now.getMinutes();
    const dayTasks=getDayTasks(todayKey());
    const open=dayTasks.filter(t=>!t.done);
    const current=open.filter(function(t){
      return t.startTime&&toMinutes(t.startTime)<=nowMin&&taskEndMinutes(t)>nowMin;
    }).sort((a,b)=>toMinutes(a.startTime)-toMinutes(b.startTime))[0];
    const next=open.filter(t=>t.startTime&&toMinutes(t.startTime)>nowMin).sort((a,b)=>toMinutes(a.startTime)-toMinutes(b.startTime))[0];
    let label='留白',html='今天没有安排，留一点空白给自己。',btn='＋ 添加';
    focusTaskId=null;
    if(current){
      focusTaskId=current.id;
      label='现在';btn='查看';
      html='<b>'+escapeHTML(current.title)+'</b> · '+escapeHTML(current.startTime)+(current.endTime?'–'+escapeHTML(current.endTime):'')+'，正在进行';
    }else if(next){
      focusTaskId=next.id;
      label='下一件';btn='查看';
      html='<b>'+escapeHTML(next.title)+'</b> · '+escapeHTML(next.startTime)+(next.endTime?'–'+escapeHTML(next.endTime):'')+'，还有 '+durationLabel(toMinutes(next.startTime)*60000-nowMin*60000);
    }else if(open.length){
      const due=open.filter(t=>t.deadline).sort((a,b)=>deadlineMs(a)-deadlineMs(b))[0];
      focusTaskId=(due||open[0]).id;
      label='待办';btn='查看';
      if(due){
        html='还有 <b>'+open.length+' 项</b>待办 · 最近 DDL <b>'+escapeHTML(relativeDeadlineLabel(deadlineMs(due)))+'</b>';
      }else{
        html='还有 <b>'+open.length+' 项</b>待办没有勾掉';
      }
    }else if(dayTasks.length){
      label='完成';btn='';
      html='今天的安排都完成了，辛苦了。';
    }
    els.focusLabel.textContent=label;
    els.focusText.innerHTML=html;
    els.focusBtn.textContent=btn;
    els.focusBtn.hidden=!btn;
  }
