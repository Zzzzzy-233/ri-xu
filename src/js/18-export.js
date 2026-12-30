  /* ---------------- export ---------------- */
  function openExport(){
    if(els.exportDialog.open) return;
    renderPibbLog();
    els.exportDialog.showModal();
  }
  function tryNativeShare(filename,content){
    const cap=window.Capacitor;
    if(!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return false;
    const plugins=cap.Plugins || {};
    const fs=plugins.Filesystem;
    const share=plugins.Share;
    if(!fs || !share) return false;
    try{
      fs.writeFile({path:filename,data:String(content),directory:'CACHE',encoding:'utf8'})
        .then(function(file){return share.share({title:filename,text:'日序导出：'+filename,files:[file.uri],dialogTitle:'分享或保存'});})
        .catch(function(err){console.warn('日序原生分享失败',err);});
      return true;
    }catch(e){return false;}
  }
  function downloadBlob(filename,content,type){
    if(tryNativeShare(filename,content)) return;
    const blob=new Blob([content],{type:type||'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=filename;a.style.display='none';
    document.body.appendChild(a);a.click();a.remove();
    window.setTimeout(function(){URL.revokeObjectURL(url);},5000);
  }
  function safeFileDate(){const d=new Date();return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());}
  function exportJSON(){
    const payload=serializeState(collectState());
    downloadBlob('rixu-日程备份-'+safeFileDate()+'.json',JSON.stringify(payload,null,2),'application/json;charset=utf-8');
    showToast('备份已导出','JSON 文件包含日程、课表、课程资料、备忘、习惯和周复盘，可以换设备恢复。',{icon:'check'});
  }
  function icsEscape(value){
    return String(value==null?'':value)
      .replace(/\\/g,'\\\\')
      .replace(/\r?\n/g,'\\n')
      .replace(/;/g,'\\;')
      .replace(/,/g,'\\,');
  }
  function icsDate(d){
    return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'T'+pad(d.getHours())+pad(d.getMinutes())+'00';
  }
  function icsUtcStamp(){
    return new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  }
  function foldIcsLine(line){
    let out='';
    while(line.length>73){
      out+=line.slice(0,73)+'\r\n ';
      line=line.slice(73);
    }
    return out+line;
  }
  function buildICS(){
    const lines=[
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//RIXU//Day by Day Schedule//CN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:日序 DDL',
      'X-WR-CALDESC:从日序导出的截止日期提醒',
      'X-WR-TIMEZONE:Asia/Shanghai',
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Shanghai',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0800',
      'TZOFFSETTO:+0800',
      'TZNAME:CST',
      'END:STANDARD',
      'END:VTIMEZONE'
    ];
    tasks.filter(t=>t.deadline&&!t.done).forEach(function(task){
      const d=parseDateTime(task.deadline);
      if(!d) return;
      const end=new Date(d.getTime()+30*60000);
      const stamp=icsUtcStamp();
      lines.push('BEGIN:VEVENT');
      lines.push('UID:'+icsEscape('rixu-'+task.id+'@local'));
      lines.push('DTSTAMP:'+stamp);
      lines.push('DTSTART;TZID=Asia/Shanghai:'+icsDate(d));
      lines.push('DTEND;TZID=Asia/Shanghai:'+icsDate(end));
      lines.push('SUMMARY:'+icsEscape('[DDL] '+task.title));
      const desc=[];
      desc.push('分类：'+task.category);
      if(task.startTime) desc.push('原定时间：'+task.date+' '+task.startTime+(task.endTime?'–'+task.endTime:''));
      else desc.push('日期：'+task.date);
      desc.push('截止：'+task.deadline.replace('T',' '));
      if(task.note) desc.push('备注：'+task.note);
      desc.push('— 来自「日序」');
      lines.push('DESCRIPTION:'+icsEscape(desc.join('\n')));
      lines.push('CATEGORIES:'+icsEscape(task.category));
      lines.push('TRANSP:TRANSPARENT');
      lines.push('STATUS:CONFIRMED');
      if(Number(task.reminderMinutes)>=0){
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:'+icsEscape('DDL 提醒：'+task.title));
        lines.push('TRIGGER:-PT'+Number(task.reminderMinutes)+'M');
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join('\r\n')+'\r\n';
  }
  function exportICS(quiet){
    const count=tasks.filter(t=>t.deadline&&!t.done).length;
    if(!count){
      showToast('没有可导出的 DDL','先添加一个带截止时间的日程吧。',{icon:'alert'});
      return;
    }
    downloadBlob('rixu-DDL-'+safeFileDate()+'.ics',buildICS(),'text/calendar;charset=utf-8');
    showToast('日历文件已导出','用手机打开 .ics 并导入系统日历，DDL 会准时提醒。',{icon:'check'});
    if(!quiet) els.exportDialog.close();
  }
  function exportPhoneHTML(){
    try{
      const clone=document.documentElement.cloneNode(true);
      clone.querySelectorAll('dialog[open]').forEach(function(d){d.removeAttribute('open');});
      clone.querySelectorAll('#rixuStateSeed,#rixuSeed,#rixuBoot,#rixuMemoSeed,#rixuHabitSeed,#rixuHabitLogSeed,#rixuReviewSeed,#rixuClassSeed,#rixuSemesterSeed,#rixuMaterialSeed').forEach(function(n){n.remove();});
      clone.querySelectorAll('#syncToken,#syncGistId').forEach(function(n){n.value='';n.removeAttribute('value');});
      const clearIds=['taskList','ddlList','memoList','weekGrid','calGrid','toastStack','ttGrid','courseList','todayClassList','pibbLog'];
      clearIds.forEach(function(id){
        const node=clone.querySelector('#'+id);
        if(node) node.innerHTML='';
      });
      const preview=clone.querySelector('#quickPreview');
      if(preview) preview.setAttribute('hidden','');
      const body=clone.querySelector('body');
      if(body) body.style.cssText='';
      const title=clone.querySelector('title');
      if(title) title.textContent='日序 · 我的日程（手机版）';
      const head=clone.querySelector('head');
      if(!head) throw new Error('no head');
      const stamp=new Date().toISOString();
      const boot=document.createElement('script');
      boot.id='rixuBoot';
      boot.textContent='window.__RIXU_EXPORTED__=true;window.__RIXU_EXPORTED_AT='+JSON.stringify(stamp)+';window.__RIXU_STORAGE_KEY='+JSON.stringify('rixu.export.'+Date.now())+';';
      const stateSeed=document.createElement('script');
      stateSeed.id='rixuStateSeed';
      stateSeed.type='application/json';
      stateSeed.textContent=JSON.stringify(serializeState(collectState())).replace(/</g,'\\u003c');
      head.appendChild(boot);
      head.appendChild(stateSeed);
      const html='<!DOCTYPE html>\n'+clone.outerHTML;
      downloadBlob('rixu-手机版-'+safeFileDate()+'.html',html,'text/html;charset=utf-8');
      showToast('手机版已导出','把 HTML 文件发到手机，用浏览器打开。网页离线可用，也能继续勾选。',{icon:'check'});
      els.exportDialog.close();
    }catch(e){
      showToast('导出失败','浏览器不支持完整页面导出，请改用日历或 JSON 备份。',{icon:'alert'});
    }
  }
  function importJSONFile(file){
    if(!file) return;
    const reader=new FileReader();
    reader.onload=function(){
      try{
        const parsed=JSON.parse(String(reader.result||''));
        const incoming=normalizeState(parsed);
        const normalizedTasks=incoming.tasks;
        const normalizedMemos=incoming.memos;
        const normalizedHabits=incoming.habits;
        const normalizedLogs=incoming.habitLogs;
        const normalizedReviews=incoming.reviews;
        const normalizedClasses=incoming.classes;
        const normalizedMaterials=incoming.materials;
        const normalizedFocus=incoming.focusSessions;
        const rawSemester=incoming.semester;
        if(!normalizedTasks.length&&!normalizedMemos.length&&!normalizedHabits.length&&!Object.keys(normalizedLogs).length&&!normalizedReviews.length&&!normalizedClasses.length&&!normalizedMaterials.length&&!normalizedFocus.length&&!rawSemester) throw new Error('没有有效内容');
        let added=0,updated=0,memoAdded=0,memoUpdated=0,habitAdded=0,habitUpdated=0,logCount=0,reviewAdded=0,reviewUpdated=0,classAdded=0,classUpdated=0,matAdded=0,matUpdated=0;
        normalizedTasks.forEach(function(task){
          const idx=tasks.findIndex(t=>t.id===task.id);
          if(idx>=0){tasks[idx]=task;updated++;}
          else{tasks.push(task);added++;}
        });
        normalizedMemos.forEach(function(memo){
          const idx=memos.findIndex(m=>m.id===memo.id);
          if(idx>=0){memos[idx]=memo;memoUpdated++;}
          else{memos.unshift(memo);memoAdded++;}
        });
        normalizedHabits.forEach(function(habit){
          const idx=habits.findIndex(h=>h.id===habit.id);
          if(idx>=0){habits[idx]=habit;habitUpdated++;}
          else{habits.unshift(habit);habitAdded++;}
          clearTombstone('habits',habit.id);
        });
        Object.keys(normalizedLogs).forEach(function(habitId){
          if(!habits.some(function(h){return h.id===habitId;})) return;
          habitLogs[habitId]=habitLogs[habitId]||{};
          Object.keys(normalizedLogs[habitId]).forEach(function(date){
            habitLogs[habitId][date]=Math.max(Number(habitLogs[habitId][date])||0,Number(normalizedLogs[habitId][date])||1);
            clearTombstone('habitLogs',habitId+'|'+date);
            logCount++;
          });
        });
        normalizedReviews.forEach(function(review){
          const idx=reviews.findIndex(function(r){return r.weekStart===review.weekStart;});
          if(idx>=0){
            if(Number(review.updatedAt)>Number(reviews[idx].updatedAt)) reviews[idx]=review;
            reviewUpdated++;
          }else{reviews.push(review);reviewAdded++;}
          clearTombstone('reviews',review.id);
        });
        normalizedClasses.forEach(function(cls){
          const idx=classSchedule.findIndex(function(c){return c.id===cls.id;});
          if(idx>=0){
            if(Number(cls.updatedAt)>=Number(classSchedule[idx].updatedAt)){classSchedule[idx]=cls;classUpdated++;}
          }else{classSchedule.push(cls);classAdded++;}
          clearTombstone('classes',cls.id);
        });
        normalizedMaterials.forEach(function(mat){
          const idx=courseMaterials.findIndex(function(m){return m.id===mat.id;});
          if(idx>=0){
            if(Number(mat.updatedAt)>=Number(courseMaterials[idx].updatedAt)){courseMaterials[idx]=mat;matUpdated++;}
          }else{courseMaterials.unshift(mat);matAdded++;}
          clearTombstone('materials',mat.id);
        });
        normalizedFocus.forEach(function(session){
          const idx=focusSessions.findIndex(function(s){return s.id===session.id;});
          if(idx>=0){if(Number(session.updatedAt)>=Number(focusSessions[idx].updatedAt)) focusSessions[idx]=session;}
          else focusSessions.push(session);
        });
        if(rawSemester&&/^\d{4}-\d{2}-\d{2}$/.test(rawSemester.start||'')&&Number(rawSemester.updatedAt||0)>Number(semesterConfig.updatedAt||0)){
          semesterConfig={name:String(rawSemester.name||DEFAULT_SEMESTER.name).slice(0,50),start:rawSemester.start,updatedAt:Number(rawSemester.updatedAt)||Date.now()};
        }
        if(normalizedTasks.length) saveTasks();
        if(normalizedMemos.length) saveMemos();
        if(normalizedHabits.length) saveHabits(true);
        if(Object.keys(normalizedLogs).length) saveHabitLogs(true);
        if(normalizedReviews.length) saveReviews(true);
        if(normalizedClasses.length) saveClasses();
        if(normalizedMaterials.length) saveMaterials();
        if(normalizedFocus.length) saveFocusSessions();
        if(rawSemester) saveSemester();
        renderAll();
        els.importFile.value='';
        showToast('导入完成','日程 +'+added+' / 更新 '+updated+'；课表 +'+classAdded+' / 更新 '+classUpdated+'；资料 +'+matAdded+' / 更新 '+matUpdated+'；备忘 +'+memoAdded+' / 更新 '+memoUpdated+'；复盘 +'+reviewAdded+' / 更新 '+reviewUpdated+'。',{icon:'check',duration:5600});
      }catch(e){
        showToast('导入失败','请选择由日序导出的 JSON 备份文件。',{icon:'alert'});
      }
    };
    reader.readAsText(file);
  }
