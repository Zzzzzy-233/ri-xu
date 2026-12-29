  /* ---------------- rhythm: habits & weekly review ---------------- */
  const H_DAY_LABELS=['一','二','三','四','五','六','日'];
  const REVIEW_REMIND_HOUR=20;
  function isDateKey(value){return /^\d{4}-\d{2}-\d{2}$/.test(String(value||''));}
  function normalizeHabit(raw){
    if(!raw||typeof raw!=='object') return null;
    const name=String(raw.name||'').trim().slice(0,40);
    if(!name) return null;
    const f=(raw.freq&&typeof raw.freq==='object')?raw.freq:{};
    let type=['daily','weekdays','weekly'].includes(f.type)?f.type:'daily';
    let days=Array.isArray(f.days)?Array.from(new Set(f.days.map(Number).filter(function(d){return Number.isInteger(d)&&d>=1&&d<=7;}))).sort(function(a,b){return a-b;}):[];
    if(type==='weekdays'&&!days.length) type='daily';
    const times=Math.max(1,Math.min(7,parseInt(f.times,10)||3));
    const created=Number(raw.createdAt)||Date.now();
    const color=/^#[0-9a-f]{6}$/i.test(String(raw.color||''))?String(raw.color):HABIT_COLOR_PALETTE[0];
    return {
      id:String(raw.id||('h'+Date.now().toString(36)+Math.random().toString(36).slice(2,6))),
      name:name,
      color:color,
      freq:{type:type,days:type==='weekdays'?days:[],times:times},
      createdAt:created,
      updatedAt:Number(raw.updatedAt)||created
    };
  }
  function normalizeHabitLogs(raw){
    const out={};
    if(!raw||typeof raw!=='object') return out;
    if(Array.isArray(raw)){
      raw.forEach(function(item){
        if(!item||!item.habitId||!isDateKey(item.date)) return;
        out[item.habitId]=out[item.habitId]||{};
        out[item.habitId][item.date]=Number(item.at)||1;
      });
      return out;
    }
    Object.keys(raw).forEach(function(habitId){
      const src=raw[habitId];
      if(!src||typeof src!=='object') return;
      if(Array.isArray(src)){
        src.forEach(function(date){
          if(!isDateKey(date)) return;
          out[habitId]=out[habitId]||{};
          out[habitId][date]=1;
        });
        return;
      }
      Object.keys(src).forEach(function(date){
        if(!isDateKey(date)) return;
        const value=src[date];
        if(!value) return;
        out[habitId]=out[habitId]||{};
        out[habitId][date]=(typeof value==='number'&&value>0)?value:1;
      });
    });
    return out;
  }
  function normalizeReview(raw){
    if(!raw||typeof raw!=='object') return null;
    const weekStart=isDateKey(raw.weekStart)?raw.weekStart:'';
    if(!weekStart) return null;
    const out={
      id:String(raw.id||('rev-'+weekStart)),
      weekStart:weekStart,
      wins:String(raw.wins||'').slice(0,2000),
      blockers:String(raw.blockers||'').slice(0,2000),
      next:String(raw.next||'').slice(0,2000),
      note:String(raw.note||'').slice(0,2000),
      createdAt:Number(raw.createdAt)||Date.now(),
      updatedAt:Number(raw.updatedAt)||Number(raw.createdAt)||Date.now()
    };
    if(!out.wins.trim()&&!out.blockers.trim()&&!out.next.trim()&&!out.note.trim()) return null;
    return out;
  }
  function loadHabits(){
    try{
      const raw=RIXU_STORAGE.getItem(HABIT_KEY);
      if(raw!==null){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) return parsed.map(normalizeHabit).filter(Boolean);
      }
    }catch(e){}
    const seed=getStateSeed();
    if(seed) return seed.habits;
    return [];
  }
  function saveHabits(silent){
    try{
      RIXU_STORAGE.setItem(HABIT_KEY,JSON.stringify(habits));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }catch(e){
      if(!silent) showToast('无法保存习惯','浏览器可能禁用了本地存储，刷新后这份修改会丢失。',{icon:'alert'});
      return false;
    }
  }
  function loadHabitLogs(){
    try{
      const raw=RIXU_STORAGE.getItem(HABIT_LOG_KEY);
      if(raw!==null) return normalizeHabitLogs(JSON.parse(raw));
    }catch(e){}
    const seed=getStateSeed();
    if(seed) return seed.habitLogs;
    return {};
  }
  function saveHabitLogs(silent){
    try{
      RIXU_STORAGE.setItem(HABIT_LOG_KEY,JSON.stringify(habitLogs));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }catch(e){
      if(!silent) showToast('无法保存打卡','浏览器可能禁用了本地存储，刷新后这份打卡会丢失。',{icon:'alert'});
      return false;
    }
  }
  function loadReviews(){
    try{
      const raw=RIXU_STORAGE.getItem(REVIEW_KEY);
      if(raw!==null){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) return parsed.map(normalizeReview).filter(Boolean);
      }
    }catch(e){}
    const seed=getStateSeed();
    if(seed) return seed.reviews;
    return [];
  }
  function saveReviews(silent){
    try{
      RIXU_STORAGE.setItem(REVIEW_KEY,JSON.stringify(reviews));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }catch(e){
      if(!silent) showToast('无法保存复盘','浏览器可能禁用了本地存储，刷新后这份复盘会丢失。',{icon:'alert'});
      return false;
    }
  }
  function habitScheduledOn(habit,dateKey){
    if(!habit||!isDateKey(dateKey)) return false;
    if(habit.freq.type==='daily'||habit.freq.type==='weekly') return true;
    const wd=parseKey(dateKey).getDay()||7;
    return habit.freq.days.indexOf(wd)>=0;
  }
  function habitChecked(habitId,dateKey){
    return !!(habitLogs[habitId]&&habitLogs[habitId][dateKey]);
  }
  function habitWeekDates(weekStartDate){
    const out=[];
    for(let i=0;i<7;i++) out.push(toKey(addDays(weekStartDate,i)));
    return out;
  }
  function habitTargetCount(habit){
    if(habit.freq.type==='daily') return 7;
    if(habit.freq.type==='weekdays') return habit.freq.days.length||7;
    return Math.max(1,Number(habit.freq.times)||3);
  }
  function habitWeekCount(habitId,weekStartDate,habit){
    const h=habit||habits.find(function(item){return item.id===habitId;});
    const keys=habitWeekDates(weekStartDate);
    return keys.filter(function(key){
      if(h&&!habitScheduledOn(h,key)) return false;
      return habitChecked(habitId,key);
    }).length;
  }
  function habitStreak(habit){
    const today=todayKey();
    if(habit.freq.type==='weekly'){
      let cursor=startOfWeek(new Date());
      let n=0,guard=0;
      while(guard++<260){
        const count=habitWeekCount(habit.id,cursor,habit);
        if(count>=habitTargetCount(habit)){n++;cursor=addDays(cursor,-7);}
        else if(guard===1){cursor=addDays(cursor,-7);}
        else break;
      }
      return {n:n,unit:'周'};
    }
    let cursor=parseKey(today);
    if(!habitChecked(habit.id,today)) cursor=addDays(cursor,-1);
    let n=0,guard=0;
    while(guard++<3660){
      const key=toKey(cursor);
      if(habitScheduledOn(habit,key)){
        if(habitChecked(habit.id,key)){n++;cursor=addDays(cursor,-1);}
        else break;
      }else{
        cursor=addDays(cursor,-1);
      }
    }
    return {n:n,unit:'天'};
  }
  function habitFreqLabel(habit){
    if(habit.freq.type==='daily') return '每天';
    if(habit.freq.type==='weekly') return '每周 '+habit.freq.times+' 次';
    return '每周 '+habit.freq.days.map(function(d){return H_DAY_LABELS[d-1];}).join('、');
  }
  function habitProgressUnit(habit){return habit.freq.type==='weekly'?'次':'天';}
  function renderTodayHabits(){
    if(!els.todayHabits) return;
    const today=todayKey();
    const list=habits.filter(function(h){return habitScheduledOn(h,today);});
    if(!list.length){
      els.todayHabits.hidden=true;
      els.todayHabitList.innerHTML='';
      return;
    }
    els.todayHabits.hidden=false;
    els.todayHabitCount.textContent=list.length+' 项';
    els.todayHabitList.innerHTML=list.map(function(h){
      const done=habitChecked(h.id,today);
      const weekCount=habitWeekCount(h.id,startOfWeek(new Date()),h);
      const target=habitTargetCount(h);
      const streak=habitStreak(h);
      const meta=h.freq.type==='weekly'?('本周 '+weekCount+'/'+target):('连续 '+streak.n+streak.unit);
      return '<button type="button" class="today-habit-chip'+(done?' is-done':'')+'" data-habit-toggle="'+escapeHTML(h.id)+'" data-date="'+today+'" title="点击打卡 / 取消" style="--hcolor:'+escapeHTML(h.color)+'">'+
        '<span class="habit-check">'+(done?'✓':'')+'</span>'+
        '<span class="habit-chip-name">'+escapeHTML(h.name)+'</span>'+
        '<span class="habit-chip-meta">'+escapeHTML(meta)+'</span>'+
      '</button>';
    }).join('');
  }
  function renderHabits(){
    if(!els.habitGrid) return;
    const today=todayKey();
    const weekStartDate=startOfWeek(new Date());
    if(!habits.length){
      els.habitSummary.innerHTML='';
      els.habitGrid.innerHTML='<div class="rhythm-empty" style="grid-column:1/-1"><b>先从一个很小的习惯开始</b><p>比如每天背 20 个单词、每周运动 3 次、23:30 前放下手机。<br>不需要一次做完所有事，先把它记下来。</p><button type="button" class="btn btn-dark" data-habit-add>＋ 添加第一个习惯</button></div>';
      return;
    }
    const totalCheckins=habits.reduce(function(sum,h){return sum+habitWeekCount(h.id,weekStartDate,h);},0);
    const best=habits.reduce(function(acc,h){
      const s=habitStreak(h);
      return s.n>acc.n?{n:s.n,unit:s.unit,name:h.name}:acc;
    },{n:0,unit:'天',name:''});
    els.habitSummary.innerHTML=
      '<div class="rhythm-stat"><span>进行中</span><b>'+habits.length+'<small>个</small></b></div>'+
      '<div class="rhythm-stat"><span>本周打卡</span><b>'+totalCheckins+'<small>次</small></b></div>'+
      '<div class="rhythm-stat"><span>最长连续</span><b>'+best.n+'<small>'+(best.n?best.unit:'等待开始')+'</small></b></div>';
    els.habitGrid.innerHTML=habits.map(function(h){
      const done=habitChecked(h.id,today);
      const weekCount=habitWeekCount(h.id,weekStartDate,h);
      const target=habitTargetCount(h);
      const pct=Math.min(100,Math.round(weekCount/Math.max(1,target)*100));
      const streak=habitStreak(h);
      const todayScheduled=habitScheduledOn(h,today);
      const daysHTML=habitWeekDates(weekStartDate).map(function(key,index){
        const scheduled=habitScheduledOn(h,key);
        const checked=habitChecked(h.id,key);
        const isToday=key===today;
        const isFuture=key>today;
        const classes=['habit-dot',checked?'is-checked':'',isToday?'is-today':'',isFuture?'is-future':'',!scheduled?'is-off':''].filter(Boolean).join(' ');
        const canClick=scheduled&&!isFuture;
        return '<div class="habit-day"><small>'+H_DAY_LABELS[index]+'</small><button type="button" class="'+classes+'" data-habit-dot="'+escapeHTML(h.id)+'" data-date="'+key+'" '+(canClick?'':'disabled')+' aria-label="'+escapeHTML(h.name)+' '+key+(checked?' 已打卡':' 未打卡')+'">'+(checked?'✓':'')+'</button></div>';
      }).join('');
      const foot=weekCount>=target?'本周已达成':'还差 '+(target-weekCount)+' '+habitProgressUnit(h);
      const checkBtn=todayScheduled
        ? '<button type="button" class="btn btn-dark btn-sm habit-check-btn'+(done?' is-done':'')+'" data-habit-toggle="'+escapeHTML(h.id)+'" data-date="'+today+'">'+(done?'今日已打卡':'今天打卡')+'</button>'
        : '<span class="habit-foot-note">今天不安排</span>';
      return '<article class="habit-card" style="--hcolor:'+escapeHTML(h.color)+'">'+
        '<div class="habit-card-head">'+
          '<span class="habit-icon">'+escapeHTML(Array.from(h.name)[0]||'✦')+'</span>'+
          '<div class="habit-card-title"><h3>'+escapeHTML(h.name)+'</h3><div class="habit-freq">'+escapeHTML(habitFreqLabel(h))+'</div></div>'+
          '<div class="habit-actions">'+
            '<button type="button" class="habit-act" data-habit-edit="'+escapeHTML(h.id)+'" aria-label="编辑 '+escapeHTML(h.name)+'" title="编辑">'+ICON.edit+'</button>'+
            '<button type="button" class="habit-act" data-habit-delete="'+escapeHTML(h.id)+'" aria-label="删除 '+escapeHTML(h.name)+'" title="删除">'+ICON.trash+'</button>'+
          '</div>'+
        '</div>'+
        '<div class="habit-streak-row"><b>'+streak.n+'</b><span>'+(streak.unit==='周'?'周连续':'天连续')+'</span></div>'+
        '<div class="habit-progress-line"><span>本周进度</span><span>'+weekCount+'/'+target+' '+habitProgressUnit(h)+'</span></div>'+
        '<div class="habit-bar"><i style="width:'+pct+'%"></i></div>'+
        '<div class="habit-week">'+daysHTML+'</div>'+
        '<div class="habit-card-foot"><span class="habit-foot-note">'+escapeHTML(foot)+'</span>'+checkBtn+'</div>'+
      '</article>';
    }).join('');
  }
  function toggleHabit(habitId,dateKey){
    const habit=habits.find(function(h){return h.id===habitId;});
    if(!habit) return;
    const today=todayKey();
    const key=isDateKey(dateKey)?dateKey:today;
    if(key>today) return;
    if(!habitScheduledOn(habit,key)) return;
    const logs=habitLogs[habitId]||{};
    if(logs[key]){
      delete logs[key];
      if(Object.keys(logs).length) habitLogs[habitId]=logs;
      else delete habitLogs[habitId];
      markTombstone('habitLogs',habitId+'|'+key);
    }else{
      logs[key]=Date.now();
      habitLogs[habitId]=logs;
      clearTombstone('habitLogs',habitId+'|'+key);
    }
    saveHabitLogs();
    renderRhythm();
  }
  function renderHabitColors(){
    if(!els.habitColors) return;
    els.habitColors.innerHTML=HABIT_COLOR_PALETTE.map(function(color){
      const active=color.toLowerCase()===String(habitColorDraft).toLowerCase();
      return '<button type="button" class="habit-color'+(active?' is-active':'')+'" style="background:'+color+'" data-habit-color="'+color+'" aria-label="颜色 '+color+'" aria-pressed="'+active+'"></button>';
    }).join('');
  }
  function syncHabitFreqUI(){
    const checked=els.habitFreqTabs?els.habitFreqTabs.querySelector('input[name="habitFreq"]:checked'):null;
    const type=checked?checked.value:'daily';
    if(els.habitWeekdays) els.habitWeekdays.hidden=type!=='weekdays';
    if(els.habitWeekly) els.habitWeekly.hidden=type!=='weekly';
    if(els.habitFreqHint){
      els.habitFreqHint.textContent=type==='daily'
        ?'每天：周一到周日都可以打卡。'
        :type==='weekdays'
          ?'指定星期：只在选中的星期需要打卡，其他日子不计入连续。'
          :'每周 N 次：一周内任意 N 天打卡即可，完成 N 次就算这一周达标。';
    }
  }
  function showHabitError(message){
    if(!els.habitError) return;
    if(!message){els.habitError.hidden=true;els.habitError.textContent='';return;}
    els.habitError.hidden=false;
    els.habitError.textContent=message;
  }
  function openHabitModal(id){
    const habit=id?habits.find(function(h){return h.id===id;}):null;
    editingHabitId=habit?habit.id:null;
    els.habitModalTitle.textContent=habit?'编辑习惯':'新建习惯';
    els.habitName.value=habit?habit.name:'';
    habitColorDraft=habit?habit.color:HABIT_COLOR_PALETTE[0];
    renderHabitColors();
    const type=habit?habit.freq.type:'daily';
    els.habitFreqTabs.querySelectorAll('input[name="habitFreq"]').forEach(function(input){input.checked=input.value===type;});
    const days=habit&&type==='weekdays'?habit.freq.days:[1,2,3,4,5];
    els.habitDays.querySelectorAll('input[name="habitDay"]').forEach(function(input){input.checked=days.indexOf(Number(input.value))>=0;});
    els.habitTimes.value=habit?habit.freq.times:3;
    els.habitDelete.hidden=!habit;
    showHabitError('');
    syncHabitFreqUI();
    if(!els.habitDialog.open) els.habitDialog.showModal();
    window.setTimeout(function(){if(els.habitName) els.habitName.focus();},40);
  }
  function closeHabitModal(){
    if(els.habitDialog&&els.habitDialog.open) els.habitDialog.close();
    editingHabitId=null;
    showHabitError('');
  }
  function saveHabitFromForm(){
    const name=String(els.habitName.value||'').trim();
    if(!name){showHabitError('先给这个习惯起个名字吧。');els.habitName.focus();return;}
    const wasEdit=!!editingHabitId;
    const checked=els.habitFreqTabs.querySelector('input[name="habitFreq"]:checked');
    const type=checked?checked.value:'daily';
    let days=[];
    if(type==='weekdays'){
      els.habitDays.querySelectorAll('input[name="habitDay"]:checked').forEach(function(input){days.push(Number(input.value));});
      if(!days.length){showHabitError('至少选择一个需要打卡的星期。');return;}
      days.sort(function(a,b){return a-b;});
    }
    let times=Math.round(Number(els.habitTimes.value));
    if(type==='weekly'&&(!Number.isFinite(times)||times<1||times>7)){showHabitError('每周次数需要填 1 到 7 之间的整数。');els.habitTimes.focus();return;}
    if(type!=='weekly') times=3;
    const now=Date.now();
    if(editingHabitId){
      const habit=habits.find(function(h){return h.id===editingHabitId;});
      if(!habit){closeHabitModal();return;}
      habit.name=name.slice(0,40);
      habit.color=habitColorDraft;
      habit.freq={type:type,days:type==='weekdays'?days:[],times:times};
      habit.updatedAt=now;
      clearTombstone('habits',habit.id);
      saveHabits();
    }else{
      const habit=normalizeHabit({id:'h'+now.toString(36)+Math.random().toString(36).slice(2,6),name:name,color:habitColorDraft,freq:{type:type,days:days,times:times},createdAt:now,updatedAt:now});
      if(!habit){showHabitError('这个习惯没能保存，请再试一次。');return;}
      habits.unshift(habit);
      saveHabits();
    }
    renderRhythm();
    closeHabitModal();
    showToast(wasEdit?'习惯已更新':'习惯已添加','今天就可以点一下打卡，给它留个痕迹。',{icon:'check'});
  }
  function deleteHabit(id){
    const habit=habits.find(function(h){return h.id===id;});
    if(!habit) return;
    askConfirm({title:'删除这个习惯？',message:'<b>'+escapeHTML(habit.name)+'</b><br>它的打卡记录也会一起移除，且不会出现在周复盘里。',okText:'删除习惯',danger:true}).then(function(ok){
      if(!ok) return;
      const now=Date.now();
      habits=habits.filter(function(h){return h.id!==id;});
      const logs=habitLogs[id]||{};
      Object.keys(logs).forEach(function(date){markTombstone('habitLogs',id+'|'+date,now);});
      delete habitLogs[id];
      markTombstone('habits',id,now);
      saveHabits();
      saveHabitLogs();
      renderRhythm();
      closeHabitModal();
      showToast('习惯已删除','「'+habit.name+'」和它的打卡记录已移除。',{icon:'check'});
    });
  }
  function reviewHasText(review){
    return !!(review&&(String(review.wins||'').trim()||String(review.blockers||'').trim()||String(review.next||'').trim()||String(review.note||'').trim()));
  }
  function readReviewFields(){
    const form=document.getElementById('reviewForm');
    if(!form) return null;
    const out={};
    form.querySelectorAll('[data-review-field]').forEach(function(node){out[node.dataset.reviewField]=String(node.value||'');});
    return out;
  }
  function upsertReview(weekKey,fields){
    const index=reviews.findIndex(function(r){return r.weekStart===weekKey;});
    const fieldsOut={wins:String(fields.wins||''),blockers:String(fields.blockers||''),next:String(fields.next||''),note:String(fields.note||'')};
    const any=Object.keys(fieldsOut).some(function(k){return fieldsOut[k].trim();});
    const now=Date.now();
    if(!any){
      if(index>=0){
        const old=reviews[index];
        reviews.splice(index,1);
        markTombstone('reviews',old.id,now);
        saveReviews();
      }
      return null;
    }
    if(index>=0){
      const r=reviews[index];
      Object.assign(r,fieldsOut,{updatedAt:now});
      clearTombstone('reviews',r.id);
      saveReviews();
      return r;
    }
    const review=normalizeReview({id:'rev-'+weekKey,weekStart:weekKey,wins:fieldsOut.wins,blockers:fieldsOut.blockers,next:fieldsOut.next,note:fieldsOut.note,createdAt:now,updatedAt:now});
    if(review){reviews.push(review);saveReviews();}
    return review;
  }
  function saveReviewDraftNow(showMessage){
    if(reviewSaveTimer){window.clearTimeout(reviewSaveTimer);reviewSaveTimer=null;}
    const fields=readReviewFields();
    if(!fields) return;
    const weekKey=toKey(reviewWeekStart);
    const review=upsertReview(weekKey,fields);
    if(els.reviewSaveState){
      const time=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
      els.reviewSaveState.textContent=review?('已保存 '+time):'';
    }
    if(showMessage) showToast('复盘已保存','这一周的想法已经留在这里了。',{icon:'check'});
  }
  function scheduleReviewSave(){
    if(els.reviewSaveState) els.reviewSaveState.textContent='正在保存…';
    if(reviewSaveTimer) window.clearTimeout(reviewSaveTimer);
    reviewSaveTimer=window.setTimeout(function(){
      reviewSaveTimer=null;
      saveReviewDraftNow(false);
    },700);
  }
  function reviewStatsFor(weekStartDate){
    const start=startOfWeek(weekStartDate);
    const end=addDays(start,6);
    const startKey=toKey(start), endKey=toKey(end);
    const weekKeys=habitWeekDates(start);
    const taskStats=RIXU_CORE.reviewTaskStats({
      tasks:tasks,
      startKey:startKey,
      endKey:endKey,
      weekKeys:weekKeys,
      now:Date.now(),
      deadlineMs:deadlineMs,
      toKey:function(ms){return toKey(new Date(ms));}
    });
    const habitRows=habits.map(function(h){return {habit:h,count:habitWeekCount(h.id,start,h),target:habitTargetCount(h)};});
    return {start:start,end:end,startKey:startKey,endKey:endKey,weekKeys:weekKeys,due:taskStats.due,done:taskStats.done,overdue:taskStats.overdue,completedThisWeek:taskStats.completedThisWeek,rate:taskStats.rate,categories:taskStats.categories,habitRows:habitRows};
  }
  function reviewMarkdown(startKey,data,stats){
    const start=parseKey(startKey),end=addDays(start,6);
    const completed=stats.completedThisWeek.slice().sort(function(a,b){return (b.completedAt||0)-(a.completedAt||0);});
    const nextOpen=tasks.filter(function(t){return !t.done;}).sort(function(a,b){return (deadlineMs(a)||Infinity)-(deadlineMs(b)||Infinity);}).slice(0,3);
    const lines=['# 周复盘 · '+mdLabel(start)+' — '+mdLabel(end),'','- 本周截止：'+stats.due.length+' 项','- 已完成：'+stats.done.length+' 项','- 完成率：'+stats.rate+'%','- 逾期未完成：'+stats.overdue.length+' 项','- 自动小结：'+RIXU_CORE.reviewAutoSummary(stats,completed,nextOpen),''];
    lines.push('## 这一周，你做了什么（自动记录）');
    if(completed.length){
      completed.forEach(function(task){
        lines.push('- '+task.title+(task.course?'（'+task.course+'）':'')+' · 完成于 '+reviewCompletedLabel(task));
      });
    }else{
      lines.push('- 这一周还没有勾掉的任务');
    }
    lines.push('');
    lines.push('## 本周做成的事',data.wins.trim()||'（未填写）','');
    lines.push('## 这周卡在哪里',data.blockers.trim()||'（未填写）','');
    lines.push('## 下周最重要三件事',data.next.trim()||'（未填写）','');
    lines.push('## 给下周的一句话',data.note.trim()||'（未填写）','');
    if(stats.habitRows.length){
      lines.push('## 习惯');
      stats.habitRows.forEach(function(row){lines.push('- '+row.habit.name+'：'+row.count+'/'+row.target+' '+habitProgressUnit(row.habit));});
    }
    return lines.join('\n');
  }
  function reviewCompletedLabel(task){
    const date=new Date(task.completedAt);
    if(isNaN(date.getTime())) return '';
    return mdLabel(date)+' '+pad(date.getHours())+':'+pad(date.getMinutes());
  }
  function reviewAutoSummary(stats,completed,nextOpen){
    return RIXU_CORE.reviewAutoSummary(stats,completed,nextOpen);
  }
  function renderReview(){
    if(!els.reviewContent) return;
    const start=reviewWeekStart;
    const stats=reviewStatsFor(start);
    const currentKey=toKey(startOfWeek(new Date()));
    const isCurrent=stats.startKey===currentKey;
    const review=reviews.find(function(r){return r.weekStart===stats.startKey;});
    els.reviewSub.textContent=mdLabel(stats.start)+' — '+mdLabel(stats.end)+' · 每周日晚上，花三分钟把这一周收个尾。';
    if(els.reviewThis){els.reviewThis.disabled=isCurrent;}
    const today=new Date();
    const isSunday=today.getDay()===0;
    if(isCurrent&&isSunday){
      els.reviewReminder.hidden=false;
      els.reviewReminder.innerHTML=review&&reviewHasText(review)
        ?'<span>今天就是周日。本周复盘已经写好，可以再补充一点。</span>'
        :'<b>今天是周日</b><span>花三分钟把这一周收个尾。周日晚上 20:00 会提醒你，也可以现在就写。</span>';
    }else{
      els.reviewReminder.hidden=true;
    }
    const openTasks=stats.due.filter(function(t){return !t.done;}).sort(function(a,b){return (deadlineMs(a)||0)-(deadlineMs(b)||0);}).slice(0,6);
    const completed=stats.completedThisWeek.slice().sort(function(a,b){return (b.completedAt||0)-(a.completedAt||0);});
    const nextOpen=tasks.filter(function(t){return !t.done;}).sort(function(a,b){return (deadlineMs(a)||Infinity)-(deadlineMs(b)||Infinity);}).slice(0,3);
    const autoSummary=reviewAutoSummary(stats,completed,nextOpen);
    const didHTML=completed.length
      ?completed.slice(0,24).map(function(t){
        const when=t.completedAt?reviewCompletedLabel(t):'';
        return '<div class="review-did-row"><span class="review-did-mark" aria-hidden="true">✓</span><div class="review-did-main"><b>'+escapeHTML(t.title)+'</b><span>'+escapeHTML([t.course||t.category,when].filter(Boolean).join(' · '))+'</span></div><span class="review-did-time">'+escapeHTML(weekdayShort(new Date(t.completedAt)))+'</span></div>';
      }).join('')
      :'<p class="review-did-empty">这一周还没有勾掉的任务。做了别的事也算数，可以在下面记一句。</p>';
    const catMax=stats.categories.length?stats.categories[0].count:1;
    const categoryHTML=stats.categories.length
      ?stats.categories.map(function(row){return '<div class="review-bar-row"><span class="label">'+escapeHTML(row.name)+'</span><span class="review-bar"><i style="width:'+Math.round(row.count/catMax*100)+'%"></i></span><b>'+row.count+'</b></div>';}).join('')
      :'<p class="review-empty">这周没有截止的作业或考试。</p>';
    const openHTML=openTasks.length
      ?openTasks.map(function(t){return '<div class="review-task"><div class="review-task-main"><span class="review-task-title">'+escapeHTML(t.title)+'</span><span class="review-task-meta">'+escapeHTML([t.course||t.category,t.deadline?t.deadline.replace('T',' '):t.date].filter(Boolean).join(' · '))+'</span></div><button type="button" class="review-toggle" data-review-toggle="'+escapeHTML(t.id)+'">完成</button></div>';}).join('')
      :'<p class="review-empty">'+(stats.due.length?'这一周截止的事都完成了。':'这一周还没有截止的日程。')+'</p>';
    const habitsHTML=stats.habitRows.length
      ?stats.habitRows.map(function(row){return '<div class="review-habit-row"><b>'+escapeHTML(row.habit.name)+'</b><span>'+row.count+'/'+row.target+' '+habitProgressUnit(row.habit)+'</span></div>';}).join('')
      :'<p class="review-empty">还没有习惯。去「习惯」页添加一个吧。</p>';
    const history=reviews.slice().sort(function(a,b){return b.weekStart.localeCompare(a.weekStart);}).slice(0,12).map(function(r){
      const s=parseKey(r.weekStart),e=addDays(s,6);
      const excerpt=String(r.wins||r.note||r.next||r.blockers||'').replace(/\s+/g,' ').trim();
      return '<button type="button" class="review-history-item'+(r.weekStart===stats.startKey?' is-active':'')+'" data-review-week="'+r.weekStart+'"><b>'+mdLabel(s)+' — '+mdLabel(e)+'</b><span>'+escapeHTML(excerpt||'已保存')+'</span></button>';
    }).join('');
    els.reviewContent.innerHTML=
      '<div class="review-layout">'+
        '<div>'+
          '<div class="review-card">'+
            '<div class="review-card-head"><div><p class="section-label">THIS WEEK</p><h2>这一周，过得怎么样？</h2><p>数字是参考，不是评判。</p></div></div>'+
            '<div class="review-stats">'+
              '<div class="review-stat"><span>本周截止</span><b>'+stats.due.length+'<small>项</small></b></div>'+
              '<div class="review-stat"><span>已完成</span><b>'+stats.done.length+'<small>项</small></b></div>'+
              '<div class="review-stat"><span>逾期</span><b>'+stats.overdue.length+'<small>项</small></b></div>'+
              '<div class="review-stat"><span>完成率</span><b>'+stats.rate+'<small>%</small></b></div>'+
            '</div>'+
            '<div class="review-auto-summary"><span class="review-auto-kicker">自动小结</span><p>'+escapeHTML(autoSummary)+'</p></div>'+
            '<div class="review-section-title"><span>这一周，你做了什么</span><span class="review-auto-count">自动记录 · '+completed.length+' 件</span></div><div class="review-did">'+didHTML+'</div>'+
            '<div class="review-section-title"><span>按课程 / 分类</span></div>'+categoryHTML+
            '<div class="review-section-title"><span>还没收尾</span></div>'+openHTML+
            '<div class="review-section-title"><span>本周习惯</span></div>'+habitsHTML+
          '</div>'+
          '<div class="review-card">'+
            '<div class="review-card-head"><div><p class="section-label">JOURNAL</p><h2>给这一周留几句话</h2><p>不用写得漂亮，像跟自己说话一样就行。</p></div></div>'+
            '<form id="reviewForm" class="review-form" novalidate>'+
              '<div class="review-field"><label for="reviewWins">本周做成的事 <small>哪怕只是读完一章</small></label><textarea id="reviewWins" data-review-field="wins" maxlength="2000" placeholder="最想留下的一个小进步…">'+escapeHTML(review?review.wins:'')+'</textarea></div>'+
              '<div class="review-field"><label for="reviewBlockers">这周卡在哪里 <small>不怪自己，只找原因</small></label><textarea id="reviewBlockers" data-review-field="blockers" maxlength="2000" placeholder="哪件事一直拖着？为什么？…">'+escapeHTML(review?review.blockers:'')+'</textarea></div>'+
              '<div class="review-field"><label for="reviewNext">下周最重要三件事 <small>只写三件</small></label><textarea id="reviewNext" data-review-field="next" maxlength="2000" placeholder="1. …&#10;2. …&#10;3. …">'+escapeHTML(review?review.next:'')+'</textarea></div>'+
              '<div class="review-field"><label for="reviewNote">给下周的一句话 <small>温柔一点</small></label><textarea id="reviewNote" data-review-field="note" maxlength="2000" placeholder="下周的我，你好…">'+escapeHTML(review?review.note:'')+'</textarea></div>'+
              '<div class="review-actions"><button type="submit" class="btn btn-dark">保存复盘</button><button type="button" class="btn btn-outline" data-review-copy>复制周报</button><span class="review-save-state" id="reviewSaveState">'+(review?'已保存': '自动保存')+'</span></div>'+
            '</form>'+
          '</div>'+
        '</div>'+
        '<aside>'+
          '<div class="review-card">'+
            '<div class="review-card-head"><div><p class="section-label">ARCHIVE</p><h2>周复盘档案</h2><p>写过的每一周都会留在这里。</p></div></div>'+
            '<div class="review-history">'+(history||'<p class="review-empty">写完第一份复盘后，它会出现在这里。</p>')+'</div>'+
            '<p class="review-tip">周日晚上 20:00 会提醒你一次；提醒只在本机记录，不会重复打扰。下周最重要的三件事，可以顺手放进「今日」。</p>'+
          '</div>'+
          '<div class="review-card">'+
            '<div class="review-card-head"><div><p class="section-label">TIP</p><h2>三分钟就够</h2><p>不用复盘得很完整。</p></div></div>'+
            '<p class="review-empty">做成了什么 → 卡在哪里 → 下周最重要三件事。<br>先写下第一个字，剩下的会慢慢出来。</p>'+
          '</div>'+
        '</aside>'+
      '</div>';
  }
  function renderRhythm(){
    renderTodayHabits();
    renderTodayRhythm();
    if(currentView==='habits') renderHabits();
    if(currentView==='review'){
      renderReview();
      renderAchievements();
    }
  }
  let viewEnterTimer = null;
  function setView(view){
    if(['today','calendar','schedule','review','habits'].indexOf(view)<0) view='today';
    if(currentView==='review'&&view!=='review') saveReviewDraftNow(false);
    const previousView=currentView;
    const viewOrder={today:0,calendar:1,schedule:2,review:3,habits:4};
    currentView=view;
    document.body.dataset.view=view;
    if(els.todayView) els.todayView.hidden=view!=='today';
    if(els.calendarView) els.calendarView.hidden=view!=='calendar';
    if(els.scheduleView) els.scheduleView.hidden=view!=='schedule';
    if(els.reviewView) els.reviewView.hidden=view!=='review';
    if(els.habitsView) els.habitsView.hidden=view!=='habits';
    const panels={today:els.todayView,calendar:els.calendarView,schedule:els.scheduleView,review:els.reviewView,habits:els.habitsView};
    Object.keys(panels).forEach(function(name){
      const panel=panels[name];
      if(panel) panel.classList.remove('view-enter','view-enter-back');
    });
    const activePanel=panels[view];
    if(activePanel&&previousView!==view){
      void activePanel.offsetWidth;
      activePanel.classList.add(viewOrder[view]<viewOrder[previousView]?'view-enter-back':'view-enter');
      window.clearTimeout(viewEnterTimer);
      viewEnterTimer=window.setTimeout(function(){
        activePanel.classList.remove('view-enter','view-enter-back');
      },560);
    }
    document.querySelectorAll('.view-tab,.bottom-tab').forEach(function(btn){
      const active=btn.dataset.view===view;
      btn.classList.toggle('is-active',active);
      if(active) btn.setAttribute('aria-current','page'); else btn.removeAttribute('aria-current');
    });
    renderRhythm();
    renderSchedule();
    if(typeof renderCalendarPage==='function') renderCalendarPage();
    window.scrollTo(0,0);
  }
  function changeReviewWeek(delta){
    saveReviewDraftNow(false);
    reviewWeekStart=addDays(reviewWeekStart,delta*7);
    renderReview();
  }
  function goReviewThisWeek(){
    saveReviewDraftNow(false);
    reviewWeekStart=startOfWeek(new Date());
    renderReview();
  }
  function maybeReviewReminder(){
    const now=new Date();
    if(now.getDay()!==0||now.getHours()<REVIEW_REMIND_HOUR) return;
    const weekKey=toKey(startOfWeek(now));
    if(reviews.some(function(r){return r.weekStart===weekKey&&reviewHasText(r);})) return;
    let reminded='';
    try{reminded=RIXU_STORAGE.getItem(REVIEW_REMIND_KEY)||'';}catch(e){}
    if(reminded===weekKey) return;
    try{RIXU_STORAGE.setItem(REVIEW_REMIND_KEY,weekKey);}catch(e){}
    showToast('周日复盘时间','花三分钟回顾这一周：做成了什么、卡在哪里、下周最重要的是什么。',{icon:'clock',duration:6500});
    showSystemNotification('日序 · 周日复盘','花三分钟把这一周收个尾。','rixu-review');
  }
  function startReviewReminder(){
    maybeReviewReminder();
    if(reviewRemindTimer) window.clearInterval(reviewRemindTimer);
    reviewRemindTimer=window.setInterval(maybeReviewReminder,60000);
  }
  function copyText(text){
    if(navigator.clipboard&&window.isSecureContext){
      return navigator.clipboard.writeText(text).then(function(){return true;}).catch(function(){return fallbackCopy(text);});
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text){
    try{
      const ta=document.createElement('textarea');
      ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.top='-1000px';ta.style.opacity='0';
      document.body.appendChild(ta);ta.select();
      const ok=document.execCommand('copy');
      ta.remove();
      return ok;
    }catch(e){return false;}
  }
