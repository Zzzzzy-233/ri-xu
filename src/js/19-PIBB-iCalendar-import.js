  /* ---------------- PIBB / iCalendar import ---------------- */
  function icsUnescapeText(value){
    return String(value||'')
      .replace(/\\[nN]/g,'\n')
      .replace(/\\,/g,',')
      .replace(/\\;/g,';')
      .replace(/\\\\/g,'\\');
  }
  function icsPlainText(value){
    return icsUnescapeText(value)
      .replace(/<br\s*\/?>/gi,'\n')
      .replace(/<[^>]*>/g,' ')
      .replace(/\r/g,'')
      .replace(/[ \t]+/g,' ')
      .replace(/\n{3,}/g,'\n\n')
      .trim();
  }
  function loadPibbLog(){
    try{
      const parsed=JSON.parse(RIXU_STORAGE.getItem(PIBB_LOG_KEY)||'[]');
      return Array.isArray(parsed)?parsed.filter(function(e){return e&&e.at;}).slice(0,20):[];
    }catch(e){return [];}
  }
  function savePibbLog(){
    try{RIXU_STORAGE.setItem(PIBB_LOG_KEY,JSON.stringify(pibbSyncLog.slice(0,20)));}catch(e){}
    renderPibbLog();
  }
  function addPibbLog(entry){
    pibbSyncLog.unshift(Object.assign({at:Date.now()},entry||{}));
    pibbSyncLog=pibbSyncLog.slice(0,20);
    savePibbLog();
  }
  function pibbLogText(entry){
    if(!entry) return '';
    if(entry.type==='deadline') return '截止时间变更：'+entry.title+'（'+entry.from+' → '+entry.to+'）';
    if(entry.type==='added') return '新增：'+entry.title+'（'+entry.count+' 项）';
    return (entry.text||'同步');
  }
  function renderPibbLog(){
    const box=document.getElementById('pibbLog');
    if(!box) return;
    if(!pibbSyncLog.length){box.innerHTML='<p class="pibb-log-empty">还没有同步记录。从 PIBB 导入 .ics 后，会在这里留下新增和截止时间变更。</p>';return;}
    box.innerHTML=pibbSyncLog.slice(0,6).map(function(e){
      return '<div class="pibb-log-item"><span class="pibb-log-dot"></span><span>'+escapeHTML(pibbLogText(e))+'</span><time>'+mdLabel(new Date(e.at))+' '+pad(new Date(e.at).getHours())+':'+pad(new Date(e.at).getMinutes())+'</time></div>';
    }).join('');
  }
  function icsExtractLinks(desc,urlProp){
    const list=[];
    const seen={};
    const add=function(raw,label){
      let url=String(raw||'').trim().replace(/[.,;:!?)）】\]}>，。；：、]+$/,'');
      if(!/^https?:\/\//i.test(url)) return;
      url=url.slice(0,500);
      if(seen[url]) return;
      seen[url]=true;
      let name=String(label||'').trim();
      if(!name){
        try{const u=new URL(url);name=u.hostname.replace(/^www\./,'')+(u.pathname&&u.pathname!=='/'?u.pathname.slice(0,28):'');}catch(e){name='链接';}
      }
      list.push({label:name.slice(0,40),url:url});
    };
    if(urlProp&&typeof urlProp==='object') add(urlProp.value,'作业链接');
    const text=String(desc||'');
    const re=/https?:\/\/[^\s<>"'）)」】]+/gi;
    let m;
    while((m=re.exec(text))&&list.length<10) add(m[0],'');
    return list;
  }
  function parseIcsEvents(text){
    const lines=String(text||'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
    const unfolded=[];
    lines.forEach(function(line){
      if(/^[ \t]/.test(line)&&unfolded.length) unfolded[unfolded.length-1]+=line.replace(/^[ \t]/,'');
      else unfolded.push(line);
    });
    const events=[];
    let current=null;
    let inAlarm=false;
    unfolded.forEach(function(line){
      const trimmed=line.trim();
      if(!trimmed) return;
      const upper=trimmed.toUpperCase();
      if(upper==='BEGIN:VEVENT'){current={};inAlarm=false;return;}
      if(upper==='END:VEVENT'){if(current) events.push(current);current=null;inAlarm=false;return;}
      if(upper==='BEGIN:VALARM'){inAlarm=true;return;}
      if(upper==='END:VALARM'){inAlarm=false;return;}
      if(!current||inAlarm) return;
      const colon=trimmed.indexOf(':');
      if(colon<0) return;
      const head=trimmed.slice(0,colon);
      const value=trimmed.slice(colon+1);
      const segments=head.split(';');
      const name=String(segments.shift()||'').toUpperCase();
      if(!name) return;
      const params={};
      segments.forEach(function(seg){
        const eq=seg.indexOf('=');
        if(eq>0) params[seg.slice(0,eq).toUpperCase()]=seg.slice(eq+1);
      });
      if(!current[name]) current[name]={value:value,params:params};
    });
    return events;
  }
  function parseIcsPropDate(prop){
    if(!prop||!prop.value) return null;
    const value=String(prop.value).trim();
    let m=/^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if(m) return {date:m[1]+'-'+m[2]+'-'+m[3],time:'',allDay:true};
    m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(value);
    if(!m) return null;
    const year=+m[1],month=+m[2],day=+m[3],hour=+m[4],minute=+m[5],second=+m[6];
    if(m[7]){
      const dt=new Date(Date.UTC(year,month-1,day,hour,minute,second));
      return {date:toKey(dt),time:pad(dt.getHours())+':'+pad(dt.getMinutes()),allDay:false};
    }
    return {
      date:year+'-'+pad(month)+'-'+pad(day),
      time:pad(hour)+':'+pad(minute),
      allDay:false
    };
  }
  function icsHash(text){
    let h=2166136261;
    const value=String(text||'');
    for(let i=0;i<value.length;i++){
      h^=value.charCodeAt(i);
      h=Math.imul(h,16777619);
    }
    return (h>>>0).toString(36);
  }
  function pibbTitleKey(value){
    return String(value||'').toLowerCase()
      .replace(/（全英文）|\(全英文\)/g,'')
      .replace(/[\s\-–—_·:：|｜,，.。()（）\[\]【】]/g,'');
  }
  function pibbTitleCore(title,course){
    let text=String(title||'').trim();
    const rawCourse=String(course||'').trim();
    if(rawCourse){
      const cleanCourse=rawCourse.replace(/（全英文）|\(全英文\)/g,'').trim();
      const prefixes=[rawCourse,cleanCourse].filter(function(v,index,arr){return v&&arr.indexOf(v)===index;});
      for(const prefix of prefixes){
        if(text.indexOf(prefix)===0){
          text=text.slice(prefix.length).replace(/^[\s\-–—_·:：|｜]+/,'');
          break;
        }
      }
    }
    return pibbTitleKey(text);
  }
  function pibbTaskDateKeys(task){
    const values=[];
    [task&&task.date,task&&task.deadline].forEach(function(value){
      const day=String(value||'').slice(0,10);
      if(/^\d{4}-\d{2}-\d{2}$/.test(day)&&values.indexOf(day)<0) values.push(day);
    });
    return values;
  }
  function pibbTitlesLikelySame(taskA,taskB){
    if(!taskA||!taskB) return false;
    const titleA=pibbTitleKey(taskA.title);
    const titleB=pibbTitleKey(taskB.title);
    if(titleA&&titleA===titleB) return true;
    const coreA=pibbTitleCore(taskA.title,taskA.course);
    const coreB=pibbTitleCore(taskB.title,taskB.course);
    return !!coreA&&coreA===coreB;
  }
  function pibbTaskMatches(taskA,taskB){
    if(!taskA||!taskB) return false;
    const daysA=pibbTaskDateKeys(taskA);
    const daysB=pibbTaskDateKeys(taskB);
    if(!daysA.length||!daysB.length||!daysA.some(function(day){return daysB.indexOf(day)>=0;})) return false;
    return pibbTitlesLikelySame(taskA,taskB);
  }
  const ICS_COURSE_NOISE=/^(作业|考试|实验|课程|其他|未分类|默认|全部|assignment|homework|exam|quiz|test|lab|paper|essay|report|project|due|deadline|calendar|日历|pibb|blackboard)$/i;
  function icsCleanCourse(value){
    let v=icsPlainText(value).replace(/\s+/g,' ').trim();
    v=v.replace(/^[\[【(（"'“”‘’]+/,'').replace(/[\]】)）"'“”‘’]+$/,'').trim();
    v=v.replace(/^(?:课程|科目|课程名称|course(?:\s*name)?|class(?:\s*name)?|subject)\s*[:：\-–—]\s*/i,'').trim();
    if(!v||v.length<2||v.length>50) return '';
    if(ICS_COURSE_NOISE.test(v)) return '';
    if(/^\d{1,2}[:：]\d{2}/.test(v)) return '';
    if(/^(?:第?\s*\d+\s*周|week\s*\d+|due\s*\d*|deadline)$/i.test(v)) return '';
    if(/^(?:assignment|homework|作业|考试|实验|quiz|lab|paper|essay|report|project)\s*[-#]?\s*\d*$/i.test(v)) return '';
    return v;
  }
  function icsLabeledCourse(value){
    const text=icsPlainText(value);
    if(!text) return '';
    const m=/(?:^|[\n;|])\s*(?:课程|科目|课程名称|course(?:\s*name)?|class(?:\s*name)?|subject)\s*[:：]\s*([^\n;|·]{2,60})/i.exec(text);
    return m?icsCleanCourse(m[1]):'';
  }
  function icsCourseFromSummary(summary){
    if(!summary) return '';
    let m=/^\s*[\[【(（]\s*([^\]】)）]{2,40})\s*[\]】)）]\s*(?:[-–—:：|]\s*)?(.+)$/.exec(summary);
    if(m){const c=icsCleanCourse(m[1]);if(c)return c;}
    m=/[（(]\s*([^)）]{2,40})\s*[)）]\s*$/.exec(summary);
    if(m){const c=icsCleanCourse(m[1]);if(c)return c;}
    const parts=summary.split(/\s*[|｜·•]\s*|\s+[-–—]\s+|\s*[:：]\s*/).map(function(s){return s.trim();}).filter(Boolean);
    if(parts.length<2) return '';
    const generic=function(s){return /(?:assignment|homework|作业|考试|实验|quiz|lab|paper|essay|report|project|due|deadline)/i.test(s);};
    const left=icsCleanCourse(parts[0]);
    const right=icsCleanCourse(parts[parts.length-1]);
    if(left&&!generic(parts[0])) return left;
    if(right&&!generic(parts[parts.length-1])) return right;
    return '';
  }
  function icsFindCourse(event,summary,desc,location,categories){
    const direct=['COURSE','X-COURSE','X-BLACKBOARD-COURSE','X-BB-COURSE','X-COURSENAME','X-COURSE-NAME','X-CLASS','X-SUBJECT'];
    for(let i=0;i<direct.length;i++){
      const prop=event[direct[i]];
      if(prop){const c=icsCleanCourse(prop.value);if(c)return c;}
    }
    const keys=Object.keys(event);
    for(let i=0;i<keys.length;i++){
      if(direct.indexOf(keys[i])>=0) continue;
      if(/(?:COURSE|CLASS|SUBJECT)/i.test(keys[i])){
        const c=icsCleanCourse(event[keys[i]]&&event[keys[i]].value);
        if(c)return c;
      }
    }
    let c=icsLabeledCourse(desc)||icsLabeledCourse(event['X-ALT-DESC']&&event['X-ALT-DESC'].value)||icsLabeledCourse(event.COMMENT&&event.COMMENT.value);
    if(c)return c;
    c=icsCourseFromSummary(summary);
    if(c)return c;
    const cats=String(categories||'').split(/[,;，；]/);
    for(let i=0;i<cats.length;i++){
      c=icsCleanCourse(cats[i]);
      if(c)return c;
    }
    c=icsLabeledCourse(location);
    return c||'';
  }
  function icsEventToTask(event,source){
    const summary=icsPlainText(event.SUMMARY&&event.SUMMARY.value).replace(/\s+/g,' ').trim();
    if(!summary) return null;
    if(event.STATUS&&String(event.STATUS.value).toUpperCase()==='CANCELLED') return null;
    const start=parseIcsPropDate(event.DTSTART||event.DUE);
    const end=parseIcsPropDate(event.DTEND);
    if(!start) return null;
    const startTime=start.allDay?'':start.time;
    let endTime='';
    let deadlineDate=start.date;
    let deadlineTime=start.allDay?'23:59':start.time;
    if(end&&!start.allDay){
      if(end.date===start.date){
        endTime=end.time;
        deadlineTime=end.time||start.time;
      }else{
        deadlineDate=end.date;
        deadlineTime=end.time||'23:59';
      }
    }
    const desc=icsPlainText(event.DESCRIPTION&&event.DESCRIPTION.value);
    const location=icsPlainText(event.LOCATION&&event.LOCATION.value);
    const categories=icsPlainText(event.CATEGORIES&&event.CATEGORIES.value);
    const course=icsFindCourse(event,summary,desc,location,categories);
    const hay=(summary+' '+desc+' '+categories+' '+course).toLowerCase();
    let category='课程';
    if(/作业|homework|assignment|problem set|paper|essay|report|论文|报告|习题|project/.test(hay)) category='作业';
    else if(/考试|exam|quiz|midterm|final|测验/.test(hay)) category='考试';
    else if(/实验|lab/.test(hay)) category='实验';
    const uid=String((event.UID&&event.UID.value)||'').trim();
    const externalId=(uid||(summary+'|'+start.date+'|'+start.time)).slice(0,160);
    const noteParts=[];
    if(course) noteParts.push('课程：'+course);
    let descText=desc.replace(/^(?:课程|科目|课程名称|course(?:\s*name)?|class(?:\s*name)?|subject)\s*[:：]\s*/i,'').trim();
    if(course&&descText.indexOf(course)===0){
      descText=descText.slice(course.length).replace(/^[\s·:：\-–—]+/,'').trim();
    }
    descText=descText.replace(/\s*\n+\s*/g,' ').trim();
    if(descText) noteParts.push(descText);
    if(location) noteParts.push('地点：'+location);
    const links=icsExtractLinks(descText,event.URL||event['X-URL']);
    return normalizeTask({
      id:'cal-'+icsHash(externalId),
      title:summary,
      date:start.date,
      startTime:startTime,
      endTime:endTime,
      deadline:deadlineDate+'T'+deadlineTime,
      category:category,
      priority:1,
      course:course,
      note:noteParts.join(' · ').slice(0,300),
      body:descText.slice(0,1500),
      links:links,
      reminderMinutes:start.allDay?1440:60,
      source:source,
      externalId:externalId
    });
  }
  function importICSText(text,options){
    const opts=Object.assign({source:'ics',silent:false,closeDialog:false},options||{});
    const rawEvents=parseIcsEvents(text);
    const cleanedThrough=loadCleanedThrough();
    const cleanedIds=loadCleanedIds();
    const incoming=rawEvents.map(function(event){return icsEventToTask(event,opts.source);}).filter(Boolean).filter(function(task){
      if(task.externalId&&cleanedIds.has(task.externalId)) return false;
      if(cleanedThrough&&task.deadline&&task.deadline.slice(0,10)<cleanedThrough) return false;
      return true;
    });
    if(!incoming.length){
      if(!opts.silent) showToast(rawEvents.length?'没有新的日程':'没有读到日历事件',rawEvents.length?'这些事件已经清理过，或发生在清理日之前。':'请确认这是 PIBB 导出的 .ics 文件，并且里面包含作业截止日期。',{icon:rawEvents.length?'check':'alert'});
      return {added:0,updated:0,skipped:rawEvents.length,total:0};
    }
    let added=0,updated=0,bridgeSkipped=0;
    incoming.forEach(function(task){
      let index=tasks.findIndex(function(t){return t.externalId&&t.externalId===task.externalId;});
      if(index<0) index=tasks.findIndex(function(t){return t.id===task.id;});
      if(index>=0){
        const old=tasks[index];
        if(old.pibbContentId){
          bridgeSkipped++;
          return;
        }
        const effectiveCourse=task.course||old.course||'';
        const noteBody=stripCourseNote(task.note||old.note||'');
        const effectiveNote=(effectiveCourse?('课程：'+effectiveCourse+(noteBody?' · '+noteBody:'')):noteBody).slice(0,300);
        const next={title:task.title,date:task.date,startTime:task.startTime,endTime:task.endTime,deadline:task.deadline,course:effectiveCourse,note:effectiveNote,category:task.category,source:opts.source,externalId:task.externalId,body:task.body||old.body||'',links:(task.links&&task.links.length)?task.links:(old.links||[])};
        const deadlineChanged=!!(old.deadline&&task.deadline&&old.deadline!==task.deadline);
        const changed=deadlineChanged||['title','date','startTime','endTime','deadline','course','note','category','source','externalId','body'].some(function(key){
          return String(old[key]||'')!==String(next[key]||'');
        })||JSON.stringify(old.links||[])!==JSON.stringify(next.links||[]);
        const merged=Object.assign({},old,next);
        if(deadlineChanged){
          merged.deadlineHistory=(Array.isArray(old.deadlineHistory)?old.deadlineHistory.slice():[]).concat([{from:old.deadline,to:task.deadline,at:Date.now()}]).slice(-20);
          addPibbLog({type:'deadline',title:task.title,from:old.deadline.replace('T',' '),to:task.deadline.replace('T',' ')});
        }
        if(changed) merged.updatedAt=Date.now();
        tasks[index]=normalizeTask(merged)||old;
        if(changed) clearTombstone('tasks',merged.id);
        if(changed) updated++;
      }else{
        const pibbMatch=tasks.find(function(t){
          return t.pibbContentId&&pibbTaskMatches(t,task);
        });
        if(pibbMatch){
          bridgeSkipped++;
          return;
        }
        const duplicate=pibbMatch||tasks.find(function(t){
          return !t.externalId&&pibbTaskMatches(t,task);
        });
        if(duplicate){
          const effectiveCourse=task.course||duplicate.course||'';
          const noteBody=stripCourseNote(task.note||duplicate.note||'');
          const effectiveNote=(effectiveCourse?('课程：'+effectiveCourse+(noteBody?' · '+noteBody:'')):noteBody).slice(0,300);
          const deadlineChanged=!!(duplicate.deadline&&task.deadline&&duplicate.deadline!==task.deadline);
          const oldDeadline=duplicate.deadline;
          const changed=deadlineChanged||duplicate.course!==effectiveCourse||duplicate.note!==effectiveNote||String(duplicate.body||'')!==String(task.body||'');
          duplicate.source=opts.source;
          duplicate.externalId=task.externalId;
          if(changed){
            duplicate.deadline=task.deadline;
            duplicate.startTime=task.startTime;
            duplicate.endTime=task.endTime;
            duplicate.course=effectiveCourse;
            duplicate.note=effectiveNote;
            duplicate.body=task.body||duplicate.body||'';
            duplicate.links=(task.links&&task.links.length)?task.links:(duplicate.links||[]);
            if(deadlineChanged){
              duplicate.deadlineHistory=(Array.isArray(duplicate.deadlineHistory)?duplicate.deadlineHistory.slice():[]).concat([{from:oldDeadline,to:task.deadline,at:Date.now()}]).slice(-20);
              addPibbLog({type:'deadline',title:task.title,from:oldDeadline.replace('T',' '),to:task.deadline.replace('T',' ')});
            }
            duplicate.updatedAt=Date.now();
            clearTombstone('tasks',duplicate.id);
            updated++;
          }
        }else{
          tasks.push(task);
          added++;
        }
      }
    });
    if(added||updated){
      saveTasks(true);
      if(added) addPibbLog({type:'added',title:opts.source==='pibb'?'PIBB 日历':'日历',count:added});
      renderAll();
    }
    if(!opts.silent){
      const label=opts.source==='pibb'?'PIBB 日历':'日历';
      if(added||updated) showToast(label+'已合并','新增 '+added+' 项，更新 '+updated+' 项。',{icon:'check'});
      else showToast('没有新的日程','这些事件已经都在日序里了。',{icon:'check'});
    }
    if(opts.closeDialog&&els.exportDialog&&els.exportDialog.open) els.exportDialog.close();
    return {added:added,updated:updated,bridgeSkipped:bridgeSkipped,skipped:rawEvents.length-incoming.length+bridgeSkipped,total:incoming.length};
  }
  function importICSFile(file){
    if(!file) return;
    const reader=new FileReader();
    reader.onload=function(){
      try{
        importICSText(String(reader.result||''),{source:'ics',closeDialog:true});
      }catch(e){
        showToast('导入失败','这个 .ics 文件无法解析，请换一个文件或先导出 JSON 备份。',{icon:'alert'});
      }
      els.icsFile.value='';
    };
    reader.onerror=function(){
      showToast('读取失败','浏览器没能读取这个文件，请重试。',{icon:'alert'});
      els.icsFile.value='';
    };
    reader.readAsText(file);
  }
