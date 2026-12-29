  /* ---------------- semester schedule & course hub rendering ---------------- */
  function scheduleWeekNow(){return semesterWeekNumber(new Date())+scheduleWeekOffset;}
  function renderTodayClasses(){
    if(!els.todayClasses||!els.todayClassList) return;
    const list=classesForDay(selectedDate);
    const count=els.todayClassCount;
    if(!list.length){
      els.todayClasses.hidden=true;
      els.todayClassList.innerHTML='';
      if(count) count.textContent='';
      return;
    }
    els.todayClasses.hidden=false;
    if(count) count.textContent=list.length+' 节';
    const now=new Date();
    const isToday=selectedDate===todayKey();
    const nowMinutes=now.getHours()*60+now.getMinutes();
    let nextMarked=false;
    els.todayClassList.innerHTML=list.map(function(c){
      const a=CLASS_TIMES[c.startPeriod][0], b=CLASS_TIMES[c.endPeriod][1];
      const [ah,am]=a.split(':').map(Number); const [bh,bm]=b.split(':').map(Number);
      const start=ah*60+am, end=bh*60+bm;
      let state='', nowClass=false;
      if(isToday){
        if(nowMinutes>=start&&nowMinutes<=end){state='正在上';nowClass=true;}
        else if(nowMinutes<start&&!nextMarked){state='下一节';nextMarked=true;}
      }
      const col=courseColor(c.course);
      return '<button type="button" class="today-class-card'+(nowClass?' is-now':'')+'" data-open-course="'+escapeHTML(c.course)+'" style="--course-fg:'+col.fg+';--course-bg:'+col.bg+'">'+
        '<span class="tc-time"><b>'+escapeHTML(a)+'</b><span>'+escapeHTML(b)+'</span></span>'+
        '<span class="tc-main"><b>'+escapeHTML(c.course)+'</b><span>'+escapeHTML(classPeriodLabel(c))+(c.room?' · '+escapeHTML(c.room):'')+'</span></span>'+
        (state?'<span class="tc-state">'+state+'</span>':'')+
      '</button>';
    }).join('');
  }
  function renderSchedule(){
    if(!els.ttGrid) return;
    if(els.scheduleSub){
      els.scheduleSub.textContent=semesterConfig.name+' · 第 1 周从 '+mdLabel(parseKey(semesterConfig.start))+' 开始 · 共 '+classSchedule.length+' 个上课时段';
    }
    const currentWeek=semesterWeekNumber(new Date());
    let week=currentWeek+scheduleWeekOffset;
    if(week<1){week=1;scheduleWeekOffset=1-currentWeek;}
    if(week>30){week=30;scheduleWeekOffset=30-currentWeek;}
    const ws=semesterWeekStart(week), we=addDays(ws,6);
    if(els.ttWeekLabel) els.ttWeekLabel.textContent='第 '+week+' 周'+(week===currentWeek?' · 本周':'');
    if(els.ttWeekRange) els.ttWeekRange.textContent=mdLabel(ws)+' — '+mdLabel(we);
    if(els.ttThis) els.ttThis.disabled=currentWeek<1||week===currentWeek;
    const today=todayKey();
    let html='<div class="tt-corner">节次</div>';
    for(let d=1;d<=7;d++){
      const date=addDays(ws,d-1);
      html+='<div class="tt-dayhead'+(toKey(date)===today?' is-today':'')+'">周'+WEEKDAYS[d%7]+'<small>'+(date.getMonth()+1)+'/'+date.getDate()+'</small></div>';
    }
    for(let p=1;p<=12;p++){
      html+='<div class="tt-time" style="grid-column:1;grid-row:'+(p+1)+'"><b>第 '+p+' 节</b><span>'+CLASS_TIMES[p][0]+'<br>'+CLASS_TIMES[p][1]+'</span></div>';
      for(let d=1;d<=7;d++){
        const date=addDays(ws,d-1);
        html+='<div class="tt-slot'+(toKey(date)===today?' is-today':'')+'" style="grid-column:'+(d+1)+';grid-row:'+(p+1)+'"></div>';
      }
    }
    const weekClasses=classSchedule.filter(function(c){return classInWeek(c,week);}).sort(function(a,b){
      return a.weekday-b.weekday||a.startPeriod-b.startPeriod;
    });
    weekClasses.forEach(function(c){
      const col=courseColor(c.course);
      const now=new Date();
      const isNow=week===currentWeek&&c.weekday===(now.getDay()||7)&&(()=>{
        const [sh,sm]=CLASS_TIMES[c.startPeriod][0].split(':').map(Number);
        const [eh,em]=CLASS_TIMES[c.endPeriod][1].split(':').map(Number);
        const m=now.getHours()*60+now.getMinutes();
        return m>=sh*60+sm&&m<=eh*60+em;
      })();
      html+='<button type="button" class="tt-class'+(isNow?' is-now':'')+'" data-open-course="'+escapeHTML(c.course)+'" style="--course-fg:'+col.fg+';--course-bg:'+col.bg+';grid-column:'+(c.weekday+1)+';grid-row:'+(c.startPeriod+1)+' / span '+(c.endPeriod-c.startPeriod+1)+'" title="'+escapeHTML(c.course)+' · '+escapeHTML(classPeriodLabel(c))+(c.room?' · '+escapeHTML(c.room):'')+'"><b>'+escapeHTML(c.course.replace(/（全英文）/g,''))+'</b><span>'+c.startPeriod+'-'+c.endPeriod+'节'+(c.room?' · '+escapeHTML(c.room):'')+'</span></button>';
    });
    if(!weekClasses.length){
      html+='<div class="tt-empty" style="grid-column:2/-1;grid-row:2/span 12;align-self:center;justify-self:center">这一周没有安排课程</div>';
    }
    els.ttGrid.innerHTML=html;
    const names=Array.from(new Set(classSchedule.map(function(c){return c.course;})));
    if(els.courseCount) els.courseCount.textContent=names.length+' 门课程';
    if(els.courseList){
      els.courseList.innerHTML=names.length?names.map(function(name){
        const rows=classSchedule.filter(function(c){return c.course===name;});
        const room=rows.map(function(c){return c.room;}).filter(Boolean)[0]||'教室待填';
        const times=rows.map(function(c){return '周'+WEEKDAYS[c.weekday%7]+' '+c.startPeriod+'-'+c.endPeriod+'节';}).join(' · ');
        const openCount=tasks.filter(function(t){return !t.done&&taskCourse(t)===name;}).length;
        const exact=name.replace(/_([0-9]{2})$/,'');
        const matCount=courseMaterials.filter(function(m){return m.course===name||m.course===exact;}).length;
        const col=courseColor(name);
        return '<button type="button" class="course-card" data-open-course="'+escapeHTML(name)+'"><h3><i class="course-dot" style="background:'+col.fg+'"></i>'+escapeHTML(exact)+'</h3><p>'+escapeHTML(times)+'</p><p>'+escapeHTML(room)+'</p><div class="cc-foot"><span class="chip chip-course" style="--course-fg:'+col.fg+';--course-bg:'+col.bg+'">'+(openCount?'待办 '+openCount:'暂无待办')+'</span><span class="chip">资料 '+matCount+'</span></div></button>';
      }).join(''):'<div class="course-empty">还没有课程。点击右上角「添加课程」开始建立本学期课表。</div>';
    }
  }
  function openCourseHome(course){
    const name=String(course||'').trim();
    if(!name) return;
    activeCourse=name;
    const exact=name.replace(/_([0-9]{2})$/,'');
    if(els.courseTitle) els.courseTitle.textContent=exact;
    if(els.courseSub) els.courseSub.textContent='课程主页 · 作业、考试、资料与备忘';
    renderCourseHome();
    if(els.courseDialog&&!els.courseDialog.open) els.courseDialog.showModal();
  }
  function closeCourseHome(){
    if(els.courseDialog&&els.courseDialog.open) els.courseDialog.close();
  }
  function renderCourseHome(){
    if(!els.courseBody) return;
    const exact=activeCourse.replace(/_([0-9]{2})$/,'');
    const match=function(course){return course===activeCourse||course===exact;};
    const courseTasks=tasks.filter(function(t){const c=taskCourse(t)||(typeof examCourseName==='function'?examCourseName(t):'');return c===activeCourse||c===exact;})
      .sort(function(a,b){
        if(a.done!==b.done) return a.done?1:-1;
        const am=deadlineMs(a)||0,bm=deadlineMs(b)||0;return am-bm;
      });
    const openTasks=courseTasks.filter(function(t){return !t.done;});
    const doneTasks=courseTasks.filter(function(t){return t.done;});
    const exams=courseTasks.filter(function(t){return t.category==='考试';});
    const mats=courseMaterials.filter(function(m){return match(m.course);});
    const rows=classSchedule.filter(function(c){return c.course===activeCourse||c.course===exact;});
    const col=courseColor(activeCourse);
    const rowsHTML=rows.map(function(c){return '周'+WEEKDAYS[c.weekday%7]+' '+classPeriodLabel(c)+(c.room?' · '+c.room:'');}).join('　');
    const taskRow=function(t){
      const c=taskCourse(t);
      const examMeta=t.category==='考试'&&typeof examMetaLine==='function'?examMetaLine(t):'';
      return '<button type="button" class="course-task'+(t.done?' done':'')+'" data-course-task="'+escapeHTML(t.id)+'"><span class="ct-check">✓</span><span><b>'+escapeHTML(t.title)+'</b><small>'+escapeHTML(t.category)+(c?' · '+escapeHTML(c):'')+' · '+escapeHTML(t.deadline?deadlineAbsolute(t.deadline):'未设置截止')+(examMeta?' · '+escapeHTML(examMeta):'')+'</small></span><span class="ct-meta">'+(t.done?'已完成':escapeHTML(relativeDeadlineLabel(deadlineMs(t)||Date.now())))+'</span></button>';
    };
    const matRows=mats.length?mats.map(function(m){
      const url=m.url?'<a href="'+escapeHTML(m.url)+'" target="_blank" rel="noopener noreferrer">打开链接 ↗</a>':'';
      return '<div class="material-item" data-material-id="'+escapeHTML(m.id)+'"><span class="mi-icon">'+(m.type==='备忘'?'✎':'▤')+'</span><span class="mi-main"><b>'+escapeHTML(m.title)+'</b><small>'+escapeHTML(m.type)+(m.note?' · '+escapeHTML(m.note):'')+(url?' · '+url:'')+'</small></span><button type="button" class="mi-del" data-delete-material="'+escapeHTML(m.id)+'" title="删除这条资料/备忘" aria-label="删除资料">×</button></div>';
    }).join(''):'<div class="course-empty">还没有资料或备忘。把课件链接、作业要求、考试范围先存到这里。</div>';
    const taskSection=function(title,items,empty){
      return '<section class="course-section"><div class="course-section-head"><h3>'+title+'</h3><span>'+items.length+' 项</span></div>'+(items.length?items.map(taskRow).join(''):'<div class="course-empty">'+empty+'</div>')+'</section>';
    };
    els.courseBody.innerHTML=
      '<div class="course-hero"><h3>'+escapeHTML(exact)+'</h3><p>'+(rowsHTML?escapeHTML(rowsHTML):'还没有添加上课时间')+'</p><div class="chips">'+
      '<span class="chip chip-course" style="--course-fg:'+col.fg+';--course-bg:'+col.bg+'">'+openTasks.length+' 项待办</span>'+
      '<span class="chip">'+doneTasks.length+' 项已完成</span><span class="chip">'+exams.length+' 场考试</span><span class="chip">'+mats.length+' 条资料</span></div></div>'+
      '<div class="course-section-head"><h3>课程任务</h3><button type="button" class="btn btn-outline btn-sm" data-course-addtask="'+escapeHTML(activeCourse)+'">＋ 添加本科目任务</button></div>'+
      taskSection('待办',openTasks,'这门课暂时没有待办任务。')+
      (doneTasks.length?taskSection('已完成',doneTasks,''):'')+
      taskSection('考试',exams,'还没有登记这门课的考试。')+
      '<section class="course-section"><div class="course-section-head"><h3>资料与备忘</h3><span>'+mats.length+' 条</span></div>'+matRows+
      '<form class="material-form" data-material-form="'+escapeHTML(activeCourse)+'">'+
      '<label class="field field-full"><span class="field-label">添加资料 / 备忘</span><input name="mTitle" type="text" maxlength="80" placeholder="例如：第 3 章课件 / 作业要求在 PIBB / 考试范围" required></label>'+
      '<label class="field"><span class="field-label">类型</span><select name="mType"><option>资料</option><option>课件</option><option>作业链接</option><option>考试范围</option><option>错题</option><option>公式</option><option>备忘</option><option>其他</option></select></label>'+
      '<label class="field"><span class="field-label">链接（可选）</span><input name="mUrl" type="url" maxlength="500" placeholder="https://..."></label>'+
      '<label class="field field-full"><span class="field-label">备注（可选）</span><textarea name="mNote" maxlength="300" placeholder="考试范围、截止时间、要带的东西……"></textarea></label>'+
      '<div class="form-actions"><button type="submit" class="btn btn-dark btn-sm">存到课程主页</button></div></form></section>';
  }
  function fillPeriodSelects(){
    if(!els.fClassStart||els.fClassStart.options.length) return;
    for(let p=1;p<=12;p++){
      const label='第 '+p+' 节 · '+CLASS_TIMES[p][0];
      [els.fClassStart,els.fClassEnd].forEach(function(sel){
        const opt=document.createElement('option');opt.value=String(p);opt.textContent=label;sel.appendChild(opt);
      });
    }
  }
  function openClassModal(cls){
    fillPeriodSelects();
    editingClassId=cls?cls.id:null;
    if(els.classFormError) els.classFormError.hidden=true;
    if(els.classForm) els.classForm.reset();
    if(els.classModalLabel) els.classModalLabel.textContent=cls?'EDIT CLASS':'NEW CLASS';
    if(els.classModalTitle) els.classModalTitle.textContent=cls?'编辑课程':'添加课程';
    if(els.deleteClass) els.deleteClass.hidden=!cls;
    if(els.saveClass) els.saveClass.textContent=cls?'保存修改':'保存课程';
    if(cls){
      els.fClassCourse.value=cls.course;
      els.fClassWeekday.value=String(cls.weekday);
      els.fClassStart.value=String(cls.startPeriod);
      els.fClassEnd.value=String(cls.endPeriod);
      els.fClassWeeks.value=cls.weeks||'1-17';
      els.fClassRoom.value=cls.room||'';
      els.fClassTeacher.value=cls.teacher||'';
    }else{
      els.fClassCourse.value='';
      els.fClassWeekday.value='1';
      els.fClassStart.value='1';
      els.fClassEnd.value='2';
      els.fClassWeeks.value='1-17';
      els.fClassRoom.value='';
      els.fClassTeacher.value='';
    }
    if(els.classDialog&&!els.classDialog.open) els.classDialog.showModal();
    window.setTimeout(function(){els.fClassCourse&&els.fClassCourse.focus();},60);
  }
  function closeClassModal(){if(els.classDialog&&els.classDialog.open) els.classDialog.close();}
  function submitClassForm(e){
    e.preventDefault();
    const course=els.fClassCourse.value.trim().slice(0,60);
    if(!course){els.classFormError.textContent='请填写课程名称。';els.classFormError.hidden=false;els.fClassCourse.focus();return;}
    let start=Number(els.fClassStart.value)||1, end=Number(els.fClassEnd.value)||start;
    if(start>end){const t=start;start=end;end=t;}
    const existing=editingClassId?classSchedule.find(function(c){return c.id===editingClassId;}):null;
    const now=Date.now();
    const cls=normalizeClass({
      id:existing?existing.id:('class-'+now.toString(36)+Math.random().toString(36).slice(2,5)),
      course:course,weekday:Number(els.fClassWeekday.value)||1,startPeriod:start,endPeriod:end,
      weeks:els.fClassWeeks.value,room:els.fClassRoom.value,teacher:els.fClassTeacher.value,
      createdAt:existing?existing.createdAt:now,updatedAt:now
    });
    if(!cls){els.classFormError.textContent='课程信息不完整。';els.classFormError.hidden=false;return;}
    if(existing){
      const idx=classSchedule.findIndex(function(c){return c.id===existing.id;});
      classSchedule[idx]=cls;
    }else classSchedule.push(cls);
    saveClasses();
    closeClassModal();
    renderAll();
    showToast('课程已保存', course+' · 周'+WEEKDAYS[cls.weekday%7]+' '+cls.startPeriod+'-'+cls.endPeriod+'节');
  }
  function deleteEditingClass(){
    const cls=editingClassId?classSchedule.find(function(c){return c.id===editingClassId;}):null;
    if(!cls) return;
    askConfirm({title:'删除这个上课时段？',message:'<b>'+escapeHTML(cls.course)+'</b><br>只会移除这一条上课时间，其他时段和任务不受影响。',okText:'删除时段',danger:true}).then(function(ok){
      if(!ok) return;
      classSchedule=classSchedule.filter(function(c){return c.id!==cls.id;});
      markTombstone('classes',cls.id);
      saveClasses();closeClassModal();renderAll();showToast('已删除上课时段');
    });
  }
  function openSemesterModal(){
    els.fSemesterName.value=semesterConfig.name||DEFAULT_SEMESTER.name;
    els.fSemesterStart.value=semesterConfig.start||DEFAULT_SEMESTER.start;
    if(typeof semesterPresetTarget==='function'){
      const target=semesterPresetTarget();
      const targetClasses=semesterPresetClasses(target.start);
      if(els.semesterSwitchHint){
        els.semesterSwitchHint.textContent='当前：'+semesterConfig.name+'（'+classSchedule.length+' 个上课时段）。切换到 '+target.name+'（'+targetClasses.length+' 个时段'+'）不会删除当前课表，可随时切回。';
      }
      if(els.switchSemesterBtn){
        els.switchSemesterBtn.textContent=target.start===NEXT_SEMESTER.start?'切换到下学期课表':'切回上学期课表';
      }
    }
    if(els.semesterDialog&&!els.semesterDialog.open) els.semesterDialog.showModal();
  }
  function closeSemesterModal(){if(els.semesterDialog&&els.semesterDialog.open) els.semesterDialog.close();}
  function submitSemesterForm(e){
    e.preventDefault();
    const name=els.fSemesterName.value.trim().slice(0,50)||DEFAULT_SEMESTER.name;
    const start=els.fSemesterStart.value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start)){showToast('日期不完整','请选择第 1 周的星期一。');return;}
    semesterConfig={name:name,start:start,updatedAt:Date.now()};
    scheduleWeekOffset=0;
    saveSemester();closeSemesterModal();renderAll();
    showToast('学期已更新',name+' · 第 1 周从 '+mdLabel(parseKey(start))+' 开始');
  }
  function addMaterialFromForm(form){
    const course=form.getAttribute('data-material-form')||activeCourse;
    const title=(form.querySelector('[name="mTitle"]').value||'').trim().slice(0,80);
    if(!title){showToast('还没写标题','给这条资料或备忘起个名字。');return;}
    const rawUrl=(form.querySelector('[name="mUrl"]').value||'').trim();
    const url=rawUrl?safeTaskUrl(rawUrl):'';
    if(rawUrl&&!url){showToast('链接格式不对','请填写 http:// 或 https:// 开头的链接，或者留空。');return;}
    const type=form.querySelector('[name="mType"]').value||'资料';
    const note=(form.querySelector('[name="mNote"]').value||'').trim().slice(0,300);
    const now=Date.now();
    const mat=normalizeMaterial({id:'mat-'+now.toString(36)+Math.random().toString(36).slice(2,5),course:course,title:title,type:type,url:url,note:note,createdAt:now,updatedAt:now});
    if(!mat) return;
    courseMaterials.push(mat);saveMaterials();clearTombstone('materials',mat.id);renderCourseHome();
    showToast('已存到课程主页',title);
  }
  function deleteMaterial(id){
    askConfirm({title:'删除这条资料？',message:'删除后不可撤销，不会影响课程任务。',okText:'删除',danger:true}).then(function(ok){
      if(!ok) return;
      courseMaterials=courseMaterials.filter(function(m){return m.id!==id;});
      markTombstone('materials',id);
      saveMaterials();renderCourseHome();renderAll();showToast('已删除资料');
    });
  }
