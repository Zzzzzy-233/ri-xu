  /* ---------------- GitHub Gist sync ---------------- */
  function emptySyncConfig(){return {gistId:'',token:'',auto:false,lastSyncAt:0};}
  function normalizeGistId(value){
    const raw=String(value||'').trim();
    if(!raw) return '';
    let m=raw.match(/gist\.github\.com\/(?:[^\/\s?#]+\/)?([0-9a-f]{20,64})/i);
    if(m) return m[1];
    m=raw.match(/(?:^|\/)([0-9a-f]{20,64})(?:[\/?#].*)?$/i);
    if(m) return m[1];
    return '';
  }
  function loadSyncConfig(){
    const out=emptySyncConfig();
    try{
      const parsed=JSON.parse(RIXU_STORAGE.getItem(SYNC_CONFIG_KEY)||'{}');
      if(!parsed||typeof parsed!=='object') return out;
      out.gistId=normalizeGistId(parsed.gistId);
      out.token=String(parsed.token||'').trim();
      out.auto=!!parsed.auto;
      out.lastSyncAt=Math.max(0,Number(parsed.lastSyncAt)||0);
    }catch(e){}
    return out;
  }
  function persistSyncConfig(cfg){
    syncConfig=Object.assign(emptySyncConfig(),cfg||{});
    try{
      RIXU_STORAGE.setItem(SYNC_CONFIG_KEY,JSON.stringify(syncConfig));
      updateSyncBadge();
      return true;
    }catch(e){
      return false;
    }
  }
  function isSyncConfigured(cfg){
    const c=cfg||syncConfig;
    return !!(c&&c.gistId&&c.token);
  }
  function syncTimeLabel(ts){
    if(!ts) return '';
    const d=new Date(ts);
    if(isNaN(d.getTime())) return '';
    return (d.getMonth()+1)+'月'+d.getDate()+'日 '+pad(d.getHours())+':'+pad(d.getMinutes());
  }
  function setSyncStatus(text,state){
    if(!els.syncStatus) return;
    els.syncStatus.textContent=text;
    els.syncStatus.dataset.state=state||'';
  }
  function updateSyncBadge(){
    if(!els.syncBtn) return;
    const on=isSyncConfigured();
    els.syncBtn.classList.toggle('is-on',on);
    els.syncBtn.title=on?'GitHub 云同步'+(syncConfig.lastSyncAt?' · 上次 '+syncTimeLabel(syncConfig.lastSyncAt):''):'GitHub 云同步';
  }
  function scheduleAutoSync(){
    if(!syncReady||applyingSync||!isSyncConfigured()||!syncConfig.auto) return;
    if(syncTimer) window.clearTimeout(syncTimer);
    syncTimer=window.setTimeout(function(){syncTimer=null;syncNow(true);},2200);
  }
  function syncFormMessage(msg){
    if(!els.syncError) return;
    els.syncError.textContent=msg||'';
    els.syncError.hidden=!msg;
  }
  function readSyncForm(){
    const rawId=els.syncGistId.value.trim();
    if(!rawId){
      syncFormMessage('先填入 Gist ID 或完整的 Gist 链接。');
      els.syncGistId.focus();
      return null;
    }
    const gistId=normalizeGistId(rawId);
    if(!gistId){
      syncFormMessage('没有识别出 Gist ID。可以直接粘贴 https://gist.github.com/... 的链接。');
      els.syncGistId.focus();
      return null;
    }
    const token=els.syncToken.value.trim();
    if(!token){
      syncFormMessage('还需要填入 GitHub Token（只需要 gist 权限）。');
      els.syncToken.focus();
      return null;
    }
    syncFormMessage('');
    return {gistId:gistId,token:token,auto:!!els.syncAuto.checked,lastSyncAt:Math.max(0,Number(syncConfig.lastSyncAt)||0)};
  }
  function fillSyncForm(){
    if(!els.syncDialog) return;
    els.syncGistId.value=syncConfig.gistId||'';
    els.syncToken.value=syncConfig.token||'';
    els.syncAuto.checked=!!syncConfig.auto;
    syncFormMessage('');
    if(!syncConfig.gistId){
      setSyncStatus('还没有连接 Gist。填入 Gist ID 和 Token，保存后先点「测试连接」。','');
    }else if(!syncConfig.token){
      setSyncStatus('已保存 Gist ID，但还没有 Token。填入 Token 后才能同步。','');
    }else if(syncConfig.lastSyncAt){
      setSyncStatus('上次同步：'+syncTimeLabel(syncConfig.lastSyncAt)+'。点击「立即同步」可再次合并。','');
    }else{
      setSyncStatus('设置已就绪，还没有同步过。建议先点「测试连接」，再点「立即同步」。','');
    }
  }
  function openSyncDialog(){
    if(!els.syncDialog) return;
    if(els.exportDialog&&els.exportDialog.open) els.exportDialog.close();
    fillSyncForm();
    if(els.syncDialog.open) els.syncDialog.close();
    els.syncDialog.showModal();
    window.setTimeout(function(){
      if(syncConfig.token&&syncConfig.gistId) els.syncNowBtn.focus();
      else if(syncConfig.gistId) els.syncToken.focus();
      else els.syncGistId.focus();
    },60);
  }
  function closeSyncDialog(){
    if(els.syncDialog&&els.syncDialog.open) els.syncDialog.close();
  }
  function setSyncBusy(busy){
    ['syncTestBtn','syncNowBtn','syncSave','syncClearBtn'].forEach(function(id){
      if(els[id]) els[id].disabled=!!busy;
    });
  }
  async function githubRequest(cfg,path,options){
    const opts=options||{};
    const headers={
      'Accept':'application/vnd.github+json',
      'Authorization':'Bearer '+cfg.token,
      'X-GitHub-Api-Version':'2022-11-28'
    };
    if(opts.body) headers['Content-Type']='application/json';
    const controller=(typeof AbortController!=='undefined')?new AbortController():null;
    const timer=controller?window.setTimeout(function(){controller.abort();},20000):null;
    let res;
    try{
      res=await fetch('https://api.github.com'+path,{
        method:opts.method||'GET',
        headers:headers,
        body:opts.body?JSON.stringify(opts.body):undefined,
        cache:'no-store',
        signal:controller?controller.signal:undefined
      });
    }catch(e){
      if(timer) window.clearTimeout(timer);
      if(e&&e.name==='AbortError') throw new Error('连接 GitHub 超时，请检查网络后重试。');
      throw new Error('无法连接 GitHub。请检查网络，或确认浏览器允许访问 api.github.com。');
    }
    if(timer) window.clearTimeout(timer);
    if(!res.ok){
      if(res.status===401) throw new Error('Token 无效或已过期，请重新生成后粘贴。');
      if(res.status===403) throw new Error('GitHub 拒绝了请求：Token 可能缺少 gist 权限，或请求太频繁。');
      if(res.status===404) throw new Error('找不到这个 Gist。请检查 Gist ID，以及 Token 是否属于同一账号。');
      if(res.status===422) throw new Error('Gist 内容格式被拒绝，请检查同步文件名是否为 '+SYNC_FILE+'。');
      throw new Error('GitHub 返回错误（HTTP '+res.status+'）。');
    }
    return res.json();
  }
  async function readRemoteState(cfg){
    const gist=await githubRequest(cfg,'/gists/'+encodeURIComponent(cfg.gistId));
    const files=gist&&gist.files?gist.files:{};
    let file=files[SYNC_FILE];
    if(!file){
      const jsonNames=Object.keys(files).filter(function(name){return /\.json$/i.test(name);});
      if(jsonNames.length===1) file=files[jsonNames[0]];
    }
    if(!file) return {gist:gist,raw:null,fileExists:false};
    let content=file.content;
    if(file.truncated&&file.raw_url){
      let rawRes;
      try{
        rawRes=await fetch(file.raw_url,{headers:{'Authorization':'Bearer '+cfg.token},cache:'no-store'});
      }catch(e){
        throw new Error('同步文件较大，读取原始内容时网络失败。');
      }
      if(!rawRes.ok) throw new Error('同步文件较大，但无法读取原始内容（HTTP '+rawRes.status+'）。');
      content=await rawRes.text();
    }
    content=String(content||'').trim();
    if(!content) return {gist:gist,raw:null,fileExists:true};
    let raw;
    try{raw=JSON.parse(content);}catch(e){throw new Error('Gist 中的 '+SYNC_FILE+' 不是有效 JSON，请先检查文件内容。');}
    if(!raw||typeof raw!=='object'||Array.isArray(raw)) throw new Error('同步文件格式不对：顶层应该是一个 JSON 对象。');
    if(raw.app&&raw.app!=='rixu') throw new Error('这个 Gist 文件不是日序生成的同步数据。');
    return {gist:gist,raw:raw,fileExists:true};
  }
  function parseRemotePayload(raw){
    return normalizeState(raw);
  }
  function mergeTombstones(a,b){
    const left=normalizeTombstones(a), right=normalizeTombstones(b), out=emptyTombstones();
    TOMBSTONE_KINDS.forEach(function(kind){
      Object.keys(left[kind]).forEach(function(id){out[kind][id]=left[kind][id];});
      Object.keys(right[kind]).forEach(function(id){
        out[kind][id]=Math.max(Number(out[kind][id])||0,Number(right[kind][id])||0);
      });
    });
    return out;
  }
  function taskStamp(task){return Math.max(0,Number(task&&task.updatedAt)||Number(task&&task.createdAt)||0);}
  function memoStamp(memo){return Math.max(0,Number(memo&&memo.updatedAt)||Number(memo&&memo.createdAt)||0);}
  function habitStamp(habit){return Math.max(0,Number(habit&&habit.updatedAt)||Number(habit&&habit.createdAt)||0);}
  function reviewStamp(review){return Math.max(0,Number(review&&review.updatedAt)||Number(review&&review.createdAt)||0);}
  function mergeSyncState(localTasks,localMemos,localTombs,remoteRaw,localHabits,localHabitLogs,localReviews,localClasses,localMaterials,localSemester,localFocusSessions){
    const remote=parseRemotePayload(remoteRaw);
    const tombs=mergeTombstones(localTombs,remote.tombstones);
    const taskMap=new Map();
    const memoMap=new Map();
    const habitMap=new Map();
    const reviewMap=new Map();
    const classMap=new Map();
    const materialMap=new Map();
    const focusMap=new Map();
    const habitLogsOut={};
    const takeTask=function(task){
      if(!task||task.demo) return;
      const ts=taskStamp(task);
      if((Number(tombs.tasks[task.id])||0)>=ts) return;
      const prev=taskMap.get(task.id);
      if(!prev||ts>taskStamp(prev)) taskMap.set(task.id,task);
    };
    const takeMemo=function(memo){
      if(!memo) return;
      const ts=memoStamp(memo);
      if((Number(tombs.memos[memo.id])||0)>=ts) return;
      const prev=memoMap.get(memo.id);
      if(!prev||ts>memoStamp(prev)) memoMap.set(memo.id,memo);
    };
    const takeHabit=function(habit){
      if(!habit) return;
      const ts=habitStamp(habit);
      if((Number(tombs.habits[habit.id])||0)>=ts) return;
      const prev=habitMap.get(habit.id);
      if(!prev||ts>habitStamp(prev)) habitMap.set(habit.id,habit);
    };
    const takeReview=function(review){
      if(!review) return;
      const ts=reviewStamp(review);
      if((Number(tombs.reviews[review.id])||0)>=ts) return;
      const prev=reviewMap.get(review.weekStart);
      if(!prev||ts>reviewStamp(prev)) reviewMap.set(review.weekStart,review);
    };
    const takeLog=function(habitId,date,value){
      if(!habitId||!isDateKey(date)||!value) return;
      const logId=habitId+'|'+date;
      const ts=Number(value)||1;
      if((Number(tombs.habitLogs[logId])||0)>=ts) return;
      habitLogsOut[habitId]=habitLogsOut[habitId]||{};
      habitLogsOut[habitId][date]=Math.max(Number(habitLogsOut[habitId][date])||0,ts);
    };
    const takeClass=function(cls){
      if(!cls) return;
      const ts=Math.max(0,Number(cls.updatedAt)||Number(cls.createdAt)||0);
      if((Number(tombs.classes[cls.id])||0)>=ts) return;
      const prev=classMap.get(cls.id);
      if(!prev||ts>Math.max(0,Number(prev.updatedAt)||Number(prev.createdAt)||0)) classMap.set(cls.id,cls);
    };
    const takeMaterial=function(mat){
      if(!mat) return;
      const ts=Math.max(0,Number(mat.updatedAt)||Number(mat.createdAt)||0);
      if((Number(tombs.materials[mat.id])||0)>=ts) return;
      const prev=materialMap.get(mat.id);
      if(!prev||ts>Math.max(0,Number(prev.updatedAt)||Number(prev.createdAt)||0)) materialMap.set(mat.id,mat);
    };
    (localTasks||[]).forEach(takeTask);
    remote.tasks.forEach(takeTask);
    (localMemos||[]).forEach(takeMemo);
    remote.memos.forEach(takeMemo);
    (localHabits||[]).forEach(takeHabit);
    remote.habits.forEach(takeHabit);
    (localReviews||[]).forEach(takeReview);
    remote.reviews.forEach(takeReview);
    (localClasses||[]).forEach(takeClass);
    remote.classes.forEach(takeClass);
    (localMaterials||[]).forEach(takeMaterial);
    remote.materials.forEach(takeMaterial);
    Object.keys(localHabitLogs||{}).forEach(function(habitId){
      const logs=localHabitLogs[habitId]||{};
      Object.keys(logs).forEach(function(date){takeLog(habitId,date,logs[date]);});
    });
    Object.keys(remote.habitLogs||{}).forEach(function(habitId){
      const logs=remote.habitLogs[habitId]||{};
      Object.keys(logs).forEach(function(date){takeLog(habitId,date,logs[date]);});
    });
    taskMap.forEach(function(task,id){
      if((Number(tombs.tasks[id])||0)&&taskStamp(task)>(Number(tombs.tasks[id])||0)) delete tombs.tasks[id];
    });
    memoMap.forEach(function(memo,id){
      if((Number(tombs.memos[id])||0)&&memoStamp(memo)>(Number(tombs.memos[id])||0)) delete tombs.memos[id];
    });
    habitMap.forEach(function(habit,id){
      if((Number(tombs.habits[id])||0)&&habitStamp(habit)>(Number(tombs.habits[id])||0)) delete tombs.habits[id];
    });
    reviewMap.forEach(function(review){
      if((Number(tombs.reviews[review.id])||0)&&reviewStamp(review)>(Number(tombs.reviews[review.id])||0)) delete tombs.reviews[review.id];
    });
    Object.keys(habitLogsOut).forEach(function(habitId){
      Object.keys(habitLogsOut[habitId]).forEach(function(date){
        const logId=habitId+'|'+date;
        if((Number(tombs.habitLogs[logId])||0)&&habitLogsOut[habitId][date]>(Number(tombs.habitLogs[logId])||0)) delete tombs.habitLogs[logId];
      });
    });
    classMap.forEach(function(cls,id){
      if((Number(tombs.classes[id])||0)&&Math.max(0,Number(cls.updatedAt)||Number(cls.createdAt)||0)>(Number(tombs.classes[id])||0)) delete tombs.classes[id];
    });
    materialMap.forEach(function(mat,id){
      if((Number(tombs.materials[id])||0)&&Math.max(0,Number(mat.updatedAt)||Number(mat.createdAt)||0)>(Number(tombs.materials[id])||0)) delete tombs.materials[id];
    });
    const takeFocus=function(item){
      if(!item) return;
      const f=normalizeFocusSession(item);
      if(!f) return;
      const old=focusMap.get(f.id);
      if(!old||Number(f.updatedAt||0)>=Number(old.updatedAt||0)) focusMap.set(f.id,f);
    };
    (localFocusSessions||[]).forEach(takeFocus);
    (remote.focusSessions||[]).forEach(takeFocus);
    let semester=normalizeSemesterValue(localSemester);
    if(remote.semester&&Number(remote.semester.updatedAt||0)>Number(semester.updatedAt||0)) semester=remote.semester;
    return {tasks:Array.from(taskMap.values()),memos:Array.from(memoMap.values()),habits:Array.from(habitMap.values()),habitLogs:habitLogsOut,reviews:Array.from(reviewMap.values()),classes:Array.from(classMap.values()),materials:Array.from(materialMap.values()),focusSessions:Array.from(focusMap.values()),semester:semester,tombstones:tombs};
  }
  function normalizeSemesterValue(raw){
    const value=raw&&typeof raw==='object'?raw:{};
    let name=String(value.name||DEFAULT_SEMESTER.name).slice(0,50);
    let start=/^\d{4}-\d{2}-\d{2}$/.test(value.start||'')?value.start:DEFAULT_SEMESTER.start;
    return {
      name:name,
      start:start,
      updatedAt:Number(value.updatedAt)||0
    };
  }
  let stateSeedCache=null;
  let stateSeedResolved=false;
  function getStateSeed(){
    if(stateSeedResolved) return stateSeedCache;
    stateSeedResolved=true;
    const el=document.getElementById('rixuStateSeed');
    if(!el) return null;
    try{stateSeedCache=normalizeState(JSON.parse(el.textContent||'{}'));}catch(e){stateSeedCache=null;}
    return stateSeedCache;
  }
  function normalizeState(raw){
    const out={schemaVersion:SCHEMA_VERSION,tasks:[],memos:[],habits:[],habitLogs:{},reviews:[],classes:[],materials:[],focusSessions:[],semester:null,tombstones:emptyTombstones()};
    if(!raw) return out;
    if(Array.isArray(raw)){
      out.tasks=raw.map(normalizeTask).filter(Boolean);
      return out;
    }
    if(typeof raw!=='object') return out;
    const src=(raw.data&&typeof raw.data==='object'&&!Array.isArray(raw.data))?raw.data:raw;
    if(Array.isArray(src.tasks)) out.tasks=src.tasks.map(normalizeTask).filter(Boolean);
    if(Array.isArray(src.memos)) out.memos=src.memos.map(normalizeMemo).filter(Boolean);
    if(Array.isArray(src.habits)) out.habits=src.habits.map(normalizeHabit).filter(Boolean);
    if(src.habitLogs) out.habitLogs=normalizeHabitLogs(src.habitLogs);
    if(Array.isArray(src.reviews)) out.reviews=src.reviews.map(normalizeReview).filter(Boolean);
    if(Array.isArray(src.classes)) out.classes=src.classes.map(normalizeClass).filter(Boolean);
    if(Array.isArray(src.materials)) out.materials=src.materials.map(normalizeMaterial).filter(Boolean);
    if(Array.isArray(src.focusSessions)) out.focusSessions=src.focusSessions.map(normalizeFocusSession).filter(Boolean);
    if(src.semester&&typeof src.semester==='object'&&/^\d{4}-\d{2}-\d{2}$/.test(src.semester.start||'')){
      out.semester=normalizeSemesterValue(src.semester);
    }
    out.tombstones=normalizeTombstones(src.tombstones);
    return out;
  }
  function collectState(){
    return {
      schemaVersion:SCHEMA_VERSION,
      tasks:tasks,
      memos:memos,
      habits:habits,
      habitLogs:habitLogs,
      reviews:reviews,
      classes:classSchedule,
      materials:courseMaterials,
      focusSessions:focusSessions,
      semester:semesterConfig,
      tombstones:tombstones
    };
  }
  function serializeState(state,options){
    const opts=options||{};
    const s=normalizeState(state);
    const tasksOut=opts.forSync?s.tasks.filter(function(task){return !task.demo;}):s.tasks;
    const now=new Date().toISOString();
    return {
      app:'rixu',
      appName:'日序 RIXU',
      version:SCHEMA_VERSION,
      schemaVersion:SCHEMA_VERSION,
      updatedAt:now,
      exportedAt:now,
      count:tasksOut.length,
      memoCount:s.memos.length,
      habitCount:s.habits.length,
      reviewCount:s.reviews.length,
      classCount:s.classes.length,
      materialCount:s.materials.length,
      focusSessionCount:s.focusSessions.length,
      tasks:tasksOut,
      memos:s.memos,
      habits:s.habits,
      habitLogs:s.habitLogs,
      reviews:s.reviews,
      classes:s.classes,
      semester:s.semester||normalizeSemesterValue(null),
      materials:s.materials,
      focusSessions:s.focusSessions,
      tombstones:s.tombstones
    };
  }
  function mergeStates(localState,remoteRaw){
    const local=normalizeState(localState);
    return normalizeState(mergeSyncState(
      local.tasks,local.memos,local.tombstones,remoteRaw,
      local.habits,local.habitLogs,local.reviews,local.classes,local.materials,local.semester
      ,local.focusSessions
    ));
  }
  function applyStateSnapshot(state,options){
    const s=normalizeState(state);
    const opts=options||{};
    if(opts.keepDemo!==false){
      const demo=tasks.filter(function(task){return task.demo;});
      tasks=demo.concat(s.tasks.filter(function(task){return !task.demo;}));
    }else{
      tasks=s.tasks.slice();
    }
    memos=s.memos;
    tombstones=s.tombstones;
    habits=s.habits;
    habitLogs=s.habitLogs;
    reviews=s.reviews;
    classSchedule=s.classes;
    courseMaterials=s.materials;
    focusSessions=s.focusSessions;
    semesterConfig=normalizeSemesterValue(s.semester);
  }
  async function testSyncConnection(){
    const cfg=readSyncForm();
    if(!cfg) return false;
    setSyncBusy(true);
    setSyncStatus('正在连接 GitHub…','busy');
    try{
      const remote=await readRemoteState(cfg);
      if(!remote.fileExists){
        setSyncStatus('连接成功，但 Gist 里还没有 '+SYNC_FILE+'。点「立即同步」会自动创建同步文件。','ok');
      }else if(!remote.raw){
        setSyncStatus('连接成功，但 '+SYNC_FILE+' 还是空的。点「立即同步」会写入本机日程。','ok');
      }else{
        const state=parseRemotePayload(remote.raw);
        setSyncStatus('连接成功：远端有 '+state.tasks.length+' 项日程、'+state.classes.length+' 个上课时段、'+state.materials.length+' 条课程资料、'+state.memos.length+' 条备忘、'+state.habits.length+' 个习惯、'+state.reviews.length+' 份复盘。','ok');
      }
      showToast('连接成功','GitHub Gist 可以访问。',{icon:'check'});
      return true;
    }catch(e){
      const msg=(e&&e.message)||'连接失败，请稍后再试。';
      setSyncStatus(msg,'err');
      showToast('连接失败',msg,{icon:'alert',duration:5200});
      return false;
    }finally{
      setSyncBusy(false);
    }
  }
  async function syncNow(silent){
    if(!isSyncConfigured()){
      if(!silent){openSyncDialog();setSyncStatus('先保存 Gist ID 和 Token，再开始同步。','err');}
      return false;
    }
    if(syncing){
      if(!silent) showToast('同步进行中','上一次同步还没结束，请稍等。',{icon:'clock'});
      return false;
    }
    syncing=true;
    setSyncBusy(true);
    setSyncStatus('正在与 GitHub Gist 同步…','busy');
    try{
      const cfg=Object.assign({},syncConfig);
      const remote=await readRemoteState(cfg);
      const merged=mergeStates(collectState(),remote.raw);
      const payload=serializeState(merged,{forSync:true});
      await githubRequest(cfg,'/gists/'+encodeURIComponent(cfg.gistId),{
        method:'PATCH',
        body:{files:{[SYNC_FILE]:{content:JSON.stringify(payload,null,2)}}}
      });
      applyingSync=true;
      const beforeTasks=JSON.stringify(tasks);
      const beforeMemos=JSON.stringify(memos);
      const beforeTombs=JSON.stringify(tombstones);
      const beforeHabits=JSON.stringify(habits);
      const beforeLogs=JSON.stringify(habitLogs);
      const beforeReviews=JSON.stringify(reviews);
      const beforeClasses=JSON.stringify(classSchedule);
      const beforeMaterials=JSON.stringify(courseMaterials);
      const beforeFocus=JSON.stringify(focusSessions);
      const beforeSemester=JSON.stringify(semesterConfig);
      applyStateSnapshot(merged,{keepDemo:true});
      const changed=beforeTasks!==JSON.stringify(tasks)||beforeMemos!==JSON.stringify(memos)||beforeTombs!==JSON.stringify(tombstones)||beforeHabits!==JSON.stringify(habits)||beforeLogs!==JSON.stringify(habitLogs)||beforeReviews!==JSON.stringify(reviews)||beforeClasses!==JSON.stringify(classSchedule)||beforeMaterials!==JSON.stringify(courseMaterials)||beforeFocus!==JSON.stringify(focusSessions)||beforeSemester!==JSON.stringify(semesterConfig);
      if(changed){
        saveTasks(true);
        saveMemos(true);
        saveHabits(true);
        saveHabitLogs(true);
        saveReviews(true);
        saveClasses();
        saveMaterials();
        saveFocusSessions();
        saveSemester();
        saveTombstones();
        renderAll();
      }
      syncConfig.lastSyncAt=Date.now();
      persistSyncConfig(syncConfig);
      setSyncStatus('已同步 · '+syncTimeLabel(syncConfig.lastSyncAt)+'（'+merged.tasks.length+' 项日程，'+merged.classes.length+' 个上课时段，'+merged.materials.length+' 条资料，'+merged.memos.length+' 条备忘，'+merged.habits.length+' 个习惯，'+merged.reviews.length+' 份复盘）','ok');
      if(!silent) showToast('同步完成','日程、课表、资料、备忘、习惯和复盘已与 Gist 合并。',{icon:'check'});
      return true;
    }catch(e){
      const msg=(e&&e.message)||'同步失败，请稍后再试。';
      setSyncStatus(msg,'err');
      if(!silent) showToast('同步失败',msg,{icon:'alert',duration:5200});
      return false;
    }finally{
      syncing=false;
      applyingSync=false;
      setSyncBusy(false);
    }
  }
  function saveSyncForm(showMessage){
    const cfg=readSyncForm();
    if(!cfg) return null;
    if(!persistSyncConfig(cfg)){
      syncFormMessage('设置没能保存：浏览器可能禁用了本地存储。');
      return null;
    }
    if(showMessage){
      showToast('同步设置已保存','Token 只保存在这台设备的当前浏览器里。',{icon:'check'});
      setSyncStatus('设置已保存，可以点「测试连接」确认。','');
    }
    return syncConfig;
  }
  function clearSyncCredentials(){
    askConfirm({
      title:'清除同步凭据？',
      message:'将删除保存在本机的 GitHub Token，并关闭自动同步。<br>Gist 里的同步内容不会删除。',
      okText:'清除凭据',
      danger:true
    }).then(function(ok){
      if(!ok) return;
      const keepId=syncConfig.gistId;
      persistSyncConfig({gistId:keepId,token:'',auto:false,lastSyncAt:0});
      if(els.syncToken) els.syncToken.value='';
      if(els.syncAuto) els.syncAuto.checked=false;
      setSyncStatus('凭据已清除，Gist ID 已保留。','');
      showToast('凭据已清除','这台浏览器里的 Token 已移除。',{icon:'check'});
    });
  }
