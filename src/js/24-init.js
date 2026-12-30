  /* ---------------- init ---------------- */
  function init(){
    cacheEls();
    migrateStorageSchema();
    tombstones=loadTombstones();
    syncConfig=loadSyncConfig();
    tasks=loadTasks();
    if(!RIXU_STORAGE.getItem(STORAGE_KEY)&&tasks.length) saveTasks(true);
    const chatAdded=applyChatUpdates();
    applyExamDetails();
    memos=loadMemos();
    applyMemoUpdates();
    habits=loadHabits();
    habitLogs=loadHabitLogs();
    reviews=loadReviews();
    classSchedule=loadClasses();
    semesterConfig=loadSemester();
    applyTimetablePreset();
    applyKnownTimetableFixes();
    courseMaterials=loadMaterials();
    focusSessions=loadFocusSessions();
    pibbSyncLog=loadPibbLog();
    bindEvents();
    bindPlanningEvents();
    if(typeof bindExamEvents==='function') bindExamEvents();
    renderAll();
    selectedDate=todayKey();
    weekStart=startOfWeek(new Date());
    calCursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);
    calendarDate=startOfDay(parseKey(todayKey()));
    renderAll();
    setView('today');
    initDelight();
    if(typeof bindCalendarEvents==='function') bindCalendarEvents();
    startReviewReminder();
    const pibbBridgeNow=document.getElementById('pibbBridgeNow');
    if(pibbBridgeNow){
      pibbBridgeNow.addEventListener('click',function(){
        const statusEl=document.getElementById('pibbBridgeStatus');
        if(statusEl){
          statusEl.hidden=false;
          statusEl.textContent='PIBB 网页桥：已请求读取，等待 Tampermonkey 脚本响应…';
        }
        showToast('正在读取 PIBB 网页桥','如果已安装最新版脚本，几秒内会在上方显示作业和课程数量。',{icon:'bell',duration:3500});
        document.dispatchEvent(new CustomEvent('rixu:pibb-sync'));
        window.setTimeout(function(){
          if(statusEl&&statusEl.textContent.indexOf('等待 Tampermonkey 脚本响应')!==-1){
            if(window.RIXU&&typeof window.RIXU.reportPIBB==='function'){
              window.RIXU.reportPIBB({error:'没有收到脚本响应，请确认已安装 1.1.5 版脚本并允许访问文件网址'});
            }else{
              statusEl.textContent='PIBB 网页桥：没有收到脚本响应，请确认已安装 1.1.5 版脚本并允许访问文件网址';
            }
            showToast('没有收到脚本响应','请到 Tampermonkey 里把 pibb-日序同步.user.js 更新到 1.1.5，并打开「允许访问文件网址」。',{icon:'alert',duration:6500});
          }
        },6000);
      });
    }
    // 给可选的 PIBB 同步脚本 / 本地工具使用：解析 iCal 并合并，返回新增和更新数量。
    window.RIXU={
      version:'2026-12-data-layer',
      importICS:function(text,options){return importICSText(text,options);},
      importPIBB:function(payload,options){return importPIBB(payload,options);},
      getTasks:function(){return tasks.map(function(task){return Object.assign({},task);});},
      getHabits:function(){return habits.map(function(habit){return Object.assign({},habit);});},
      getReviews:function(){return reviews.map(function(review){return Object.assign({},review);});},
      getClasses:function(){return classSchedule.map(function(cls){return Object.assign({},cls);});},
      getMaterials:function(){return courseMaterials.map(function(mat){return Object.assign({},mat);});},
      getFocusSessions:function(){return focusSessions.map(function(session){return Object.assign({},session);});},
      getSemester:function(){return Object.assign({},semesterConfig);},
      getState:function(){return collectState();},
      getSyncPayload:function(){return serializeState(collectState(),{forSync:true});},
      mergeRemote:function(remoteRaw){return mergeStates(collectState(),remoteRaw);},
      syncNow:function(){return syncNow(false);},
      toast:showToast,
      reportPIBB:function(status){
        const el=document.getElementById('pibbBridgeStatus');
        if(!el) return;
        if(!status){el.hidden=true;el.textContent='';return;}
        if(status.pending){
          el.hidden=false;
          el.textContent='PIBB 网页桥：正在读取当前登录的 PIBB…';
          return;
        }
        if(status.ready){
          el.hidden=false;
          el.textContent='PIBB 网页桥：脚本已连接'+(status.version?'（v'+status.version+'）':'')+'，尚未读取。点击上方按钮读取。';
          return;
        }
        const parts=[];
        if(status.error){
          parts.push('最近一次读取失败：'+String(status.error));
        }else{
          parts.push((Number(status.assignments)||0)+' 项作业');
          if(status.added!==undefined||status.skipped!==undefined){
            const added=Number(status.added)||0;
            const skipped=Number(status.skipped)||0;
            const existing=Number(status.existing)||0;
            const completed=Number(status.completed)||0;
            const open=Math.max(0,existing-completed)+added;
            if(open) parts.push('待办 '+open+' 项');
            if(completed) parts.push('已完成 '+completed+' 项');
            if(skipped) parts.push('跳过 '+skipped+' 项');
          }
          parts.push((Number(status.courses)||0)+' 门课');
          if(status.syncedAt){
            const d=new Date(status.syncedAt);
            if(!isNaN(d.getTime())) parts.push(d.toLocaleString());
          }
          if(status.errors) parts.push(Number(status.errors)+' 个接口请求失败');
        }
        el.hidden=false;
        el.textContent='PIBB 网页桥：'+parts.join(' · ');
      }
    };
    syncReady=true;
    updateSyncBadge();
    if(isSyncConfigured()&&syncConfig.auto){
      window.setTimeout(function(){syncNow(true);},1200);
    }
    if(chatAdded>0){
      window.setTimeout(function(){
        showToast('已加入 '+chatAdded+' 项新日程','新日程已经排进对应日期，打开 DDL 雷达看看。',{icon:'check',duration:5600});
      },700);
    }
    if(EXPORTED){
      els.brandSub.textContent='PHONE EDITION';
      document.title='日序 · 我的日程（手机版）';
    }
    initNativeAndroid();
    updateNotifyButton();
    window.setTimeout(checkReminders,1200);
    window.setInterval(checkReminders,30000);
    window.setInterval(function(){
      if(syncReady&&isSyncConfigured()&&syncConfig.auto&&!document.hidden) syncNow(true);
    },10*60*1000);
    document.addEventListener('visibilitychange',function(){
      if(document.hidden) return;
      checkReminders();
      if(syncReady&&isSyncConfigured()&&syncConfig.auto){
        const last=Number(syncConfig.lastSyncAt)||0;
        if(Date.now()-last>10*60*1000) syncNow(true);
      }
    });
  }

  document.addEventListener('DOMContentLoaded',init);
