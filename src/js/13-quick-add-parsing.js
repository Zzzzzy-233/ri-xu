  /* ---------------- quick add parsing ---------------- */
  const CN_NUM={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  function cnNumber(value){
    const s=String(value||'').trim();
    if(/^\d+$/.test(s)) return Number(s);
    if(s==='半') return .5;
    if(s==='十') return 10;
    if(s.indexOf('十')>-1){
      const parts=s.split('十');
      return (parts[0]?CN_NUM[parts[0]]||0:1)*10+(parts[1]?CN_NUM[parts[1]]||0:0);
    }
    let n=0;
    for(const ch of s){if(CN_NUM[ch]!=null) n=n*10+CN_NUM[ch];}
    return n;
  }
  function normalizeText(s){
    return String(s||'')
      .replace(/[０-９]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248);})
      .replace(/[：]/g,':')
      .replace(/[–—~～]/g,'-')
      .replace(/[，,]/g,'，')
      .replace(/\s+/g,' ')
      .trim();
  }
  function parseQuick(raw,baseKey){
    let work=normalizeText(raw);
    if(!work) return null;
    const original=work;
    let dateKey=baseKey||todayKey();
    let explicitDate=false;
    let dateSource='';
    let startTime='',endTime='',hasTime=false;
    let implicitPeriod='';
    let reminderMinutes=60;
    let reminderFound=false;
    let priority=1;
    const now=startOfDay(new Date());

    function take(re){
      const m=work.match(re);
      if(!m) return null;
      work=work.slice(0,m.index)+' '+work.slice(m.index+m[0].length);
      return m;
    }
    // 1. full date
    let m=take(/(\d{4})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*[日号]?/);
    if(m){
      dateKey=m[1]+'-'+pad(m[2])+'-'+pad(m[3]);
      explicitDate=true;dateSource='explicit';
    }
    // 2. month/day
    if(!explicitDate){
      m=take(/(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})\s*[日号]?/);
      if(m){
        const nowD=new Date();
        let y=nowD.getFullYear();
        let d=new Date(y,+m[1]-1,+m[2]);
        if(d<startOfDay(nowD)&&(nowD-d)>183*86400000) d=new Date(y+1,+m[1]-1,+m[2]);
        dateKey=toKey(d);explicitDate=true;dateSource='explicit';
      }
    }
    // 3. relative words
    if(!explicitDate){
      m=take(/(大后天|后天|明天|明日|今天|今日|今晚|明晚)/);
      if(m){
        const offsets={今天:0,今日:0,今晚:0,明天:1,明日:1,明晚:1,后天:2,大后天:3};
        dateKey=toKey(addDays(now,offsets[m[1]]||0));
        if(m[1]==='今晚'||m[1]==='明晚') implicitPeriod='晚上';
        explicitDate=true;dateSource='relative';
      }
    }
    // 4. weekdays
    if(!explicitDate){
      m=take(/(下下|下|本|这)?\s*(?:周|星期|礼拜)\s*([一二三四五六日天])/);
      if(m){
        const map={'一':0,'二':1,'三':2,'四':3,'五':4,'六':5,'日':6,'天':6};
        const idx=map[m[2]];
        const mon=startOfWeek(now);
        let target;
        if(m[1]==='下') target=addDays(mon,7+idx);
        else if(m[1]==='下下') target=addDays(mon,14+idx);
        else if(m[1]==='本'||m[1]==='这') target=addDays(mon,idx);
        else{
          target=addDays(mon,idx);
          if(target<now) target=addDays(target,7);
        }
        dateKey=toKey(target);explicitDate=true;dateSource='weekday';
      }
    }
    // 4b. weekend
    if(!explicitDate){
      m=take(/(下下|下|本|这)?\s*周末/);
      if(m){
        const mon=startOfWeek(now);
        let target;
        if(m[1]==='下') target=addDays(mon,12);
        else if(m[1]==='下下') target=addDays(mon,19);
        else if(m[1]==='本'||m[1]==='这') target=addDays(mon,5);
        else{
          target=addDays(mon,5);
          if(target<now) target=addDays(target,7);
        }
        dateKey=toKey(target);explicitDate=true;dateSource='weekend';
      }
    }
    // 5. day of month only
    if(!explicitDate){
      m=take(/(?:^|\s)(\d{1,2})\s*[号日](?=\s|$|[，,。；;])/);
      if(m){
        const nowD=new Date();
        let d=new Date(nowD.getFullYear(),nowD.getMonth(),+m[1]);
        if(d<now) d=new Date(nowD.getFullYear(),nowD.getMonth()+1,+m[1]);
        dateKey=toKey(d);explicitDate=true;dateSource='day';
      }
    }

    // 6. time range
    const rangeRe=/(凌晨|早上|上午|中午|下午|傍晚|晚上|晚|早)?\s*(\d{1,2})\s*(?:(?::\s*(\d{1,2}))|(?:点\s*(半|\d{1,2})?\s*分?))\s*(?:-|到|至)\s*(凌晨|早上|上午|中午|下午|傍晚|晚上|晚|早)?\s*(\d{1,2})\s*(?:(?::\s*(\d{1,2}))|(?:点\s*(半|\d{1,2})?\s*分?))/;
    m=take(rangeRe);
    if(m){
      let p1=m[1]||implicitPeriod,p2=m[5]||p1;
      let h1=+m[2],min1=m[3]!=null?+m[3]:(m[4]==='半'?30:(m[4]?+m[4]:0));
      let h2=+m[6],min2=m[7]!=null?+m[7]:(m[8]==='半'?30:(m[8]?+m[8]:0));
      h1=adjustHour(h1,p1);h2=adjustHour(h2,p2);
      if(h1>=0&&h1<24&&h2>=0&&h2<24&&min1>=0&&min1<60&&min2>=0&&min2<60){
        startTime=pad(h1)+':'+pad(min1);endTime=pad(h2)+':'+pad(min2);hasTime=true;
      }
    }
    // 7. single time
    if(!hasTime){
      const singleRe=/(凌晨|早上|上午|中午|下午|傍晚|晚上|晚|早)?\s*(\d{1,2})\s*(?::\s*(\d{1,2})|点\s*(半|\d{1,2})?\s*分?)/;
      m=take(singleRe);
      if(m){
        let p=m[1]||implicitPeriod;
        let h=+m[2];
        let min=m[3]!=null?+m[3]:(m[4]==='半'?30:(m[4]?+m[4]:0));
        h=adjustHour(h,p);
        if(h>=0&&h<24&&min>=0&&min<60){
          startTime=pad(h)+':'+pad(min);
          hasTime=true;
        }
      }
    }
    // 8. reminder
    m=take(/(?:不|不用|无需)\s*提醒/);
    if(m){reminderMinutes=-1;reminderFound=true;}
    if(!reminderFound){
      m=take(/提前\s*([0-9一二三四五六七八九十两半]+)\s*个?\s*(天|小时|钟头|分钟)\s*(?:提醒|通知)?/);
      if(m){
        const n=cnNumber(m[1]);
        const unit=m[2];
        reminderMinutes=unit==='天'?Math.round(n*1440):(unit==='分钟'?Math.round(n):Math.round(n*60));
        reminderMinutes=Math.max(0,Math.min(reminderMinutes,20160));
        reminderFound=true;
      }else{
        m=take(/提前\s*(?:一点|一会儿)?\s*提醒/);
        if(m){reminderMinutes=60;reminderFound=true;}
      }
    }
    // 9. priority & category
    if(/紧急|很急|急|催/.test(work)) priority=3;
    else if(/重要|关键|必须/.test(work)) priority=2;
    const category=inferCategory(work);

    // 10. clean title
    work=work
      .replace(/(?:截止(?:时间|日期)?|ddl|deadline)\s*[：:]?/ig,' ')
      .replace(/^\s*(?:请|麻烦|帮我|帮忙|记得|提醒我|给我|添加|新增|安排|记一下)\s*/,' ')
      .replace(/[，,\s]*(?:重要|紧急|很急|关键|必须)\s*$/,' ')
      .replace(/([，,；;]\s*)(?:之前|以前|前)(?=\S)/g,'$1')
      .replace(/^\s*(?:之前|以前|前)\s*/,' ')
      .replace(/\s*(?:之前|以前|前)\s*$/,' ')
      .replace(/[，,。；;.!！?？:：、\s]+$/g,'')
      .replace(/\s*([，,。；;！!？?])\s*/g,'$1')
      .replace(/\s+/g,' ')
      .trim();
    let title=work;
    if(!title||/^[，。；;、\s]*$/.test(title)) title=original.trim();
    title=title.replace(/^(?:在|于)\s*/,'').slice(0,80);

    let deadline=dateKey+'T'+(hasTime?(endTime||startTime):'23:59');
    if(!hasTime&&startTime) deadline=dateKey+'T'+startTime;
    // if user explicitly says a single time, use it as deadline and start
    return {
      title:title,
      date:dateKey,
      startTime:startTime,
      endTime:endTime,
      deadline:deadline,
      category:category,
      priority:priority,
      reminderMinutes:reminderMinutes,
      note:'',
      _explicitDate:explicitDate,
      _dateSource:dateSource,
      _hasTime:hasTime,
      _reminderFound:reminderFound
    };
  }
  function adjustHour(h,period){
    if(!period) return h;
    if(/下午|傍晚|晚上|晚/.test(period)&&h<12) return h+12;
    if(/中午/.test(period)&&h<11) return h+12;
    if(/凌晨/.test(period)&&h===12) return 0;
    if(/早上|上午|早/.test(period)&&h===12) return 0;
    return h;
  }
  function inferCategory(text){
    if(/考试|模考|测验|quiz|exam/i.test(text)) return '考试';
    if(/实验|lab|代码|编程|项目|pre|报告/i.test(text)) return '实验';
    if(/论文|作文|作业|复习|阅读|背书|写作|翻译|刷题|预习|习题|题目|做题|第\d+题|\d+\s*题/i.test(text)) return '作业';
    if(/会议|例会|组会|开会|社团|活动|聚会|面试|讨论|meeting/i.test(text)) return '活动';
    if(/课|讲座|上课|网课|seminar|tutorial/i.test(text)) return '课程';
    if(/买|取|快递|医院|看病|跑步|晨跑|健身|体测|打球|运动|吃饭|理发|缴费|洗/i.test(text)) return '生活';
    return '其他';
  }
  function quickSummary(draft){
    const d=parseKey(draft.date);
    const time=draft.startTime?draft.startTime+(draft.endTime?'–'+draft.endTime:'') : '全天';
    const rem=draft.reminderMinutes<0?'不提醒':(draft.reminderMinutes===0?'准时提醒':'提前 '+reminderShort(draft.reminderMinutes).replace('前','').trim()+' 提醒');
    const rel=relativeDay(draft.date);
    const dayPart=rel===mdLabel(d)?rel:rel+' · '+mdLabel(d);
    const dl=parseDateTime(draft.deadline);
    const past=dl&&dl.getTime()<Date.now();
    return dayPart+' '+weekdayShort(d)+' · '+time+' · '+draft.category+' · '+rem+' · 截止 '+(draft.deadline?draft.deadline.slice(11,16):'')+(past?' · 时间已过':'');
  }
  function previewDraft(draft){
    if(!draft) return;
    quickDraft=draft;
    els.previewTitle.textContent=draft.title;
    els.previewMeta.textContent=quickSummary(draft);
    els.quickPreview.hidden=false;
  }
  function clearPreview(){
    quickDraft=null;
    els.quickPreview.hidden=true;
  }
  function handleQuickSubmit(e){
    e.preventDefault();
    const text=els.quickInput.value.trim();
    if(!text){
      els.quickInput.focus();
      return;
    }
    const draft=parseQuick(text,selectedDate);
    if(!draft){
      showToast('还没理解这句话','可以点击「新建日程」手动记录，或换一种说法。',{icon:'alert'});
      return;
    }
    previewDraft(draft);
  }
  function confirmQuick(){
    if(!quickDraft) return;
    const task=normalizeTask(Object.assign({},quickDraft,{id:uid(),done:false,createdAt:Date.now()}));
    tasks.push(task);
    saveTasks();
    const date=task.date;
    clearPreview();
    els.quickInput.value='';
    courseFilter='';
    selectDate(date);
    showToast('已加入日程',relativeDay(date)+' · '+task.title,{icon:'check'});
    window.setTimeout(checkReminders,500);
  }
