  /* ---------------- PIBB web bridge (read-only API snapshot) ---------------- */
  function pibbAssignmentToTask(assignment){
    if(!assignment||typeof assignment!=='object') return null;
    const externalId=String(assignment.id||assignment.externalId||'').trim().slice(0,160);
    const title=String(assignment.title||'').trim();
    if(!externalId||!title) return null;
    const dueRaw=String(assignment.due||'').trim();
    const dueDate=dueRaw?new Date(dueRaw):null;
    if(!dueDate||isNaN(dueDate.getTime())) return null;
    const deadline=toKey(dueDate)+'T'+pad(dueDate.getHours())+':'+pad(dueDate.getMinutes());
    const course=String(assignment.course||assignment.courseName||'').trim().replace(/^\d{4}[A-Za-z]?-\s*/,'').slice(0,60);
    const body=String(assignment.body||'').trim().slice(0,1500);
    const url=safeTaskUrl(assignment.url||'');
    const links=url?[{label:'打开 PIBB',url:url}]:[];
    const hay=(title+' '+body).toLowerCase();
    let category='作业';
    if(/实验|\blab\b/.test(hay)) category='实验';
    else if(/考试|\bexam\b|\bquiz\b/.test(title.toLowerCase())) category='考试';
    return normalizeTask({
      id:'pibb-'+icsHash(externalId),
      title:title,
      date:deadline.slice(0,10),
      deadline:deadline,
      category:category,
      priority:1,
      course:course,
      note:course?('课程：'+course):'',
      body:body,
      links:links,
      reminderMinutes:60,
      source:'pibb',
      externalId:externalId,
      pibbContentId:externalId
    });
  }
  function importPIBB(payload,options){
    const opts=Object.assign({silent:false,label:'PIBB 网页桥'},options||{});
    const source=Array.isArray(payload)?payload:(payload&&Array.isArray(payload.assignments)?payload.assignments:[]);
    const cleanedThrough=loadCleanedThrough();
    const cleanedIds=loadCleanedIds();
    const rawCount=source.length;
    const incoming=source.map(pibbAssignmentToTask).filter(Boolean).filter(function(task){
      if(task.pibbContentId&&cleanedIds.has(task.pibbContentId)) return false;
      if(task.externalId&&cleanedIds.has(task.externalId)) return false;
      if(cleanedThrough&&task.deadline&&task.deadline.slice(0,10)<cleanedThrough) return false;
      if(tombstones.tasks&&(tombstones.tasks[task.id]||tombstones.tasks['pibb:'+task.pibbContentId])) return false;
      return true;
    });
    if(!incoming.length){
      if(!opts.silent) showToast(rawCount?'没有新的日程':'没有读到 PIBB 作业',rawCount?'这些作业已经清理过，或发生在清理日之前。':'请先在 PIBB 页面同步一次网页桥。',{icon:rawCount?'check':'alert'});
      return {added:0,updated:0,skipped:rawCount,total:0,existing:0,completed:0};
    }
    let added=0,updated=0,existing=0,completed=0;
    incoming.forEach(function(task){
      let index=tasks.findIndex(function(t){return t.pibbContentId&&t.pibbContentId===task.pibbContentId;});
      if(index<0) index=tasks.findIndex(function(t){return t.externalId&&t.externalId===task.pibbContentId;});
      if(index<0) index=tasks.findIndex(function(t){
        return (t.source==='pibb'||t.source==='ics')&&pibbTaskMatches(t,{
          title:task.title,
          course:task.course,
          date:task.deadline.slice(0,10),
          deadline:task.deadline
        });
      });
      if(index>=0){
        existing++;
        const old=tasks[index];
        const merged=Object.assign({},old,{
          title:task.title,
          deadline:task.deadline,
          course:task.course||old.course||'',
          note:task.note||old.note||'',
          body:task.body||old.body||'',
          links:(task.links&&task.links.length)?task.links:(old.links||[]),
          category:task.category,
          source:'pibb',
          pibbContentId:task.pibbContentId
        });
        if(!merged.externalId) merged.externalId=task.pibbContentId;
        if(!old.startTime&&!old.endTime) merged.date=task.deadline.slice(0,10);
        const deadlineChanged=!!(old.deadline&&task.deadline&&old.deadline!==task.deadline);
        const changed=deadlineChanged||['title','date','deadline','course','note','body','category','source','pibbContentId'].some(function(key){
          return String(old[key]||'')!==String(merged[key]||'');
        })||JSON.stringify(old.links||[])!==JSON.stringify(merged.links||[]);
        if(deadlineChanged){
          merged.deadlineHistory=(Array.isArray(old.deadlineHistory)?old.deadlineHistory.slice():[]).concat([{from:old.deadline,to:task.deadline,at:Date.now()}]).slice(-20);
          addPibbLog({type:'deadline',title:task.title,from:old.deadline.replace('T',' '),to:task.deadline.replace('T',' ')});
        }
        if(changed) merged.updatedAt=Date.now();
        tasks[index]=normalizeTask(merged)||old;
        if(changed) clearTombstone('tasks',merged.id);
        if(changed) updated++;
        if(merged.done) completed++;
      }else{
        tasks.push(task);
        added++;
      }
    });
    if(added||updated){
      saveTasks(true);
      if(added) addPibbLog({type:'added',title:opts.label,count:added});
      renderAll();
    }
    if(!opts.silent){
      if(added||updated) showToast(opts.label+'已合并','新增 '+added+' 项，更新 '+updated+' 项。',{icon:'check'});
      else showToast('没有新的日程','这些 PIBB 作业已经都在日序里了。',{icon:'check'});
    }
    return {added:added,updated:updated,skipped:rawCount-incoming.length,total:incoming.length,existing:existing,completed:completed};
  }
