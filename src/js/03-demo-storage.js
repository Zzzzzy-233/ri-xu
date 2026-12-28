  /* ---------------- demo & storage ---------------- */
  function makeDemo(){
    const now=new Date();
    const d0=toKey(now);
    const d1=toKey(addDays(now,1));
    const d2=toKey(addDays(now,2));
    const d3=toKey(addDays(now,3));
    const d4=toKey(addDays(now,4));
    return [
      {id:uid(),title:'晨跑 3 公里',date:d0,startTime:'07:00',endTime:'07:40',deadline:d0+'T08:00',category:'生活',priority:1,note:'绕操场两圈，回来顺路买早餐。',reminderMinutes:-1,done:true,completedAt:now.getTime()-3*3600000,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'高等数学 · 定积分习题',date:d0,startTime:'09:30',endTime:'11:00',deadline:d0+'T23:59',category:'作业',priority:3,note:'课本 P.128 第 3–15 题，重点复盘换元法。',reminderMinutes:120,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'数据结构实验：链表',date:d0,startTime:'14:00',endTime:'15:30',deadline:d1+'T18:00',category:'实验',priority:2,note:'把昨天没跑通的删除节点逻辑补完。',reminderMinutes:1440,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'英语六级听力精听',date:d0,startTime:'19:30',endTime:'20:10',deadline:d0+'T22:30',category:'课程',priority:1,note:'一套真题，精听 Section C。',reminderMinutes:30,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'社团例会',date:d0,startTime:'20:30',endTime:'21:30',deadline:d0+'T20:30',category:'活动',priority:1,note:'带上周活动复盘，地点在活动中心 302。',reminderMinutes:15,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'近代史论文提纲',date:d1,startTime:'10:00',endTime:'11:30',deadline:d3+'T17:00',category:'作业',priority:2,note:'先列三个论点，再各找两个史料。',reminderMinutes:1440,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'英语六级模考',date:d2,startTime:'15:00',endTime:'17:10',deadline:d2+'T17:10',category:'考试',priority:2,note:'按考试时间完整做一套，写作也写。',reminderMinutes:60,done:false,demo:true,createdAt:now.getTime()},
      {id:uid(),title:'大学生体测',date:d4,startTime:'',endTime:'',deadline:d4+'T08:00',category:'生活',priority:1,note:'穿运动鞋，带学生证。',reminderMinutes:1440,done:false,demo:true,createdAt:now.getTime()}
    ];
  }
  function defaultEstimateForCategory(category){
    const map={作业:60,实验:90,考试:90,课程:45,活动:60,生活:30,其他:45};
    return map[category]||45;
  }
  function taskEstimateMinutes(task){
    const n=Number(task&&task.estimateMinutes);
    if(Number.isFinite(n)&&n>=5) return Math.min(480,Math.round(n));
    if(task&&task.startTime&&task.endTime){
      const diff=toMinutes(task.endTime)-toMinutes(task.startTime);
      if(diff>=5) return Math.min(480,diff);
    }
    return defaultEstimateForCategory(task&&task.category);
  }
  function estimateLabel(minutes){
    const m=Math.max(5,Math.round(Number(minutes)||0));
    if(m<60) return m+' 分钟';
    if(m%60===0) return (m/60)+' 小时';
    return (Math.floor(m/60))+' 小时 '+(m%60)+' 分钟';
  }
  function normalizeTask(raw){
    if(!raw||typeof raw!=='object') return null;
    const title=String(raw.title||'').trim();
    const date=/^\d{4}-\d{2}-\d{2}$/.test(raw.date)?raw.date:todayKey();
    if(!title) return null;
    const category=CATEGORIES[raw.category]?raw.category:'其他';
    let estimate=Math.round(Number(raw.estimateMinutes)||0);
    if(!(estimate>=5)){
      if(/^\d{2}:\d{2}$/.test(raw.startTime||'')&&/^\d{2}:\d{2}$/.test(raw.endTime||'')){
        estimate=toMinutes(raw.endTime)-toMinutes(raw.startTime);
      }
      if(!(estimate>=5)) estimate=defaultEstimateForCategory(category);
    }
    estimate=Math.max(5,Math.min(480,estimate));
    const deadline=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw.deadline||'')?raw.deadline:date+'T23:59';
    const created=Number(raw.createdAt)||Date.now();
    const updated=Number(raw.updatedAt)||created;
    const repeat=['daily','weekly','biweekly','monthly'].includes(raw.repeat)?raw.repeat:'';
    let subtasks=[];
    if(Array.isArray(raw.subtasks)){
      subtasks=raw.subtasks.map(function(s){
        if(typeof s==='string') return {text:s.trim().slice(0,160),done:false};
        if(!s||typeof s!=='object') return null;
        const text=String(s.text||'').trim().slice(0,160);
        return text?{text:text,done:!!s.done}:null;
      }).filter(Boolean).slice(0,30);
    }
    let links=[];
    if(Array.isArray(raw.links)){
      links=raw.links.map(function(l){
        if(!l||typeof l!=='object') return null;
        const url=safeTaskUrl(l.url);
        if(!url) return null;
        return {label:String(l.label||'链接').trim().slice(0,40)||'链接',url:url};
      }).filter(Boolean).slice(0,10);
    }
    return {
      id:String(raw.id||uid()),
      title:title.slice(0,80),
      date:date,
      startTime:/^\d{2}:\d{2}$/.test(raw.startTime||'')?raw.startTime:'',
      endTime:/^\d{2}:\d{2}$/.test(raw.endTime||'')?raw.endTime:'',
      deadline:deadline,
      category:category,
      priority:[1,2,3].includes(Number(raw.priority))?Number(raw.priority):1,
      estimateMinutes:estimate,
      course:String(raw.course||'').slice(0,60),
      note:String(raw.note||'').slice(0,300),
      reminderMinutes:Number.isFinite(Number(raw.reminderMinutes))?Number(raw.reminderMinutes):60,
      done:!!raw.done,
      completedAt:raw.done?(Number(raw.completedAt)||Date.now()):null,
      demo:!!raw.demo,
      source:['pibb','ics'].includes(raw.source)?raw.source:'',
      externalId:raw.externalId?String(raw.externalId).slice(0,160):'',
      pibbContentId:raw.pibbContentId?String(raw.pibbContentId).slice(0,160):'',
      body:String(raw.body||'').slice(0,1500),
      deadlineHistory:Array.isArray(raw.deadlineHistory)?raw.deadlineHistory.map(function(h){
        if(!h||typeof h!=='object') return null;
        return {from:String(h.from||'').slice(0,20),to:String(h.to||'').slice(0,20),at:Number(h.at)||Date.now()};
      }).filter(Boolean).slice(-20):[],
      nextStep:String(raw.nextStep||'').trim().slice(0,120),
      subtasks:subtasks,
      links:links,
      repeat:repeat,
      seriesId:raw.seriesId?String(raw.seriesId).slice(0,160):'',
      createdAt:created,
      updatedAt:updated
    };
  }
  function safeTaskUrl(value){
    const raw=String(value||'').trim();
    if(!raw) return '';
    const normalized=/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:('https://'+raw);
    try{
      const url=new URL(normalized);
      if(!/^https?:$/.test(url.protocol)) return '';
      return url.href.slice(0,500);
    }catch(e){return '';}
  }
  function normalizeFocusSession(raw){
    if(!raw||typeof raw!=='object') return null;
    const minutes=Math.max(1,Math.min(240,Math.round(Number(raw.minutes)||0)));
    if(!minutes) return null;
    const startedAt=Number(raw.startedAt)||Date.now();
    const endedAt=Number(raw.endedAt)||startedAt+minutes*60000;
    return {
      id:String(raw.id||('focus-'+startedAt+'-'+Math.random().toString(36).slice(2,7))),
      taskId:String(raw.taskId||''),
      taskTitle:String(raw.taskTitle||'').slice(0,120),
      course:String(raw.course||'').slice(0,60),
      minutes:minutes,
      startedAt:startedAt,
      endedAt:endedAt,
      date:/^\d{4}-\d{2}-\d{2}$/.test(raw.date||'')?raw.date:toKey(new Date(startedAt)),
      demo:!!raw.demo,
      createdAt:Number(raw.createdAt)||startedAt,
      updatedAt:Number(raw.updatedAt)||endedAt
    };
  }
