  /* ---------------- notifications ---------------- */
  function showSystemNotification(title,body,tag){
    if(typeof Notification==='undefined'||Notification.permission!=='granted') return;
    const options={
      body:body||'',
      tag:tag||'rixu',
      icon:'icons/icon-192.png',
      badge:'icons/icon-192.png',
      data:{url:'./日序.html'}
    };
    const fallback=function(){
      try{new Notification(title,{body:options.body,tag:options.tag,icon:options.icon});}catch(e){}
    };
    try{
      if(navigator.serviceWorker&&navigator.serviceWorker.ready){
        navigator.serviceWorker.ready.then(function(reg){
          if(reg&&typeof reg.showNotification==='function'){
            return reg.showNotification(title,options).catch(fallback);
          }
          fallback();
        }).catch(fallback);
        return;
      }
    }catch(e){}
    fallback();
  }
  function updateNotifyButton(){
    const supported=typeof Notification!=='undefined';
    const granted=supported&&Notification.permission==='granted';
    [els.notifyBtn,els.notifyBtn2].forEach(function(btn){
      if(!btn) return;
      btn.classList.toggle('is-on',granted);
      btn.title=granted?'浏览器提醒已开启':'开启 DDL 提醒';
      btn.setAttribute('aria-label',btn.title);
    });
  }
  async function enableNotifications(){
    if(typeof Notification==='undefined'){
      showToast('这个浏览器不支持系统通知','可以导出 .ics 到手机日历，提醒会更可靠。',{icon:'alert',action:'导出日历',onAction:openExport});
      return;
    }
    if(Notification.permission==='granted'){
      updateNotifyButton();
      showToast('提醒已经开着','页面开着时，到点会在右下角提醒你。想更稳一点，可导出到手机日历。',{icon:'bell'});
      return;
    }
    if(Notification.permission==='denied'){
      showToast('通知权限被拒绝了','请在浏览器的站点设置里重新允许通知，或导出 .ics 使用系统日历提醒。',{icon:'alert',action:'导出日历',onAction:openExport});
      return;
    }
    try{
      const result=await Notification.requestPermission();
      updateNotifyButton();
      if(result==='granted'){
        showToast('提醒已开启','在 DDL 前，日序会在页面里提醒你。',{icon:'bell'});
        showSystemNotification('日序 · 提醒已开启','到点我会提醒你。','rixu-enabled');
      }else{
        showToast('没有开启通知','也可以导出 .ics 到手机系统日历。',{icon:'alert',action:'导出日历',onAction:openExport});
      }
    }catch(e){
      showToast('通知开启失败','当前环境可能不允许网页通知，建议导出 .ics 到手机日历。',{icon:'alert',action:'导出日历',onAction:openExport});
    }
  }
  function checkReminders(){
    const store=loadNotifyStore();
    const now=Date.now();
    let changed=false;
    const dueNow=[];
    tasks.forEach(function(task){
      if(task.demo||task.done||!task.deadline||Number(task.reminderMinutes)<0) return;
      const dm=deadlineMs(task);
      if(!dm) return;
      const base=task.id+'@'+task.deadline;
      if(now<dm){
        const reminderAt=dm-Number(task.reminderMinutes)*60000;
        if(now>=reminderAt&&!store[base]){
          store[base]=now;changed=true;
          dueNow.push({task:task,overdue:false});
        }
      }else if(now-dm<6*3600000&&now-dm>60000){
        const key=base+'@overdue';
        if(!store[key]){
          store[key]=now;changed=true;
          dueNow.push({task:task,overdue:true});
        }
      }
    });
    if(changed) saveNotifyStore(store);
    dueNow.forEach(function(item){
      const task=item.task;
      const title=item.overdue?'DDL 已经截止':'DDL 快到了';
      const body=task.title+' · '+(item.overdue?'截止于 ':'截止 ')+deadlineAbsolute(task.deadline)+'（'+relativeDeadlineLabel(deadlineMs(task))+'）';
      showToast(title,body,{icon:'bell',action:'看看',onAction:function(){focusTask(task.id);}});
      if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
        showSystemNotification('日序 · '+title,task.title+' · '+deadlineAbsolute(task.deadline),'rixu-'+task.id);
      }
    });
  }
  function clearNotifyKeysForTask(id){
    const store=loadNotifyStore();
    let changed=false;
    Object.keys(store).forEach(function(k){if(k.indexOf(id+'@')===0){delete store[k];changed=true;}});
    if(changed) saveNotifyStore(store);
  }
