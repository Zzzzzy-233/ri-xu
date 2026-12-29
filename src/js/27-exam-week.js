  /* ---------------- exam week ---------------- */
  function examNormText(value){
    return String(value||'')
      .replace(/（[^）]*）/g,'')
      .replace(/\([^)]*\)/g,'')
      .replace(/[\s_\-·:：]/g,'')
      .toLowerCase();
  }
  function examParseDetails(task){
    const raw=String(task&&task.note||'');
    const info={code:'',room:'',seat:''};
    let m=/课程代码[:：]\s*([^·]+)/.exec(raw);
    if(m) info.code=m[1].trim();
    m=/地点[:：]\s*([^·]+)/.exec(raw);
    if(m) info.room=m[1].trim();
    m=/座位号[:：]\s*([^·]+)/.exec(raw);
    if(m) info.seat=m[1].trim();
    return info;
  }
  function examCourseName(task){
    if(!task) return '';
    if(task.course) return task.course;
    if(task.category!=='考试') return '';
    const title=examNormText(task.title);
    if(!title) return '';
    const names=[];
    (classSchedule||[]).forEach(function(c){
      if(c&&c.course&&names.indexOf(c.course)<0) names.push(c.course);
    });
    let best='';
    names.forEach(function(name){
      const base=examNormText(name);
      if(base&&title.indexOf(base)>=0&&base.length>examNormText(best).length) best=name;
    });
    return best;
  }
  function examCourseMatches(a,b){
    const x=examNormText(a), y=examNormText(b);
    if(!x||!y) return false;
    return x===y||x.indexOf(y)>=0||y.indexOf(x)>=0;
  }
  function examDateTimeLabel(task){
    const d=parseKey(task.date);
    return mdLabel(d)+' '+weekdayShort(d)+(task.startTime?' '+task.startTime+(task.endTime?'–'+task.endTime:''):'');
  }
  function examMetaLine(task){
    const info=examParseDetails(task);
    return [examDateTimeLabel(task),info.room,info.seat?'座位 '+info.seat:'',info.code?'课程代码 '+info.code:''].filter(Boolean).join(' · ');
  }
  function upcomingExams(){
    const today=todayKey();
    const base=startOfDay(new Date());
    const hasReal=tasks.some(function(t){return t&&!t.demo;});
    return tasks.filter(function(t){
      return t&&t.category==='考试'&&!t.done&&t.date&&t.date>=today&&(!hasReal||!t.demo);
    }).map(function(t){
      const d=parseKey(t.date);
      const info=examParseDetails(t);
      return {
        id:t.id,task:t,title:t.title,date:t.date,startTime:t.startTime||'',endTime:t.endTime||'',
        course:examCourseName(t)||t.course||'',code:info.code,room:info.room,seat:info.seat,
        days:Math.max(0,Math.round((d-base)/86400000)),
        sortMs:d+(toMinutes(t.startTime||'00:00')*60000)
      };
    }).sort(function(a,b){
      if(a.sortMs!==b.sortMs) return a.sortMs-b.sortMs;
      return String(a.title).localeCompare(String(b.title));
    });
  }
  function examCountdownLabel(days){
    if(days<=0) return '今天';
    if(days===1) return '明天';
    return days+' 天后';
  }
  function examBoardExams(){
    const all=upcomingExams();
    if(!all.length) return [];
    if(all[0].days>21) return [];
    return all;
  }
  function examCardHTML(exam){
    const d=parseKey(exam.date);
    const info=[];
    if(exam.startTime) info.push(exam.startTime+(exam.endTime?'–'+exam.endTime:''));
    if(exam.room) info.push(exam.room);
    if(exam.seat) info.push('座位 '+exam.seat);
    return '<button type="button" class="exam-card" data-exam-card="'+escapeHTML(exam.id)+'">'+
      '<span class="exam-card-date"><em>'+String(d.getMonth()+1).padStart(2,'0')+'月</em><strong>'+String(d.getDate()).padStart(2,'0')+'</strong><small>'+weekdayShort(d)+'</small></span>'+
      '<span class="exam-card-main"><span class="exam-countdown'+(exam.days<=3?' is-near':'')+'">'+examCountdownLabel(exam.days)+'</span>'+
      '<b>'+escapeHTML(exam.title)+'</b><small>'+escapeHTML(info.join(' · ')||'考试安排')+'</small>'+(exam.course?'<em>'+escapeHTML(exam.course)+'</em>':'')+'</span>'+
    '</button>';
  }
  function renderExamBoard(){
    if(!els.examBoard||!els.examList) return;
    const exams=examBoardExams();
    if(!exams.length){ els.examBoard.hidden=true; return; }
    els.examBoard.hidden=false;
    const first=exams[0];
    if(els.examCount) els.examCount.textContent=exams.length+' 场';
    if(els.examHint){
      els.examHint.textContent=(first.days===0?'今天有考试，先看时间和地点。':'距离第一场 '+first.days+' 天，按考试时间排序。')+(exams.length>3?' 点右侧查看全部 '+exams.length+' 场。':'');
    }
    els.examList.innerHTML=exams.slice(0,3).map(examCardHTML).join('');
    if(els.examPlanBtn) els.examPlanBtn.textContent='考试安排与复习建议';
  }
  function reviewTaskId(examId){ return 'exam-review-'+examId; }
  function examReviewTaskFor(exam){
    const id=reviewTaskId(exam.id);
    return tasks.find(function(t){return t.id===id;})||null;
  }
  function examReviewSlots(exam,extraBusy){
    const examDate=parseKey(exam.date);
    const start=new Date(examDate);
    start.setDate(start.getDate()-3);
    start.setHours(8,0,0,0);
    const now=new Date(Math.max(Date.now(),start.getTime()));
    const reserved=extraBusy||{};
    const virtualTask={
      id:'__exam_review__',title:exam.title,date:toKey(now),startTime:'',endTime:'',
      deadline:exam.date+'T'+(exam.startTime||'23:59'),category:'作业',priority:3,estimateMinutes:90,done:false
    };
    try{
      return RIXU_CORE.suggestPlanSlots(virtualTask,{
        now:now,nowMs:now.getTime(),todayKey:toKey(now),estimateMinutes:function(t){return Number(t.estimateMinutes)||90;},
        deadlineMs:deadlineMs,toKey:toKey,addDays:addDays,
        getBusy:function(dateKey){
          return mergePlanIntervals(planBusyIntervals(dateKey).concat(reserved[dateKey]||[]));
        },
        getDayLabel:planDayLabel
      }).slice(0,2);
    }catch(e){ return []; }
  }
  function examReviewHTML(exam,slots){
    const existing=examReviewTaskFor(exam);
    if(existing){
      if(existing.done){
        return '<div class="exam-review-done">复习已完成：<b>'+escapeHTML(mdLabel(parseKey(existing.date))+' '+(existing.startTime||'')+(existing.endTime?'–'+existing.endTime:''))+'</b></div>';
      }
      return '<div class="exam-review-done">复习已安排：<b>'+escapeHTML(mdLabel(parseKey(existing.date))+' '+existing.startTime+'–'+existing.endTime)+'</b>'+
        '<button type="button" class="btn btn-ghost btn-sm" data-exam-review-open="'+escapeHTML(existing.id)+'">查看复习任务</button></div>';
    }
    const suggestions=slots||[];
    if(!suggestions.length) return '<div class="exam-no-slot">考试前没有找到 90 分钟空档，可以缩短预计耗时，或手动安排。</div>';
    return '<div class="exam-review-list"><span class="exam-review-label">复习建议 · 90 分钟</span>'+suggestions.map(function(slot){
      return '<button type="button" class="btn btn-outline btn-sm" data-exam-review="'+escapeHTML(exam.id)+'" data-exam-date="'+escapeHTML(slot.date)+'" data-exam-start="'+slot.start+'" data-exam-end="'+slot.end+'">放进去 · '+escapeHTML(slot.dayLabel+' '+planClock(slot.start)+'–'+planClock(slot.end))+'</button>';
    }).join('')+'</div>';
  }
  function examScheduleHTML(exam,slots){
    return '<div class="exam-plan'+(exam.focus?' is-focused':'')+'" data-exam-plan="'+escapeHTML(exam.id)+'">'+
      '<div class="exam-plan-head"><span class="exam-plan-date">'+escapeHTML(mdLabel(parseKey(exam.date))+' '+weekdayShort(parseKey(exam.date)))+'</span>'+
      '<b>'+escapeHTML(exam.title)+'</b><span class="exam-countdown'+(exam.days<=3?' is-near':'')+'">'+examCountdownLabel(exam.days)+'</span></div>'+
      '<p class="exam-plan-meta">'+escapeHTML([exam.startTime?exam.startTime+(exam.endTime?'–'+exam.endTime:''):'时间待定',exam.room||'地点待定',exam.seat?'座位 '+exam.seat:'',exam.code?'课程代码 '+exam.code:''].join(' · '))+'</p>'+
      examReviewHTML(exam,slots)+
    '</div>';
  }
  function renderExamDialog(focusId){
    if(!els.examDialog||!els.examDialogBody) return;
    const exams=upcomingExams();
    if(els.examDialogTitle) els.examDialogTitle.textContent='考试周';
    if(els.examDialogSub){
      els.examDialogSub.textContent=exams.length?('共 '+exams.length+' 场 · '+(exams[0].days===0?'第一场就在今天':('距离第一场 '+exams[0].days+' 天'))+' · 复习建议只在你点击后才写入日程'):'暂时没有未来的考试。';
    }
    if(!exams.length){
      els.examDialogBody.innerHTML='<div class="exam-empty">还没有未来的考试。可以在添加日程时把分类选为「考试」，填上时间和地点。</div>';
      return;
    }
    const reserved={};
    const examSlots={};
    exams.forEach(function(e){
      if(examReviewTaskFor(e)) return;
      const slots=examReviewSlots(e,reserved);
      examSlots[e.id]=slots;
      slots.forEach(function(slot){
        if(!reserved[slot.date]) reserved[slot.date]=[];
        reserved[slot.date].push([slot.start,slot.end]);
      });
    });
    els.examDialogBody.innerHTML='<div class="exam-plan-list">'+exams.map(function(e){
      const copy=Object.assign({},e); copy.focus=!!focusId&&focusId===e.id;
      return examScheduleHTML(copy,examSlots[e.id]);
    }).join('')+'</div><p class="plan-footnote">复习建议按考试日期倒排，已避开课程、已有日程、过去时段和本次其他建议；只有点「放进去」才会生成复习任务。</p>';
  }
  function openExamDialog(focusId){
    if(!els.examDialog) return;
    renderExamDialog(focusId||'');
    if(!els.examDialog.open) els.examDialog.showModal();
    if(focusId){
      const focused=els.examDialog.querySelector('.exam-plan.is-focused');
      if(focused&&focused.scrollIntoView) focused.scrollIntoView({block:'center'});
    }
  }
  function createExamReviewTask(examId,date,startMin,endMin){
    const exam=upcomingExams().find(function(e){return e.id===examId;});
    if(!exam) return null;
    const id=reviewTaskId(exam.id);
    if(tasks.some(function(t){return t.id===id;})) return null;
    const base=(exam.course||exam.title).replace(/（全英文）/g,'').trim();
    const start=planClock(startMin),end=planClock(endMin);
    const task=normalizeTask({
      id:id,title:'复习：'+base.slice(0,60),date:date,startTime:start,endTime:end,
      deadline:exam.date+'T'+(exam.startTime||'23:59'),category:'作业',priority:3,
      estimateMinutes:Math.max(30,endMin-startMin),course:exam.course,note:'考试周复习 · 关联考试：'+exam.title,
      reminderMinutes:30,done:false
    });
    if(!task) return null;
    tasks.push(task);
    saveTasks();
    renderAll();
    if(els.examDialog&&els.examDialog.open) renderExamDialog(exam.id);
    showToast('复习已放进日程',base+' · '+mdLabel(parseKey(date))+' '+start+'–'+end,{icon:'calendar'});
    return task;
  }
  function examBoostForTask(task){
    if(!task||task.done||task.category==='考试') return 0;
    const course=taskCourse(task)||examCourseName(task);
    const title=examNormText(task.title);
    const near=upcomingExams().filter(function(e){return e.days<=7&&e.course;});
    if(!near.length) return 0;
    const matched=near.some(function(e){
      if(course&&examCourseMatches(course,e.course)) return true;
      const base=examNormText(e.course);
      return base&&title.indexOf(base)>=0;
    });
    if(!matched) return 0;
    const review=/^exam-review-/.test(task.id)||/复习|刷题|错题|公式|背诵|真题|模考|笔记|总结|整理/.test(task.title+' '+(task.note||''));
    return review?80:0;
  }
  function examPrioritizeFocusTasks(ranked){
    return ranked.map(function(task,index){return {task:task,index:index,boost:examBoostForTask(task)};})
      .sort(function(a,b){
        if(b.boost!==a.boost) return b.boost-a.boost;
        return a.index-b.index;
      }).map(function(x){return x.task;});
  }
  function bindExamEvents(){
    if(els.examPlanBtn) els.examPlanBtn.addEventListener('click',function(){openExamDialog();});
    if(els.examList) els.examList.addEventListener('click',function(e){
      const card=e.target.closest('[data-exam-card]');
      if(card) openExamDialog(card.getAttribute('data-exam-card'));
    });
    if(els.examDialog){
      if(els.examClose) els.examClose.addEventListener('click',function(){els.examDialog.close();});
      if(els.examCancel) els.examCancel.addEventListener('click',function(){els.examDialog.close();});
      els.examDialog.addEventListener('click',function(e){
        if(e.target===els.examDialog){els.examDialog.close();return;}
        const add=e.target.closest('[data-exam-review]');
        if(add){
          createExamReviewTask(add.getAttribute('data-exam-review'),add.getAttribute('data-exam-date'),Number(add.getAttribute('data-exam-start')),Number(add.getAttribute('data-exam-end')));
          return;
        }
        const open=e.target.closest('[data-exam-review-open]');
        if(open){
          const task=tasks.find(function(t){return t.id===open.getAttribute('data-exam-review-open');});
          if(task){els.examDialog.close();openTaskModal(task);}
        }
      });
    }
  }
