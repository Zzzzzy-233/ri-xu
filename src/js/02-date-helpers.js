  /* ---------------- date helpers ---------------- */
  function pad(n){return String(n).padStart(2,'0');}
  function startOfDay(d){const x=new Date(d);x.setHours(0,0,0,0);return x;}
  function parseKey(key){const [y,m,d]=String(key).split('-').map(Number);return new Date(y,m-1,d,0,0,0,0);}
  function toKey(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function todayKey(){return toKey(new Date());}
  function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
  function sameDay(a,b){return toKey(a)===toKey(b);}
  function startOfWeek(d){const x=startOfDay(d);const wd=(x.getDay()||7)-1;return addDays(x,-wd);}
  function parseDateTime(value){
    if(!value) return null;
    const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if(!m) return null;
    return new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5],0,0);
  }
  function deadlineMs(task){
    const d=parseDateTime(task.deadline);
    return d?d.getTime():null;
  }
  function isoWeek(d){
    const date=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
    const dayNum=date.getUTCDay()||7;
    date.setUTCDate(date.getUTCDate()+4-dayNum);
    const yearStart=new Date(Date.UTC(date.getUTCFullYear(),0,1));
    return Math.ceil((((date-yearStart)/86400000)+1)/7);
  }
  function mdLabel(d){return (d.getMonth()+1)+'月'+d.getDate()+'日';}
  function shortDate(d){return (d.getMonth()+1)+'/'+d.getDate();}
  function weekdayShort(d){return '周'+WEEKDAYS[d.getDay()];}
  function greeting(){
    const h=new Date().getHours();
    if(h<5) return '夜深了';
    if(h<9) return '早上好';
    if(h<12) return '上午好';
    if(h<14) return '中午好';
    if(h<18) return '下午好';
    return '晚上好';
  }
  function relativeDay(key){
    const d=startOfDay(new Date());
    const target=parseKey(key);
    const diff=Math.round((target-d)/86400000);
    if(diff===0) return '今天';
    if(diff===1) return '明天';
    if(diff===2) return '后天';
    if(diff===-1) return '昨天';
    if(diff>2&&diff<7){
      const nextWeek=addDays(startOfWeek(new Date()),7);
      if(toKey(startOfWeek(target))===toKey(nextWeek)) return '下'+weekdayShort(target);
      return weekdayShort(target);
    }
    return mdLabel(target);
  }
  function relativeDeadlineLabel(ms){
    const diff=ms-Date.now();
    const abs=Math.abs(diff);
    if(diff<0){
      if(abs<60000) return '刚刚截止';
      return '已逾期 '+durationLabel(abs);
    }
    if(diff<60000) return '即将截止';
    return '剩 '+durationLabel(diff);
  }
  function durationLabel(ms){
    const min=Math.max(1,Math.floor(ms/60000));
    if(min<60) return min+' 分钟';
    const h=Math.floor(min/60);
    if(h<24) return h+' 小时';
    const day=Math.floor(h/24);
    return day+' 天';
  }
  function deadlineAbsolute(deadline){
    const d=parseDateTime(deadline);
    if(!d) return '未设置';
    const t=pad(d.getHours())+':'+pad(d.getMinutes());
    if(sameDay(d,new Date())) return '今天 '+t;
    if(sameDay(d,addDays(new Date(),1))) return '明天 '+t;
    if(d.getFullYear()!==new Date().getFullYear()) return d.getFullYear()+'/'+(d.getMonth()+1)+'/'+d.getDate()+' '+t;
    return (d.getMonth()+1)+'/'+d.getDate()+' '+weekdayShort(d)+' '+t;
  }
  function deadlineClass(task){
    if(!task.deadline) return '';
    const ms=parseDateTime(task.deadline);
    if(!ms) return '';
    const diff=ms.getTime()-Date.now();
    if(diff<0) return 'overdue';
    if(diff<=12*3600000) return 'urgent';
    if(diff<=48*3600000) return 'soon';
    return '';
  }
  function timeText(task){
    if(task.startTime){
      return task.startTime+(task.endTime?' <span class="time-end">– '+escapeHTML(task.endTime)+'</span>':'');
    }
    return '全天';
  }
  function escapeHTML(value){
    return String(value==null?'':value).replace(/[&<>"']/g,function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function uid(){return 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
  function sortTasks(a,b){
    const at=a.startTime||'99:99', bt=b.startTime||'99:99';
    if(at!==bt) return at.localeCompare(bt);
    const ad=deadlineMs(a)||0, bd=deadlineMs(b)||0;
    if(ad!==bd) return ad-bd;
    return (b.priority||1)-(a.priority||1);
  }
