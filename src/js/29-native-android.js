  /* ---------------- Android native bridge: notifications + widget ---------------- */
  const NATIVE_SETTINGS_KEY = 'rixu.native.android';
  let nativeSettings = { reminders: true };
  let nativeDebounce = 0;
  let nativeSyncRunning = false;
  let nativeAskedPermission = false;
  let nativeEventsBound = false;
  let nativeLastCount = 0;

  function nativeCapacitor(){
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return null;
    return cap;
  }
  function nativePlugin(){
    var cap = nativeCapacitor();
    return cap && cap.Plugins ? cap.Plugins.RixuNative || null : null;
  }
  function loadNativeSettings(){
    try{
      var raw = RIXU_STORAGE.getItem(NATIVE_SETTINGS_KEY);
      if (raw){
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') nativeSettings.reminders = parsed.reminders !== false;
      }
    }catch(e){}
  }
  function saveNativeSettings(){
    try{ RIXU_STORAGE.setItem(NATIVE_SETTINGS_KEY, JSON.stringify(nativeSettings)); }catch(e){}
  }
  function localDateTimeMs(dateKey, hhmm){
    var d = parseKey(dateKey);
    var p = String(hhmm || '00:00').split(':');
    d.setHours(Number(p[0]) || 0, Number(p[1]) || 0, 0, 0);
    return d.getTime();
  }
  function nativeDateLabel(dateKey){
    var d = parseKey(dateKey);
    var today = todayKey();
    if (dateKey === today) return '今天';
    if (dateKey === toKey(addDays(startOfDay(new Date()), 1))) return '明天';
    return mdLabel(d) + ' ' + weekdayShort(d);
  }
  function nativeUpcomingClasses(days){
    var out = [];
    var today = startOfDay(new Date());
    for (var i = 0; i < days; i++){
      var date = addDays(today, i);
      var key = toKey(date);
      var classes = classesForDay(key);
      for (var j = 0; j < classes.length; j++){
        var cls = classes[j];
        var start = CLASS_TIMES[cls.startPeriod];
        var end = CLASS_TIMES[cls.endPeriod];
        if (!start || !end) continue;
        var startMs = localDateTimeMs(key, start[0]);
        var endMs = localDateTimeMs(key, end[1]);
        out.push({
          date: key, course: cls.course, room: cls.room || '',
          startMs: startMs, endMs: endMs,
          startTime: start[0], endTime: end[1]
        });
      }
    }
    out.sort(function(a, b){ return a.startMs - b.startMs; });
    return out;
  }
  function nativeNextClassPayload(){
    var now = Date.now();
    var upcoming = nativeUpcomingClasses(21);
    var current = null;
    for (var i = 0; i < upcoming.length; i++){
      if (upcoming[i].startMs <= now && upcoming[i].endMs > now){ current = upcoming[i]; break; }
    }
    if (current){
      return {
        label: '正在上课',
        course: current.course,
        timeLine: '至 ' + current.endTime + ' · ' + nativeDateLabel(current.date),
        roomLine: current.room || '地点待定',
        updatedAt: now
      };
    }
    for (var k = 0; k < upcoming.length; k++){
      if (upcoming[k].startMs > now){
        return {
          label: '下一节课',
          course: upcoming[k].course,
          timeLine: nativeDateLabel(upcoming[k].date) + ' ' + upcoming[k].startTime + '–' + upcoming[k].endTime,
          roomLine: upcoming[k].room || '地点待定',
          updatedAt: now
        };
      }
    }
    return {
      label: '下一节课',
      course: '接下来没有课',
      timeLine: '把时间留给重要的事',
      roomLine: '',
      updatedAt: now
    };
  }
  function nativeReminders(){
    var now = Date.now();
    var out = [];
    var seq = 0;
    var classes = nativeUpcomingClasses(10);
    for (var i = 0; i < classes.length; i++){
      var cls = classes[i];
      if (cls.startMs <= now) continue;
      var at = cls.startMs - 15 * 60 * 1000;
      var soon = at <= now + 3000;
      out.push({
        id: 1000 + seq++,
        at: Math.round(soon ? now + 3500 : at),
        title: (soon ? '即将上课 · ' : '上课提醒 · ') + cls.course,
        body: cls.startTime + '–' + cls.endTime + ' · ' + (cls.room || '地点待定') + (soon ? '' : ' · 15 分钟后上课')
      });
    }
    var exams = upcomingExams();
    for (var k = 0; k < exams.length; k++){
      var exam = exams[k];
      if (exam.task && exam.task.demo) continue;
      if (!exam.startTime) continue;
      var startMs = localDateTimeMs(exam.date, exam.startTime);
      if (startMs <= now) continue;
      var before = toKey(addDays(parseKey(exam.date), -1));
      var evening = localDateTimeMs(before, '20:00');
      var base = exam.course || exam.title;
      var detail = exam.startTime + ' 开考 · ' + (exam.room || '地点待定') + (exam.seat ? ' · 座位 ' + exam.seat : '');
      if (evening > now + 5000){
        out.push({ id: 2000 + seq++, at: Math.round(evening), title: '明天考试 · ' + base, body: detail });
      }
      var oneHour = startMs - 3600000;
      if (oneHour > now + 5000){
        out.push({ id: 2000 + seq++, at: Math.round(oneHour), title: '1 小时后考试 · ' + base, body: detail });
      }
    }
    out.sort(function(a, b){ return a.at - b.at; });
    return out.slice(0, 80);
  }
  function nativeSetStatus(text){
    if (els.nativeStatus) els.nativeStatus.textContent = text || '';
  }
  function nativeRenderSettings(){
    if (els.nativeSettingsBox) els.nativeSettingsBox.hidden = !nativeCapacitor();
    if (els.classReminderToggle) els.classReminderToggle.checked = !!nativeSettings.reminders;
  }
  function nativeSync(delay, askPermission){
    if (!nativePlugin()) return;
    if (delay == null) delay = 350;
    if (nativeDebounce) clearTimeout(nativeDebounce);
    nativeDebounce = setTimeout(function(){ nativeSyncNow(!!askPermission); }, delay);
  }
  function nativeSyncNow(askPermission){
    var plugin = nativePlugin();
    if (!plugin || nativeSyncRunning) return;
    nativeSyncRunning = true;
    var payload = nativeNextClassPayload();
    try{
      if (typeof plugin.setWidgetData === 'function'){
        plugin.setWidgetData({ data: JSON.stringify(payload) }).catch(function(){});
      }
    }catch(e){}
    if (!nativeSettings.reminders){
      nativeLastCount = 0;
      nativeSetStatus('上课提醒已关闭');
      try{ if (typeof plugin.cancelClassReminders === 'function') plugin.cancelClassReminders().catch(function(){}); }catch(e){}
      nativeSyncRunning = false;
      return;
    }
    var finish = function(granted){
      if (!granted){
        nativeSetStatus('通知权限未开启，点右侧「系统通知设置」开启');
        nativeSyncRunning = false;
        return;
      }
      var reminders = nativeReminders();
      nativeLastCount = reminders.length;
      try{
        plugin.scheduleClassReminders({ reminders: reminders }).then(function(){ 
          nativeSetStatus(reminders.length ? ('已开启 · 未来 10 天有 ' + reminders.length + ' 个提醒（含考试）') : '已开启 · 未来 10 天没有需要提醒的课程或考试');
          nativeSyncRunning = false;
        }).catch(function(){
          nativeSetStatus('提醒设置失败，请重试');
          nativeSyncRunning = false;
        });
      }catch(e){
        nativeSyncRunning = false;
      }
    };
    var ask = function(){
      if (askPermission && !nativeAskedPermission && typeof plugin.requestNotificationPermission === 'function'){
        nativeAskedPermission = true;
        plugin.requestNotificationPermission().then(function(res){
          finish(!!(res && res.granted));
        }).catch(function(){ finish(false); });
        return;
      }
      if (typeof plugin.getNotificationPermission === 'function'){
        plugin.getNotificationPermission().then(function(res){
          finish(!!(res && res.granted));
        }).catch(function(){ finish(false); });
      }else{
        finish(true);
      }
    };
    try{
      if (typeof plugin.getNotificationPermission === 'function' && !askPermission){
        plugin.getNotificationPermission().then(function(res){
          if (res && res.granted) finish(true);
          else ask();
        }).catch(function(){ ask(); });
      }else{
        ask();
      }
    }catch(e){ nativeSyncRunning = false; }
  }
  function initNativeAndroid(){
    var plugin = nativePlugin();
    if (!plugin){
      if (els.nativeSettingsBox) els.nativeSettingsBox.hidden = true;
      return;
    }
    loadNativeSettings();
    nativeRenderSettings();
    if (!nativeEventsBound){
      nativeEventsBound = true;
      if (els.classReminderToggle){
        els.classReminderToggle.addEventListener('change', function(){
          nativeSettings.reminders = !!els.classReminderToggle.checked;
          saveNativeSettings();
          nativeSync(0, nativeSettings.reminders);
          if (!nativeSettings.reminders) showToast('上课提醒已关闭', {actionText:'打开', onAction:function(){
            nativeSettings.reminders = true; saveNativeSettings(); nativeRenderSettings(); nativeSync(0, true);
          }});
          else showToast('已开启上课提醒');
        });
      }
      if (els.nativeNotifySettingsBtn){
        els.nativeNotifySettingsBtn.addEventListener('click', function(){
          try{ if (typeof plugin.openNotificationSettings === 'function') plugin.openNotificationSettings().catch(function(){}); }catch(e){}
        });
      }
      if (els.nativePinWidgetBtn){
        els.nativePinWidgetBtn.addEventListener('click', function(){
          var done = function(res){
            if (res && res.supported) showToast('已打开系统「固定小组件」面板');
            else showToast('这台桌面不支持直接固定：长按桌面空白处 → 小组件 → 日序', {duration:4200});
          };
          try{
            if (typeof plugin.pinWidget === 'function') plugin.pinWidget().then(done).catch(function(){ done(null); });
            else done(null);
          }catch(e){ done(null); }
        });
      }
      document.addEventListener('visibilitychange', function(){
        if (!document.hidden) nativeSync(120, false);
      });
    }
    nativeSetStatus(nativeSettings.reminders ? '正在设置提醒…' : '上课提醒已关闭');
    nativeSync(500, nativeSettings.reminders);
  }
  function nativeSyncSoon(){
    if (nativePlugin()) nativeSync(450, false);
  }
