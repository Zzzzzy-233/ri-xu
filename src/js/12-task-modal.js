  /* ---------------- task modal ---------------- */
  function openTaskModal(task,preset){
    editingId=task?task.id:null;
    deadlineAuto=!(preset&&preset.deadline)&&!task;
    els.formError.hidden=true;
    els.taskForm.reset();
    const base=preset&&preset.date?preset.date:selectedDate;
    const category=preset&&CATEGORIES[preset.category]?preset.category:'作业';
    els.taskModalLabel.textContent=task?'EDIT ENTRY':'NEW ENTRY';
    els.taskModalTitle.textContent=task?'编辑日程':(preset?'检查并保存':'新建日程');
    els.deleteTask.hidden=!task;
    els.saveTask.textContent=task?'保存修改':'保存日程';
    if(task){
      els.fTitle.value=task.title;
      els.fCourse.value=task.course||'';
      els.fDate.value=task.date;
      els.fCategory.value=task.category;
      els.fStart.value=task.startTime||'';
      els.fEnd.value=task.endTime||'';
      els.fDeadline.value=task.deadline||'';
      els.fReminder.value=String(task.reminderMinutes);
      setEstimateField(task.estimateMinutes||'');
      els.fNote.value=task.note||'';
      els.fNextStep.value=task.nextStep||'';
      els.fRepeat.value=task.repeat||'';
      els.fSubtasks.value=(task.subtasks||[]).map(function(s){return s.text;}).join('\n');
      els.fLinks.value=(task.links||[]).map(function(l){return l.label+' | '+l.url;}).join('\n');
      setPriority(task.priority);
      deadlineAuto=false;
    }else{
      els.fTitle.value=preset&&preset.title?preset.title:'';
      els.fCourse.value=preset&&preset.course?preset.course:'';
      els.fDate.value=base;
      els.fCategory.value=category;
      els.fStart.value=preset&&preset.startTime?preset.startTime:'';
      els.fEnd.value=preset&&preset.endTime?preset.endTime:'';
      els.fDeadline.value=preset&&preset.deadline?preset.deadline:base+'T23:59';
      els.fReminder.value=preset&&preset.reminderMinutes!=null?String(preset.reminderMinutes):'60';
      setEstimateField(preset&&preset.estimateMinutes?preset.estimateMinutes:'');
      els.fNote.value=preset&&preset.note?preset.note:'';
      els.fNextStep.value=preset&&preset.nextStep?preset.nextStep:'';
      els.fRepeat.value=preset&&preset.repeat?preset.repeat:'';
      els.fSubtasks.value=preset&&preset.subtasks?String(preset.subtasks):'';
      els.fLinks.value=preset&&preset.links?String(preset.links):'';
      setPriority(preset&&preset.priority?preset.priority:1);
    }
    if(els.taskDialog.open) els.taskDialog.close();
    els.taskDialog.showModal();
    window.setTimeout(function(){els.fTitle.focus();els.fTitle.select();},60);
  }
  function setEstimateField(value){
    const select=els.fEstimate;
    if(!select) return;
    select.querySelectorAll('option[data-dynamic]').forEach(function(opt){opt.remove();});
    const v=String(value||'');
    if(v&&!Array.prototype.some.call(select.options,function(opt){return opt.value===v;})){
      const opt=document.createElement('option');
      opt.value=v; opt.textContent=estimateLabel(Number(v)); opt.dataset.dynamic='1';
      select.appendChild(opt);
    }
    select.value=v;
  }
  function setPriority(p){
    const radio=els.taskForm.querySelector('input[name="priority"][value="'+p+'"]');
    if(radio) radio.checked=true;
  }
  function readPriority(){
    const checked=els.taskForm.querySelector('input[name="priority"]:checked');
    return checked?Number(checked.value):1;
  }
  function parseLinkLines(text){
    const out=[];
    String(text||'').split(/\r?\n/).map(function(line){return line.trim();}).filter(Boolean).forEach(function(line){
      let label='链接'; let url=line;
      const parts=line.split(/\s*[|｜]\s*/);
      if(parts.length>1){label=parts[0]||'链接';url=parts.slice(1).join('|');}
      url=safeTaskUrl(url);
      if(url) out.push({label:label.slice(0,40),url:url});
    });
    return out.slice(0,10);
  }
  function parseSubtaskLines(text, previous){
    const old=Array.isArray(previous)?previous:[]; const used=new Set();
    const out=[];
    String(text||'').split(/\r?\n/).map(function(line){return line.trim();}).filter(Boolean).forEach(function(line){
      let done=false;
      for(let i=0;i<old.length;i++){
        if(!used.has(i)&&old[i].text===line){done=!!old[i].done;used.add(i);break;}
      }
      out.push({text:line.slice(0,160),done:done});
    });
    return out.slice(0,30);
  }
  function closeTaskModal(){
    if(els.taskDialog.open) els.taskDialog.close();
  }
  function submitTask(e){
    e.preventDefault();
    const title=els.fTitle.value.trim();
    if(!title){
      showFormError('给这件事起一个名字吧。');
      els.fTitle.focus();
      return;
    }
    const date=els.fDate.value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){
      showFormError('请选择日期。');
      return;
    }
    const start=els.fStart.value||'';
    const end=els.fEnd.value||'';
    if(start&&end&&toMinutes(end)<=toMinutes(start)){
      showFormError('结束时间需要晚于开始时间。');
      return;
    }
    let deadline=els.fDeadline.value?els.fDeadline.value.slice(0,16):'';
    if(!deadline){
      const fallback=end||start||'23:59';
      deadline=date+'T'+fallback;
    }
    const existing=editingId?tasks.find(t=>t.id===editingId):null;
    const course=els.fCourse.value.trim().slice(0,60);
    const category=els.fCategory.value;
    const estimate=Math.max(5,Math.min(480,Number(els.fEstimate.value)||defaultEstimateForCategory(category)));
    let note=els.fNote.value.trim().slice(0,300);
    const noteBody=stripCourseNote(note);
    note=(course?('课程：'+course+(noteBody?' · '+noteBody:'')):noteBody).slice(0,300);
    const now=Date.now();
    const taskId=existing?existing.id:uid();
    let deadlineHistory=existing&&Array.isArray(existing.deadlineHistory)?existing.deadlineHistory.slice():[];
    if(existing&&existing.deadline&&existing.deadline!==deadline){
      deadlineHistory=deadlineHistory.concat([{from:existing.deadline,to:deadline,at:now}]).slice(-20);
    }
    const task={
      id:taskId,
      title:title,
      date:date,
      startTime:start,
      endTime:end,
      deadline:deadline,
      category:category,
      priority:readPriority(),
      estimateMinutes:estimate,
      course:course,
      note:note,
      reminderMinutes:Number(els.fReminder.value),
      done:existing?existing.done:false,
      completedAt:existing?existing.completedAt:null,
      demo:false,
      source:existing?existing.source:'',
      externalId:existing?existing.externalId:'',
      body:existing?existing.body:'',
      deadlineHistory:deadlineHistory,
      nextStep:els.fNextStep.value.trim().slice(0,120),
      subtasks:parseSubtaskLines(els.fSubtasks.value,existing?existing.subtasks:[]),
      links:parseLinkLines(els.fLinks.value),
      repeat:['daily','weekly','biweekly','monthly'].includes(els.fRepeat.value)?els.fRepeat.value:'',
      seriesId:existing?existing.seriesId:'',
      createdAt:existing?existing.createdAt:now,
      updatedAt:now
    };
    clearTombstone('tasks',taskId);
    if(existing){
      const idx=tasks.findIndex(t=>t.id===existing.id);
      tasks[idx]=task;
    }else{
      tasks.push(task);
    }
    clearNotifyKeysForTask(task.id);
    saveTasks();
    closeTaskModal();
    courseFilter='';
    selectDate(date);
    showToast(existing?'日程已更新':'已加入日程',mdLabel(parseKey(date))+' · '+title,{icon:'check'});
    window.setTimeout(checkReminders,500);
  }
  function showFormError(msg){
    els.formError.textContent=msg;
    els.formError.hidden=false;
  }

  function deleteTaskById(id,silent){
    const index=tasks.findIndex(t=>t.id===id);
    if(index<0) return;
    const task=tasks[index];
    tasks.splice(index,1);
    if(!task.demo) markTombstone('tasks',id);
    if(task.pibbContentId) markTombstone('tasks','pibb:'+task.pibbContentId);
    clearNotifyKeysForTask(id);
    saveTasks();
    renderAll();
    if(!silent) showToast('已删除日程','「'+task.title+'」已从日序中移除。',{icon:'trash'});
  }
