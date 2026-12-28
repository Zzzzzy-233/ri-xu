  /* ---------------- delight: focus timer, rhythm, reschedule, themes ---------------- */
  const FOCUS_TIMER_KEY = FOCUS_KEY + '.active';
  const THEME_COLORS = {paper:'#f3eee4',sage:'#edf1e8',dusk:'#f2e9ee'};
  let delightSettings = {theme:'paper',sound:false,swipe:true};
  let focusDialogTaskId = null;
  let selectedFocusMinutes = 25;
  let activeFocus = null;
  let focusTicker = null;
  let rescheduleTaskId = null;
  let delightBound = false;
  let rhythmTicker = null;
  let swipeGesture = null;
  let dragTaskId = null;

  function loadDelightSettings(){
    const raw = RIXU_STORAGE.readJSON(DELIGHT_KEY,{});
    const theme = ['paper','sage','dusk'].indexOf(raw && raw.theme) >= 0 ? raw.theme : 'paper';
    delightSettings = {theme:theme,sound:!!(raw && raw.sound),swipe:!(raw && raw.swipe===false)};
    return delightSettings;
  }
  function saveDelightSettings(){
    RIXU_STORAGE.writeJSON(DELIGHT_KEY,delightSettings);
  }
  function applyTheme(theme){
    const next = ['paper','sage','dusk'].indexOf(theme) >= 0 ? theme : 'paper';
    delightSettings.theme = next;
    document.body.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if(meta) meta.setAttribute('content',THEME_COLORS[next] || THEME_COLORS.paper);
    document.querySelectorAll('[data-theme-choice]').forEach(function(btn){
      const on = btn.dataset.themeChoice === next;
      btn.classList.toggle('is-active',on);
      btn.setAttribute('aria-pressed',on?'true':'false');
    });
  }
  function openAppearanceDialog(){
    if(els.exportDialog && els.exportDialog.open) els.exportDialog.close();
    applyTheme(delightSettings.theme);
    if(els.soundToggle) els.soundToggle.checked = !!delightSettings.sound;
    if(els.swipeToggle) els.swipeToggle.checked = delightSettings.swipe!==false;
    if(els.appearanceDialog && !els.appearanceDialog.open) els.appearanceDialog.showModal();
  }
  function playChime(kind){
    if(!delightSettings.sound) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return;
    try{
      const ctx = new Ctx();
      const now = ctx.currentTime + 0.02;
      const notes = kind === 'focus' ? [392,523.25,659.25] : kind === 'start' ? [440] : [523.25,659.25];
      notes.forEach(function(freq,index){
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const at = now + index * 0.13;
        gain.gain.setValueAtTime(0.0001,at);
        gain.gain.exponentialRampToValueAtTime(kind === 'start' ? 0.05 : 0.085,at + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001,at + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.36);
      });
      window.setTimeout(function(){try{ctx.close();}catch(e){}},900);
    }catch(e){}
  }
  function celebrate(kind){
    if(!els.spotlightLayer) return;
    const colors = kind === 'focus' ? ['#b55a3f','#d28c5e','#e8c17a','#7d9a7a','#f1ddd0'] : ['#c04b2e','#da7d58','#e9bf79','#f3d5c4'];
    const count = kind === 'focus' ? 20 : 14;
    for(let i=0;i<count;i++){
      const bit = document.createElement('i');
      bit.style.setProperty('--x',(Math.random()*100).toFixed(1)+'%');
      bit.style.setProperty('--dx',(Math.random()*180-90).toFixed(0)+'px');
      bit.style.setProperty('--dy',(Math.random()*180+40).toFixed(0)+'px');
      bit.style.setProperty('--rot',(Math.random()*360).toFixed(0)+'deg');
      bit.style.setProperty('--delay',(Math.random()*0.12).toFixed(2)+'s');
      bit.style.background = colors[i % colors.length];
      els.spotlightLayer.appendChild(bit);
      window.setTimeout(function(){bit.remove();},1500);
    }
  }
  function showStamp(text,sub){
    if(!els.spotlightLayer) return;
    const stamp = document.createElement('div');
    stamp.className = 'spotlight-stamp';
    stamp.innerHTML = '<b></b><span></span>';
    stamp.querySelector('b').textContent = text;
    stamp.querySelector('span').textContent = sub || '';
    els.spotlightLayer.appendChild(stamp);
    window.setTimeout(function(){stamp.remove();},1800);
  }

  function loadFocusSessions(){
    const seed = getStateSeed();
    const source = (seed && Array.isArray(seed.focusSessions) && seed.focusSessions.length)
      ? seed.focusSessions
      : RIXU_STORAGE.readJSON(FOCUS_KEY,[]);
    return (Array.isArray(source) ? source : []).map(normalizeFocusSession).filter(Boolean);
  }
  function saveFocusSessions(){
    RIXU_STORAGE.writeJSON(FOCUS_KEY,focusSessions);
    if(typeof scheduleAutoSync === 'function' && !applyingSync) scheduleAutoSync();
  }
  function formatClock(minutes){
    const m = Math.max(0,Math.round(minutes));
    return pad(Math.floor(m/60))+':'+pad(m%60);
  }
  function formatCountdown(ms){
    const total = Math.max(0,Math.ceil(Number(ms||0)/1000));
    return pad(Math.floor(total/60))+':'+pad(total%60);
  }
  function cssEscape(value){
    if(window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/["\\]/g,'\\$&');
  }

  function renderTodayRhythm(){
    if(!els.rhythmTrack) return;
    const dayKey = selectedDate;
    const isToday = dayKey === todayKey();
    const now = new Date();
    const nowMin = now.getHours()*60 + now.getMinutes();
    const items = [];
    if(typeof classesForDay === 'function'){
      classesForDay(dayKey).forEach(function(cls){
        const a = CLASS_TIMES[cls.startPeriod], b = CLASS_TIMES[cls.endPeriod];
        if(!a || !b) return;
        const start = toMinutes(a[0]), end = toMinutes(b[1]);
        const col = typeof courseColor === 'function' ? courseColor(cls.course) : {fg:'#5d5347',bg:'#eee6d8'};
        items.push({kind:'course',id:cls.course,start:start,end:end,title:cls.course,meta:(typeof classPeriodLabel === 'function' ? classPeriodLabel(cls) : '')+(cls.room?' · '+cls.room:''),fg:col.fg,bg:col.bg});
      });
    }
    tasks.filter(function(task){return task.date===dayKey && task.startTime;}).forEach(function(task){
      const start = toMinutes(task.startTime);
      const end = Math.max(start+10,taskEndMinutes(task));
      const cat = CATEGORIES[task.category] || CATEGORIES['其他'];
      items.push({kind:'task',id:task.id,start:start,end:end,title:task.title,meta:task.done?'已完成':(taskCourse(task)||task.category),done:!!task.done,fg:cat.color,bg:cat.bg});
    });
    items.sort(function(a,b){return a.start-b.start || a.end-b.end;});
    if(els.rhythmTitle) els.rhythmTitle.textContent = isToday ? '今天的节奏' : (mdLabel(parseKey(dayKey))+' 的节奏');
    if(!items.length){
      if(els.rhythmHint) els.rhythmHint.textContent = '还没有排时间的课程或日程';
      els.rhythmTrack.innerHTML = '<div class="rhythm-empty"><b>今天先留一点白</b><span>有具体时间的事会在这里排成一条线。想做点什么，也可以先记下来。</span><button type="button" class="text-btn" data-rhythm-add>记一件事</button></div>';
      return;
    }
    let nextMarked = false;
    const html = items.map(function(item){
      let state = '', extra = '';
      if(isToday){
        if(item.done){state='已完成';extra='is-done';}
        else if(nowMin >= item.start && nowMin <= item.end){state='正在进行';extra='is-now';}
        else if(nowMin > item.end){state='已过去';extra='is-past';}
        else if(!nextMarked){state='下一段';extra='is-next';nextMarked=true;}
      }else if(item.done){state='已完成';extra='is-done';}
      const tag = item.kind === 'course' ? 'data-rhythm-course="'+escapeHTML(item.id)+'"' : 'data-rhythm-task="'+escapeHTML(item.id)+'"';
      return '<button type="button" class="rhythm-item '+extra+'" '+tag+' style="--rhythm-fg:'+item.fg+';--rhythm-bg:'+item.bg+'">'+
        '<span class="rhythm-time"><b>'+formatClock(item.start)+'</b><small>'+formatClock(item.end)+'</small></span>'+
        '<span class="rhythm-dot" aria-hidden="true"></span>'+
        '<span class="rhythm-main"><b>'+escapeHTML(item.title)+'</b><small>'+escapeHTML(item.meta)+'</small></span>'+
        '<span class="rhythm-state">'+(item.kind==='course'?'课程':(state||(item.done?'已完成':'日程')))+(state&&item.kind==='course'?' · '+state:'')+'</span>'+
      '</button>';
    }).join('');
    els.rhythmTrack.innerHTML = html;
    if(els.rhythmHint){
      const next = items.find(function(item){return isToday && !item.done && item.start > nowMin;});
      els.rhythmHint.textContent = isToday
        ? (next ? '下一段 '+formatClock(next.start)+' · '+next.title : '今天的时间都在这了')
        : (items.length+' 段安排');
    }
  }

  function weekAchievementData(){
    const stats = reviewStatsFor(reviewWeekStart);
    const startKey = stats.startKey, endKey = stats.endKey;
    const focusWeek = focusSessions.filter(function(s){return s.date>=startKey && s.date<=endKey;});
    const focusMinutes = focusWeek.reduce(function(sum,s){return sum + Number(s.minutes||0);},0);
    let habitChecks = 0;
    stats.weekKeys.forEach(function(key){
      Object.keys(habitLogs || {}).forEach(function(habitId){
        const rec = habitLogs[habitId] && habitLogs[habitId][key];
        if(rec) habitChecks++;
      });
    });
    const hasReview = reviews.some(function(r){
      return r.weekStart===startKey && (String(r.wins||'').trim()||String(r.blockers||'').trim()||String(r.next||'').trim()||String(r.note||'').trim());
    });
    return {stats:stats,focusCount:focusWeek.length,focusMinutes:focusMinutes,habitChecks:habitChecks,hasReview:hasReview};
  }
  function renderAchievements(){
    if(!els.reviewAchievements) return;
    const data = weekAchievementData();
    const completed = data.stats.completedThisWeek.length;
    const cards = [
      {key:'start',icon:'✓',title:'开始收尾',note:completed>=1?'这一周已经完成了一件事。':'完成第一件事，就点亮它。',done:completed>=1,progress:Math.min(completed,1)+' / 1'},
      {key:'three',icon:'✦',title:'三件小事',note:completed>=3?'三件事，一件一件落下来了。':'再完成几件，就能凑齐三件。',done:completed>=3,progress:Math.min(completed,3)+' / 3'},
      {key:'focus',icon:'◷',title:'专注一会儿',note:data.focusCount?'一共专注了 '+data.focusMinutes+' 分钟。':'用专注计时陪自己做一小段。',done:data.focusCount>=1,progress:data.focusCount?data.focusCount+' 次':'0 次'},
      {key:'habit',icon:'♧',title:'习惯有迹',note:data.habitChecks>=3?'这周已经留下 '+data.habitChecks+' 次打卡。':'打几次卡，让坚持有个形状。',done:data.habitChecks>=3,progress:Math.min(data.habitChecks,3)+' / 3'},
      {key:'review',icon:'✎',title:'写下这一周',note:data.hasReview?'这一周已经被你认真看过了。':'写几句复盘，给这周收个尾。',done:data.hasReview,progress:data.hasReview?'已写下':'还没写'}
    ];
    const unlocked = cards.filter(function(c){return c.done;}).length;
    els.reviewAchievements.hidden = false;
    els.reviewAchievements.innerHTML =
      '<div class="achievements-head"><div><p class="section-label">SMALL WINS</p><h2>这一周，你做到的事</h2></div><span>已点亮 '+unlocked+' / '+cards.length+'</span></div>'+
      '<div class="achievement-grid">'+cards.map(function(card){
        return '<div class="achievement '+(card.done?'is-unlocked':'')+'">'+
          '<span class="achievement-stamp" aria-hidden="true">'+card.icon+'</span>'+
          '<div><b>'+card.title+'</b><p>'+card.note+'</p><small>'+card.progress+'</small></div>'+
        '</div>';
      }).join('')+'</div>';
  }

  function afterTaskToggled(task,wasDone,wasCompletedAt,next){
    if(!task || !task.done) return;
    const card = document.querySelector('.task[data-task-id="'+cssEscape(task.id)+'"]');
    if(card){
      card.classList.add('just-done');
      window.setTimeout(function(){if(card.isConnected) card.classList.remove('just-done');},900);
    }
    playChime('done');
    celebrate('done');
    const today=todayKey();
    const todayTasks=tasks.filter(function(t){return t.date===today;});
    const allDoneToday=task.date===today && todayTasks.length>0 && todayTasks.every(function(t){return t.done;});
    if(allDoneToday){
      celebrate('focus');
      showStamp('今天全部完成','可以安心收工了');
    }
    const message = allDoneToday
      ? '今天 '+todayTasks.length+' 件待办全部完成了，辛苦了。'
      : (next ? '下一次已排到 '+mdLabel(parseKey(next.date))+'。' : '「'+task.title+'」完成了，辛苦了。');
    showToast('完成一件',message,{icon:'check',duration:5200,action:'撤销',onAction:function(){
      undoTaskToggle(task.id,wasDone,wasCompletedAt,next);
    }});
  }
  function undoTaskToggle(taskId,wasDone,wasCompletedAt,next){
    if(next && next.id) tasks = tasks.filter(function(t){return t.id!==next.id;});
    const task = tasks.find(function(t){return t.id===taskId;});
    if(!task) return;
    task.done = !!wasDone;
    task.completedAt = task.done ? wasCompletedAt : null;
    task.updatedAt = Date.now();
    saveTasks();
    renderAll();
    showToast('已撤销','任务又回到待办列表。',{icon:'check'});
  }

  function openFocusDialog(taskId){
    const task = tasks.find(function(t){return t.id===taskId;}) || focusCandidateTasks()[0];
    if(!task) return;
    if(activeFocus){
      showToast('正在专注','先把当前这一段专注完成或结束，再开始下一段。',{icon:'clock'});
      return;
    }
    focusDialogTaskId = task.id;
    selectedFocusMinutes = 25;
    if(els.focusDialogTitle) els.focusDialogTitle.textContent = '专注一会儿';
    updateFocusDialogCopy();
    updateFocusDurationButtons();
    if(els.focusDialog && !els.focusDialog.open) els.focusDialog.showModal();
  }
  function updateFocusDialogCopy(){
    if(!els.focusDialogSub) return;
    const task = tasks.find(function(t){return t.id===focusDialogTaskId;});
    els.focusDialogSub.textContent = task
      ? '先只做「'+task.title+'」'+selectedFocusMinutes+' 分钟。'
      : '选一小段时间，先只做这一件事。';
  }
  function updateFocusDurationButtons(){
    document.querySelectorAll('[data-focus-minutes]').forEach(function(btn){
      const on = Number(btn.dataset.focusMinutes) === selectedFocusMinutes;
      btn.classList.toggle('is-active',on);
      btn.setAttribute('aria-checked',on?'true':'false');
    });
  }
  function saveActiveFocus(){
    if(activeFocus) RIXU_STORAGE.writeJSON(FOCUS_TIMER_KEY,activeFocus);
    else RIXU_STORAGE.removeItem(FOCUS_TIMER_KEY);
  }
  function startFocus(taskId,minutes){
    if(activeFocus) return;
    const task = tasks.find(function(t){return t.id===taskId;});
    if(!task) return;
    const mins = Math.max(1,Math.min(180,Number(minutes)||25));
    activeFocus = {
      taskId:task.id,
      taskTitle:task.title,
      course:taskCourse(task),
      minutes:mins,
      totalMs:mins*60000,
      remainingMs:mins*60000,
      elapsedMs:0,
      running:true,
      startedAt:Date.now(),
      lastTick:Date.now()
    };
    saveActiveFocus();
    if(els.focusDialog && els.focusDialog.open) els.focusDialog.close();
    if(els.focusTimerBar) els.focusTimerBar.hidden=false;
    updateFocusBar();
    focusTicker = window.setInterval(focusTick,500);
    playChime('start');
    showToast('专注开始',(mins+' 分钟，先只做「'+task.title+'」。'),{icon:'clock',duration:2800});
  }
  function updateFocusBar(){
    if(!els.focusTimerBar) return;
    if(!activeFocus){els.focusTimerBar.hidden=true;return;}
    const total = activeFocus.totalMs || 1;
    const p = Math.max(0,Math.min(100,Math.round((1-activeFocus.remainingMs/total)*100)));
    if(els.focusTimerRing) els.focusTimerRing.style.setProperty('--p',p);
    if(els.focusTimerTime) els.focusTimerTime.textContent = formatCountdown(activeFocus.remainingMs);
    if(els.focusTimerTitle) els.focusTimerTitle.textContent = activeFocus.taskTitle || '专注中';
    if(els.focusTimerSub) els.focusTimerSub.textContent = (activeFocus.paused ? '已暂停 · ' : '')+(activeFocus.course ? activeFocus.course+' · ' : '')+'还剩 '+(Math.ceil(activeFocus.remainingMs/60000))+' 分钟';
    if(els.focusPause) els.focusPause.textContent = activeFocus.paused ? '继续' : '暂停';
    els.focusTimerBar.hidden = false;
  }
  function focusTick(){
    if(!activeFocus) return;
    const now = Date.now();
    if(activeFocus.running && !activeFocus.paused){
      const delta = Math.max(0,now-activeFocus.lastTick);
      activeFocus.lastTick = now;
      activeFocus.elapsedMs += delta;
      activeFocus.remainingMs = Math.max(0,activeFocus.remainingMs-delta);
      if(activeFocus.remainingMs <= 0){
        finishFocus(true,false);
        return;
      }
    }
    updateFocusBar();
  }
  function clearFocusTimer(){
    if(focusTicker){window.clearInterval(focusTicker);focusTicker=null;}
    activeFocus=null;
    RIXU_STORAGE.removeItem(FOCUS_TIMER_KEY);
    if(els.focusTimerBar) els.focusTimerBar.hidden=true;
  }
  function finishFocus(auto,abandoned){
    if(!activeFocus) return;
    const current = activeFocus;
    const elapsed = Math.max(0,current.elapsedMs);
    const tooShort = !auto && elapsed < 15000;
    clearFocusTimer();
    if(abandoned){
      showToast('已放弃这段专注','没关系，下一次再开始。',{icon:'clock',duration:2600});
      return;
    }
    if(tooShort){
      showToast('这段太短了','没有记入专注记录，准备好再开始一段。',{icon:'clock',duration:2800});
      return;
    }
    const minutes = auto ? current.minutes : Math.max(1,Math.round(elapsed/60000));
    const endedAt = Date.now();
    const session = normalizeFocusSession({
      id:'focus-'+current.startedAt+'-'+Math.random().toString(36).slice(2,6),
      taskId:current.taskId,taskTitle:current.taskTitle,course:current.course,
      minutes:minutes,startedAt:current.startedAt,endedAt:endedAt,
      date:toKey(new Date(current.startedAt)),createdAt:current.startedAt,updatedAt:endedAt
    });
    if(session){
      focusSessions.unshift(session);
      saveFocusSessions();
    }
    renderAll();
    playChime('focus');
    celebrate('focus');
    showStamp('专注完成',minutes+' 分钟 · '+(current.taskTitle||'一小段'));
    const focusNotes = [
      '把刚才做到的地方写成一句话，下一次更容易接上。',
      '离开座位走两分钟，再决定要不要继续。',
      '已经往前推了一段，不用一次做完。',
      '明天可以先从最不想开始的那五分钟做起。'
    ];
    const note = focusNotes[Math.floor(Math.random()*focusNotes.length)];
    showToast('专注完成','把「'+(current.taskTitle||'这件事')+'」往前推了 '+minutes+' 分钟。'+note,{icon:'check',duration:4800});
  }
  function resumeActiveFocus(){
    const saved = RIXU_STORAGE.readJSON(FOCUS_TIMER_KEY,null);
    if(!saved || !saved.taskId || !(Number(saved.remainingMs)>0)) return;
    if(!tasks.some(function(t){return t.id===saved.taskId;})) return;
    activeFocus = {
      taskId:saved.taskId,taskTitle:String(saved.taskTitle||''),course:String(saved.course||''),
      minutes:Math.max(1,Number(saved.minutes)||25),totalMs:Math.max(1,Number(saved.totalMs)||25*60000),
      remainingMs:Math.max(0,Number(saved.remainingMs)||0),elapsedMs:Math.max(0,Number(saved.elapsedMs)||0),
      running:false,paused:true,startedAt:Number(saved.startedAt)||Date.now(),lastTick:Date.now()
    };
    if(els.focusTimerBar) els.focusTimerBar.hidden=false;
    updateFocusBar();
    focusTicker = window.setInterval(focusTick,500);
  }

  function taskRescheduleDuration(task){
    let dur = taskEstimateMinutes(task);
    if(task.startTime && task.endTime) dur = Math.max(15,taskEndMinutes(task)-toMinutes(task.startTime));
    return Math.max(15,Math.min(240,Math.round(dur/5)*5));
  }
  function rescheduleOptionsFor(task){
    const now = new Date();
    const today = todayKey();
    const nowMin = now.getHours()*60 + now.getMinutes();
    const dur = taskRescheduleDuration(task);
    const tomorrow = addDays(new Date(parseKey(today)),1);
    const dayAfter = addDays(new Date(parseKey(today)),2);
    let sat = new Date(parseKey(today));
    const add = (7 - (sat.getDay() || 7)) % 7;
    sat = addDays(sat,add || 7);
    const defs = [
      {key:'tonight',label:'今晚',date:today,start:Math.max(19*60,Math.ceil((nowMin+10)/5)*5),end:23*60},
      {key:'tomorrow',label:'明天',date:toKey(tomorrow),start:8*60,end:22*60},
      {key:'tomorrowNight',label:'明晚',date:toKey(tomorrow),start:19*60,end:2230},
      {key:'weekend',label:'周末',date:toKey(sat),start:9*60,end:21*60},
      {key:'after',label:'后天',date:toKey(dayAfter),start:9*60,end:22*60}
    ].filter(function(d){return d.end-d.start>=dur;});
    const rows = [];
    const seen = new Set();
    defs.forEach(function(def){
      if(def.start+dur>def.end) return;
      const slot = findPlanSlot(planBusyIntervals(def.date),def.start,def.end,dur);
      if(!slot) return;
      const endMs = new Date(def.date+'T'+formatClock(slot.end)+':00').getTime();
      const dlMs = task.deadline ? deadlineMs(task) : Infinity;
      if(isFinite(dlMs) && endMs > dlMs) return;
      const key = def.date+'|'+slot.start+'|'+slot.end;
      if(seen.has(key)) return;
      seen.add(key);
      rows.push({key:def.key,label:def.label,date:def.date,start:slot.start,end:slot.end});
    });
    return rows;
  }
  function openRescheduleDialog(taskId){
    const task = tasks.find(function(t){return t.id===taskId;});
    if(!task) return;
    rescheduleTaskId = task.id;
    const rows = rescheduleOptionsFor(task);
    if(els.rescheduleTitle) els.rescheduleTitle.textContent = '把「'+task.title+'」改到什么时候？';
    if(els.rescheduleOptions){
      els.rescheduleOptions.innerHTML = rows.length ? rows.map(function(row){
        const date = parseKey(row.date);
        const dayText = row.date===todayKey() ? '今天' : (row.label==='明天'||row.label==='明晚' ? row.label : (row.label==='周末' ? '周末' : mdLabel(date)));
        return '<button type="button" class="reschedule-option" data-resched-date="'+row.date+'" data-resched-start="'+row.start+'" data-resched-end="'+row.end+'">'+
          '<span class="ro-when"><b>'+escapeHTML(dayText)+'</b><strong>'+formatClock(row.start)+'–'+formatClock(row.end)+'</strong></span>'+
          '<span class="ro-sub">空档 · 已避开课程和已有日程</span>'+
          '<span class="ro-go">放这里</span>'+
        '</button>';
      }).join('') : '<p class="reschedule-empty">这几天暂时没有合适的空档。可以缩短预计耗时，或直接编辑时间。</p>';
    }
    if(els.rescheduleDialog && !els.rescheduleDialog.open) els.rescheduleDialog.showModal();
  }
  function applyTaskReschedule(dateKey,startMin,endMin){
    const task = tasks.find(function(t){return t.id===rescheduleTaskId;});
    if(!task) return;
    const old = {date:task.date,startTime:task.startTime,endTime:task.endTime,deadline:task.deadline,deadlineHistory:task.deadlineHistory ? task.deadlineHistory.slice() : []};
    const start = formatClock(startMin), end = formatClock(endMin);
    task.date = dateKey;
    task.startTime = start;
    task.endTime = end;
    const endMs = new Date(dateKey+'T'+end+':00').getTime();
    if(task.deadline && isFinite(deadlineMs(task)) && endMs > deadlineMs(task)){
      const from = task.deadline;
      const timePart = /T\d{2}:\d{2}/.test(from) ? from.slice(11,16) : '23:59';
      task.deadline = dateKey+'T'+timePart;
      task.deadlineHistory = (Array.isArray(task.deadlineHistory)?task.deadlineHistory:[]).concat([{from:from,to:task.deadline,at:Date.now()}]).slice(-20);
    }
    task.updatedAt = Date.now();
    saveTasks();
    if(els.rescheduleDialog && els.rescheduleDialog.open) els.rescheduleDialog.close();
    renderAll();
    showToast('已改期','「'+task.title+'」改到 '+mdLabel(parseKey(dateKey))+' '+start+'–'+end+'。',{icon:'check',duration:5200,action:'撤销',onAction:function(){
      const current = tasks.find(function(t){return t.id===task.id;});
      if(!current) return;
      Object.assign(current,old);
      current.updatedAt = Date.now();
      saveTasks();
      renderAll();
      showToast('已撤销','时间恢复为原来的安排。',{icon:'check'});
    }});
  }

  function moveTaskToDate(taskId,dateKey){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    const task = tasks.find(function(t){return t.id===taskId;});
    if(!task || task.done || task.date===dateKey) return;
    const old = {
      date:task.date,
      deadline:task.deadline,
      deadlineHistory:task.deadlineHistory ? task.deadlineHistory.slice() : []
    };
    const oldDate = task.date;
    task.date = dateKey;
    if(task.deadline){
      const deadlineDate = String(task.deadline).slice(0,10);
      if(deadlineDate===oldDate || dateKey>deadlineDate){
        const timePart = /T\d{2}:\d{2}/.test(String(task.deadline)) ? String(task.deadline).slice(11,16) : '23:59';
        const nextDeadline = dateKey+'T'+timePart;
        if(nextDeadline!==task.deadline){
          task.deadlineHistory = (Array.isArray(task.deadlineHistory)?task.deadlineHistory:[])
            .concat([{from:task.deadline,to:nextDeadline,at:Date.now()}]).slice(-20);
          task.deadline = nextDeadline;
        }
      }
    }
    task.updatedAt = Date.now();
    saveTasks();
    renderAll();
    showToast('已挪一天','「'+task.title+'」移到 '+mdLabel(parseKey(dateKey))+'。',{icon:'check',duration:5200,action:'撤销',onAction:function(){
      const current = tasks.find(function(t){return t.id===task.id;});
      if(!current) return;
      current.date = old.date;
      current.deadline = old.deadline;
      current.deadlineHistory = old.deadlineHistory;
      current.updatedAt = Date.now();
      saveTasks();
      renderAll();
      showToast('已撤销','任务回到原来的日期。',{icon:'check'});
    }});
  }

  function pickRandomFocus(){
    const candidates = focusCandidateTasks();
    if(!candidates.length){
      showToast('没有候选','今天没有可以抽的待办。',{icon:'alert'});
      return;
    }
    const task = candidates[Math.floor(Math.random()*candidates.length)];
    const card = document.querySelector('[data-focus-card="'+cssEscape(task.id)+'"]');
    if(card){
      card.classList.add('is-picked');
      window.setTimeout(function(){if(card.isConnected) card.classList.remove('is-picked');},1400);
      if(card.scrollIntoView) card.scrollIntoView({behavior:'smooth',block:'center'});
    }
    showStamp('就它了',task.title.slice(0,16));
    showToast('今天就先做','从焦点里抽到了「'+task.title+'」。不想做就再抽一次。',{icon:'alert',duration:4200});
  }

  function clearDropTargets(){
    document.querySelectorAll('.is-drop-target').forEach(function(cell){cell.classList.remove('is-drop-target');});
  }
  function bindDragAndSwipe(){
    document.addEventListener('dragstart',function(e){
      const taskEl = e.target.closest && e.target.closest('.task:not(.done)');
      if(!taskEl) return;
      dragTaskId = taskEl.dataset.taskId;
      taskEl.classList.add('is-dragging');
      if(e.dataTransfer){
        e.dataTransfer.effectAllowed = 'move';
        try{e.dataTransfer.setData('text/plain',dragTaskId);}catch(err){}
      }
    });
    document.addEventListener('dragover',function(e){
      if(!dragTaskId) return;
      const cell = e.target.closest && e.target.closest('.day-cell, .cal-day');
      if(!cell) return;
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      document.querySelectorAll('.is-drop-target').forEach(function(other){if(other!==cell) other.classList.remove('is-drop-target');});
      cell.classList.add('is-drop-target');
    });
    document.addEventListener('dragleave',function(e){
      const cell = e.target.closest && e.target.closest('.day-cell, .cal-day');
      if(!cell) return;
      if(!e.relatedTarget || !cell.contains(e.relatedTarget)) cell.classList.remove('is-drop-target');
    });
    document.addEventListener('drop',function(e){
      if(!dragTaskId) return;
      const cell = e.target.closest && e.target.closest('.day-cell, .cal-day');
      if(!cell) return;
      e.preventDefault();
      const id = dragTaskId;
      dragTaskId = null;
      clearDropTargets();
      document.querySelectorAll('.task.is-dragging').forEach(function(el){el.classList.remove('is-dragging');});
      moveTaskToDate(id,cell.dataset.date);
    });
    document.addEventListener('dragend',function(){
      dragTaskId = null;
      clearDropTargets();
      document.querySelectorAll('.task.is-dragging').forEach(function(el){el.classList.remove('is-dragging');});
    });
    document.addEventListener('touchstart',function(e){
      if(!delightSettings.swipe || e.touches.length!==1) return;
      const target = e.target;
      if(!target || !target.closest) return;
      if(target.closest('button, a, input, textarea, select, summary, label')) return;
      const taskEl = target.closest('.task:not(.done)');
      if(!taskEl) return;
      const touch = e.touches[0];
      swipeGesture = {taskEl:taskEl,taskId:taskEl.dataset.taskId,startX:touch.clientX,startY:touch.clientY,dx:0,active:false};
    },{passive:true});
    document.addEventListener('touchmove',function(e){
      if(!swipeGesture || !e.touches.length) return;
      const touch = e.touches[0];
      const dx = touch.clientX-swipeGesture.startX;
      const dy = touch.clientY-swipeGesture.startY;
      if(!swipeGesture.active){
        if(Math.abs(dx)>10 && Math.abs(dx)>Math.abs(dy)) swipeGesture.active = true;
        else if(Math.abs(dy)>12){swipeGesture = null;return;}
      }
      if(!swipeGesture.active) return;
      e.preventDefault();
      swipeGesture.dx = dx;
      swipeGesture.taskEl.classList.add('is-swiping');
      swipeGesture.taskEl.style.transform = 'translateX('+Math.max(-130,Math.min(130,dx))+'px)';
    },{passive:false});
    document.addEventListener('touchend',function(){
      if(!swipeGesture) return;
      const gesture = swipeGesture;
      swipeGesture = null;
      gesture.taskEl.classList.remove('is-swiping');
      gesture.taskEl.style.transform = '';
      if(!gesture.active) return;
      if(gesture.dx>64){
        const check = gesture.taskEl.querySelector('.task-check');
        if(check) check.click();
      }else if(gesture.dx<-64){
        openRescheduleDialog(gesture.taskId);
      }
    },{passive:true});
    document.addEventListener('touchcancel',function(){
      if(!swipeGesture) return;
      swipeGesture.taskEl.classList.remove('is-swiping');
      swipeGesture.taskEl.style.transform = '';
      swipeGesture = null;
    },{passive:true});
  }

  function bindDelightEvents(){
    if(els.appearanceBtn) els.appearanceBtn.addEventListener('click',openAppearanceDialog);
    if(els.appearanceBtnInline) els.appearanceBtnInline.addEventListener('click',openAppearanceDialog);
    if(els.appearanceForm) els.appearanceForm.addEventListener('submit',function(e){e.preventDefault();});
    if(els.appearanceClose) els.appearanceClose.addEventListener('click',function(){if(els.appearanceDialog&&els.appearanceDialog.open)els.appearanceDialog.close();});
    if(els.appearanceDone) els.appearanceDone.addEventListener('click',function(){if(els.appearanceDialog&&els.appearanceDialog.open)els.appearanceDialog.close();});
    if(els.themeChoices){
      els.themeChoices.addEventListener('click',function(e){
        const btn = e.target.closest('[data-theme-choice]');
        if(!btn) return;
        applyTheme(btn.dataset.themeChoice);
        saveDelightSettings();
      });
    }
    if(els.soundToggle){
      els.soundToggle.addEventListener('change',function(){
        delightSettings.sound = !!els.soundToggle.checked;
        saveDelightSettings();
        if(delightSettings.sound) playChime('done');
      });
    }
    if(els.swipeToggle){
      els.swipeToggle.addEventListener('change',function(){
        delightSettings.swipe = !!els.swipeToggle.checked;
        saveDelightSettings();
      });
    }
    if(els.focusRandomBtn) els.focusRandomBtn.addEventListener('click',pickRandomFocus);
    if(els.focusMinutes){
      els.focusMinutes.addEventListener('click',function(e){
        const btn = e.target.closest('[data-focus-minutes]');
        if(!btn) return;
        selectedFocusMinutes = Number(btn.dataset.focusMinutes) || 25;
        updateFocusDurationButtons();
        updateFocusDialogCopy();
      });
    }
    if(els.focusClose) els.focusClose.addEventListener('click',function(){if(els.focusDialog&&els.focusDialog.open)els.focusDialog.close();});
    if(els.focusCancel) els.focusCancel.addEventListener('click',function(){if(els.focusDialog&&els.focusDialog.open)els.focusDialog.close();});
    if(els.focusForm) els.focusForm.addEventListener('submit',function(e){
      e.preventDefault();
      if(focusDialogTaskId) startFocus(focusDialogTaskId,selectedFocusMinutes);
    });
    if(els.focusPause) els.focusPause.addEventListener('click',function(){
      if(!activeFocus) return;
      activeFocus.running = !activeFocus.running;
      activeFocus.paused = !activeFocus.running;
      activeFocus.lastTick = Date.now();
      saveActiveFocus();
      updateFocusBar();
    });
    if(els.focusDone) els.focusDone.addEventListener('click',function(){finishFocus(false,false);});
    if(els.focusStop) els.focusStop.addEventListener('click',function(){finishFocus(false,true);});
    if(els.rescheduleClose) els.rescheduleClose.addEventListener('click',function(){if(els.rescheduleDialog&&els.rescheduleDialog.open)els.rescheduleDialog.close();});
    if(els.rescheduleCancel) els.rescheduleCancel.addEventListener('click',function(){if(els.rescheduleDialog&&els.rescheduleDialog.open)els.rescheduleDialog.close();});
    if(els.rescheduleOptions){
      els.rescheduleOptions.addEventListener('click',function(e){
        const btn = e.target.closest('[data-resched-date]');
        if(!btn) return;
        applyTaskReschedule(btn.dataset.reschedDate,Number(btn.dataset.reschedStart),Number(btn.dataset.reschedEnd));
      });
    }
    document.addEventListener('click',function(e){
      if(e.target.closest('[data-action]')) return;
      const focusBtn = e.target.closest('[data-focus-task]');
      if(focusBtn){openFocusDialog(focusBtn.dataset.focusTask);return;}
      const addBtn = e.target.closest('[data-rhythm-add]');
      if(addBtn){openTaskModal();return;}
    });
    if(els.rhythmTrack){
      els.rhythmTrack.addEventListener('click',function(e){
        const taskBtn = e.target.closest('[data-rhythm-task]');
        if(taskBtn){focusTask(taskBtn.dataset.rhythmTask);return;}
        const courseBtn = e.target.closest('[data-rhythm-course]');
        if(courseBtn){openCourseHome(courseBtn.dataset.rhythmCourse);}
      });
    }
    bindDragAndSwipe();
  }
  function initDelight(){
    if(delightBound) return;
    delightBound = true;
    loadDelightSettings();
    applyTheme(delightSettings.theme);
    if(els.soundToggle) els.soundToggle.checked = !!delightSettings.sound;
    if(els.swipeToggle) els.swipeToggle.checked = delightSettings.swipe!==false;
    bindDelightEvents();
    renderTodayRhythm();
    resumeActiveFocus();
    if(!rhythmTicker){
      rhythmTicker = window.setInterval(function(){
        if(document.visibilityState==='visible'){
          if(currentView==='today') renderTodayRhythm();
          if(activeFocus) updateFocusBar();
        }
      },60000);
    }
  }
