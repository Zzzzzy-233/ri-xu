  /* ---------------- semester timetable & course hub data ---------------- */
  function parseWeeks(input){
    const out=new Set();
    const raw=String(input||'').trim();
    const tokens=raw.replace(/[，;；、\s]+/g,',').split(',').filter(Boolean);
    tokens.forEach(function(token){
      const m=token.match(/^(\d{1,2})\s*(?:[-~至]\s*(\d{1,2}))?\s*(单|双)?$/);
      if(!m) return;
      let a=Number(m[1]); let b=m[2]?Number(m[2]):a; const parity=m[3]||'';
      if(a>b){const t=a;a=b;b=t;}
      b=Math.min(b,30);
      for(let w=a;w<=b;w++){
        if(parity==='单'&&w%2===0) continue;
        if(parity==='双'&&w%2!==0) continue;
        out.add(w);
      }
    });
    if(!out.size){for(let w=1;w<=17;w++) out.add(w);}
    return Array.from(out).sort(function(a,b){return a-b;});
  }
  function weeksLabel(weeks){
    const arr=Array.isArray(weeks)?weeks.slice().sort(function(a,b){return a-b;}):[];
    if(!arr.length) return '';
    const parts=[];
    let start=arr[0]; let prev=arr[0];
    for(let i=1;i<=arr.length;i++){
      const n=arr[i];
      if(n===prev+1){prev=n;continue;}
      parts.push(start===prev?String(start):(start+'-'+prev));
      start=n;prev=n;
    }
    return parts.join('、')+' 周';
  }
  function normalizeClass(raw){
    if(!raw||typeof raw!=='object') return null;
    const course=String(raw.course||'').trim().slice(0,60);
    if(!course) return null;
    const weekday=Math.min(7,Math.max(1,Number(raw.weekday)||1));
    const start=Math.min(12,Math.max(1,Number(raw.startPeriod)||1));
    const end=Math.min(12,Math.max(start,Number(raw.endPeriod)||start));
    const created=Number(raw.createdAt)||Date.now();
    return {
      id:String(raw.id||uid()),
      course:course,
      weekday:weekday,
      startPeriod:start,
      endPeriod:end,
      weeks:weeksLabel(parseWeeks(raw.weeks)),
      room:String(raw.room||'').slice(0,60),
      teacher:String(raw.teacher||'').slice(0,40),
      createdAt:created,
      updatedAt:Number(raw.updatedAt)||created
    };
  }
  function classInWeek(cls,week){
    const weeks=parseWeeks(cls.weeks);
    return weeks.indexOf(Number(week))!==-1;
  }
  function semesterWeekNumber(date){
    const start=parseKey(semesterConfig&&semesterConfig.start?semesterConfig.start:DEFAULT_SEMESTER.start);
    const target=startOfDay(date||new Date());
    const diff=Math.round((startOfWeek(target)-startOfWeek(start))/(7*86400000));
    return diff+1;
  }
  function semesterWeekStart(week){
    const start=parseKey(semesterConfig&&semesterConfig.start?semesterConfig.start:DEFAULT_SEMESTER.start);
    return addDays(startOfWeek(start),(Number(week)-1)*7);
  }
  function classTimeLabel(cls){
    const a=CLASS_TIMES[cls.startPeriod], b=CLASS_TIMES[cls.endPeriod];
    if(!a||!b) return '';
    return a[0]+'–'+b[1];
  }
  function classPeriodLabel(cls){
    return (cls.startPeriod===cls.endPeriod?('第 '+cls.startPeriod+' 节'):('第 '+cls.startPeriod+'-'+cls.endPeriod+' 节'));
  }
  function classesForDay(dateKey){
    const d=parseKey(dateKey);
    const wd=(d.getDay()||7);
    const week=semesterWeekNumber(d);
    return classSchedule.filter(function(c){return c.weekday===wd&&classInWeek(c,week);})
      .sort(function(a,b){return a.startPeriod-b.startPeriod;});
  }
  function loadClasses(){
    try{
      const raw=RIXU_STORAGE.getItem(CLASS_KEY);
      if(raw){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)&&parsed.length) return parsed.map(normalizeClass).filter(Boolean);
      }
    }catch(e){}
    const seed=getStateSeed();
    if(seed&&seed.classes.length) return seed.classes;
    const seeded=DEFAULT_CLASSES.map(normalizeClass).filter(Boolean);
    try{RIXU_STORAGE.setItem(CLASS_KEY,JSON.stringify(seeded));}catch(e){}
    return seeded;
  }
  function saveClasses(){
    try{RIXU_STORAGE.setItem(CLASS_KEY,JSON.stringify(classSchedule));}catch(e){}
    if(!applyingSync) scheduleAutoSync();
  }
  function loadSemester(){
    try{
      const raw=RIXU_STORAGE.getItem(SEMESTER_KEY);
      if(raw){
        const parsed=JSON.parse(raw);
        if(parsed&&/^\d{4}-\d{2}-\d{2}$/.test(parsed.start||'')){
          return normalizeSemesterValue(parsed);
        }
      }
    }catch(e){}
    const seed=getStateSeed();
    if(seed&&seed.semester) return normalizeSemesterValue(seed.semester);
    return Object.assign({},DEFAULT_SEMESTER);
  }
  function saveSemester(){
    try{RIXU_STORAGE.setItem(SEMESTER_KEY,JSON.stringify(semesterConfig));}catch(e){}
    if(!applyingSync) scheduleAutoSync();
  }
  function applyTimetablePreset(){ return false; }
  function readSemesterArchive(){
    try{
      const raw=RIXU_STORAGE.getItem(SEMESTER_ARCHIVE_KEY);
      const parsed=raw?JSON.parse(raw):{};
      return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
    }catch(e){return {};}
  }
  function semesterPresetTarget(){
    const start=normalizeSemesterValue(semesterConfig).start;
    return start===NEXT_SEMESTER.start?DEFAULT_SEMESTER:NEXT_SEMESTER;
  }
  function semesterPresetClasses(start){
    const archive=readSemesterArchive();
    const saved=archive[start];
    if(saved&&Array.isArray(saved.classes)&&saved.classes.length) return saved.classes.map(normalizeClass).filter(Boolean);
    const preset=start===NEXT_SEMESTER.start?NEXT_DEFAULT_CLASSES:DEFAULT_CLASSES;
    return preset.map(normalizeClass).filter(Boolean);
  }
  function switchSemesterPreset(){
    const current=normalizeSemesterValue(semesterConfig);
    const target=semesterPresetTarget();
    const archive=readSemesterArchive();
    archive[current.start]={semester:current,classes:classSchedule.map(normalizeClass).filter(Boolean)};
    const nextClasses=semesterPresetClasses(target.start);
    RIXU_STORAGE.setItem(SEMESTER_ARCHIVE_KEY,JSON.stringify(archive));
    semesterConfig=Object.assign({},target,{updatedAt:Date.now()});
    classSchedule=nextClasses.map(function(c){return normalizeClass(Object.assign({},c,{createdAt:c.createdAt||Date.now(),updatedAt:Date.now()}));}).filter(Boolean);
    RIXU_STORAGE.setItem(SEMESTER_KEY,JSON.stringify(semesterConfig));
    RIXU_STORAGE.setItem(CLASS_KEY,JSON.stringify(classSchedule));
    scheduleWeekOffset=0;
    if(typeof scheduleAutoSync==='function'&&!applyingSync) scheduleAutoSync();
    return target;
  }
  function applyKnownTimetableFixes(){ return false; }
  function normalizeMaterial(raw){
    if(!raw||typeof raw!=='object') return null;
    const title=String(raw.title||'').trim().slice(0,80);
    if(!title) return null;
    const created=Number(raw.createdAt)||Date.now();
    return {
      id:String(raw.id||uid()),
      course:String(raw.course||'').slice(0,60),
      title:title,
      type:['资料','课件','作业链接','考试范围','错题','公式','备忘','其他'].includes(raw.type)?raw.type:'资料',
      url:String(raw.url||'').slice(0,500),
      note:String(raw.note||'').slice(0,300),
      createdAt:created,
      updatedAt:Number(raw.updatedAt)||created
    };
  }
  function loadMaterials(){
    try{
      const raw=RIXU_STORAGE.getItem(MATERIAL_KEY);
      if(raw){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) return parsed.map(normalizeMaterial).filter(Boolean);
      }
    }catch(e){}
    const seed=getStateSeed();
    if(seed) return seed.materials;
    return [];
  }
  function saveMaterials(){
    try{RIXU_STORAGE.setItem(MATERIAL_KEY,JSON.stringify(courseMaterials));}catch(e){}
    if(!applyingSync) scheduleAutoSync();
  }
  function loadTasks(){
    try{
      const raw=RIXU_STORAGE.getItem(STORAGE_KEY);
      if(raw){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) return parsed.map(normalizeTask).filter(Boolean);
      }
    }catch(e){/* corrupted storage falls through */}
    const seed=getStateSeed();
    if(seed) return seed.tasks;
    return makeDemo().map(normalizeTask).filter(Boolean);
  }
  function applyChatUpdates(){
    if(!CHAT_UPDATES.length) return 0;
    let applied=[];
    try{
      const parsed=JSON.parse(RIXU_STORAGE.getItem(CHAT_APPLIED_KEY)||'[]');
      if(Array.isArray(parsed)) applied=parsed;
    }catch(e){}
    const appliedSet=new Set(applied);
    const existingIds=new Set(tasks.map(t=>t.id));
    let added=0;
    CHAT_UPDATES.forEach(function(update){
      if(existingIds.has(update.id)){appliedSet.add(update.id);return;}
      if(appliedSet.has(update.id)) return;
      const task=normalizeTask(update);
      if(task){
        const seed=Number(update.createdAt)||SYNC_SEED_AT;
        task.createdAt=seed;
        task.updatedAt=Number(update.updatedAt)||seed;
      }
      if(task){
        tasks.push(task);
        existingIds.add(task.id);
        appliedSet.add(task.id);
        added++;
      }
    });
    try{RIXU_STORAGE.setItem(CHAT_APPLIED_KEY,JSON.stringify(Array.from(appliedSet)));}catch(e){}
    if(added) saveTasks(true);
    return added;
  }
  function applyExamDetails(){
    if(RIXU_STORAGE.getItem(EXAM_DETAIL_KEY)==='1') return 0;
    let changed=0;
    EXAM_DETAIL_UPDATES.forEach(function(update){
      const task=tasks.find(function(t){return t.id===update.id;});
      if(!task) return;
      if(update.oldTitle&&task.title===update.oldTitle&&update.title&&task.title!==update.title){
        task.title=update.title;
        changed++;
      }
      if(task.note.indexOf('课程代码：')<0||task.note.indexOf('座位号：')<0){
        task.note=update.note;
        changed++;
      }
    });
    try{RIXU_STORAGE.setItem(EXAM_DETAIL_KEY,'1');}catch(e){}
    if(changed) saveTasks(true);
    return changed;
  }
  function normalizeMemo(raw){
    if(!raw||typeof raw!=='object') return null;
    const text=String(raw.text||'').trim();
    if(!text) return null;
    const created=Number(raw.createdAt)||Date.now();
    return {
      id:String(raw.id||('m'+Date.now().toString(36)+Math.random().toString(36).slice(2,6))),
      text:text.slice(0,300),
      done:!!raw.done,
      createdAt:created,
      updatedAt:Number(raw.updatedAt)||created
    };
  }
  function loadMemos(){
    try{
      const raw=RIXU_STORAGE.getItem(MEMO_STORAGE_KEY);
      if(raw!==null){
        const parsed=JSON.parse(raw);
        if(Array.isArray(parsed)) return parsed.map(normalizeMemo).filter(Boolean);
      }
    }catch(e){/* corrupted memo storage falls through */}
    const seed=getStateSeed();
    if(seed) return seed.memos;
    return [];
  }
  function applyMemoUpdates(){
    if(!MEMO_UPDATES.length) return 0;
    let applied=[];
    try{
      const parsed=JSON.parse(RIXU_STORAGE.getItem(MEMO_APPLIED_KEY)||'[]');
      if(Array.isArray(parsed)) applied=parsed;
    }catch(e){}
    const appliedSet=new Set(applied);
    const existingIds=new Set(memos.map(m=>m.id));
    let added=0;
    MEMO_UPDATES.forEach(function(update){
      if(existingIds.has(update.id)){appliedSet.add(update.id);return;}
      if(appliedSet.has(update.id)) return;
      const memo=normalizeMemo(Object.assign({},update,{createdAt:Number(update.createdAt)||SYNC_SEED_AT,updatedAt:Number(update.updatedAt)||SYNC_SEED_AT}));
      if(memo){
        memos.unshift(memo);
        existingIds.add(memo.id);
        appliedSet.add(memo.id);
        added++;
      }
    });
    try{RIXU_STORAGE.setItem(MEMO_APPLIED_KEY,JSON.stringify(Array.from(appliedSet)));}catch(e){}
    if(added) saveMemos(true);
    return added;
  }
  function saveMemos(silent){
    try{
      RIXU_STORAGE.setItem(MEMO_STORAGE_KEY,JSON.stringify(memos));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }catch(e){
      if(!silent) showToast('无法保存备忘','浏览器可能禁用了本地存储，刷新后这条备忘会丢失。',{icon:'alert'});
      return false;
    }
  }
  function saveTasks(silent){
    try{
      RIXU_STORAGE.setItem(STORAGE_KEY,JSON.stringify(tasks));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }catch(e){
      if(!silent) showToast('无法保存到本地','浏览器可能禁用了本地存储，刷新后这份修改会丢失。',{icon:'alert'});
      return false;
    }
  }
  const TOMBSTONE_KINDS=['tasks','memos','habits','habitLogs','reviews','classes','materials'];
  function emptyTombstones(){const out={};TOMBSTONE_KINDS.forEach(function(k){out[k]={};});return out;}
  function normalizeTombstones(raw){
    const out=emptyTombstones();
    if(!raw||typeof raw!=='object') return out;
    TOMBSTONE_KINDS.forEach(function(kind){
      const src=raw[kind];
      if(!src||typeof src!=='object'||Array.isArray(src)) return;
      Object.keys(src).forEach(function(id){
        const ts=Number(src[id]);
        if(id&&Number.isFinite(ts)&&ts>0) out[kind][id]=ts;
      });
    });
    return out;
  }
  function loadTombstones(){
    try{
      const raw=RIXU_STORAGE.getItem(TOMBSTONE_KEY);
      if(raw!==null) return normalizeTombstones(JSON.parse(raw));
    }catch(e){}
    const seed=getStateSeed();
    if(seed) return seed.tombstones;
    return emptyTombstones();
  }
  function saveTombstones(){
    try{
      RIXU_STORAGE.setItem(TOMBSTONE_KEY,JSON.stringify(tombstones));
      if(!applyingSync) scheduleAutoSync();
      return true;
    }
    catch(e){return false;}
  }
  function markTombstone(kind,id,ts){
    if(!id||!tombstones[kind]) return;
    const stamp=Number(ts)||Date.now();
    tombstones[kind][id]=Math.max(Number(tombstones[kind][id])||0,stamp);
    saveTombstones();
  }
  function clearTombstone(kind,id){
    if(!id||!tombstones[kind]||!tombstones[kind][id]) return;
    delete tombstones[kind][id];
    saveTombstones();
  }
  function loadCleanedThrough(){
    try{
      const value=RIXU_STORAGE.getItem(CLEANED_THROUGH_KEY)||'';
      return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:'';
    }catch(e){return '';}
  }
  function loadCleanedIds(){
    try{
      const parsed=JSON.parse(RIXU_STORAGE.getItem(CLEANED_IDS_KEY)||'[]');
      return new Set(Array.isArray(parsed)?parsed.filter(function(id){return typeof id==='string';}):[]);
    }catch(e){return new Set();}
  }
  function cleanupPastDeadlines(){
    const cutoff=todayKey();
    const targets=tasks.filter(function(task){return task.deadline&&task.deadline.slice(0,10)<=cutoff;});
    if(!targets.length){
      showToast('今天已经清爽了','今天及以前没有可清理的 DDL。',{icon:'check'});
      return;
    }
    askConfirm({
      title:'清理今天及以前的 DDL？',
      message:'将移除 <b>'+targets.length+' 条</b>截止时间在今天或更早的日程，备忘不受影响。<br>PIBB 里这些旧事件之后也不会再被同步回来。',
      okText:'清理 '+targets.length+' 条',
      danger:true
    }).then(function(ok){
      if(!ok) return;
      const cleanedIds=loadCleanedIds();
      targets.forEach(function(task){
        if(task.externalId) cleanedIds.add(task.externalId);
        if(task.pibbContentId) cleanedIds.add(task.pibbContentId);
        if(!task.demo) markTombstone('tasks',task.id);
      });
      const previous=loadCleanedThrough();
      const through=previous&&previous>cutoff?previous:cutoff;
      try{
        RIXU_STORAGE.setItem(CLEANED_THROUGH_KEY,through);
        RIXU_STORAGE.setItem(CLEANED_IDS_KEY,JSON.stringify(Array.from(cleanedIds)));
      }catch(e){}
      tasks=tasks.filter(function(task){return !(task.deadline&&task.deadline.slice(0,10)<=cutoff);});
      saveTasks(true);
      renderAll();
      showToast('已清理 '+targets.length+' 条日程','今天及以前的 DDL 已移出日序。',{icon:'check'});
    });
  }
  function loadNotifyStore(){
    try{return JSON.parse(RIXU_STORAGE.getItem(NOTIFY_STORE)||'{}')||{};}catch(e){return {};}
  }
  function saveNotifyStore(data){
    try{RIXU_STORAGE.setItem(NOTIFY_STORE,JSON.stringify(data));}catch(e){}
  }
  function migrateStorageSchema(){
    const raw=RIXU_STORAGE.getItem(SCHEMA_KEY);
    const current=Number(raw)||0;
    if(current>=SCHEMA_VERSION) return {from:current,to:current};
    // v5：旧版分 key 存储继续按原 key 读取，由各 normalize* 补齐字段；这里记录 schema 版本。
    RIXU_STORAGE.setItem(SCHEMA_KEY,String(SCHEMA_VERSION));
    return {from:current,to:SCHEMA_VERSION};
  }
