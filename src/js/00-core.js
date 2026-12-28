/* ---------------- pure core logic (Node-testable) ---------------- */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;}
  else{
    root.RIXU_CORE=Object.assign(root.RIXU_CORE||{},api);
  }
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function mergeIntervals(list){
    const sorted=(list||[]).filter(function(x){return Array.isArray(x)&&x[1]>x[0];})
      .map(function(x){return [x[0],x[1]];})
      .sort(function(a,b){return a[0]-b[0];});
    const out=[];
    sorted.forEach(function(item){
      const last=out[out.length-1];
      if(last&&item[0]<=last[1]) last[1]=Math.max(last[1],item[1]);
      else out.push(item);
    });
    return out;
  }

  function findFreeSlot(busy,startMin,endMin,duration){
    let cursor=Math.ceil(startMin/5)*5;
    if(cursor+duration>endMin) return null;
    for(let i=0;i<busy.length;i++){
      const a=busy[i][0], b=busy[i][1];
      if(b<=cursor) continue;
      if(a>=cursor+duration) break;
      cursor=Math.ceil(b/5)*5;
      if(cursor+duration>endMin) return null;
    }
    return cursor+duration<=endMin?{start:cursor,end:cursor+duration}:null;
  }

  function scoreTask(task, nowMs, todayStr, helpers){
    const deadlineMs=(helpers&&helpers.deadlineMs)||function(){return 0;};
    const estimateMinutes=(helpers&&helpers.estimateMinutes)||function(){return 60;};
    const ms=deadlineMs(task)||0;
    let urgency=0;
    if(ms){
      const diff=ms-nowMs;
      if(diff<0){
        const days=Math.ceil(-diff/86400000);
        urgency=days<=3?84:(days<=7?78:(days<=14?65:50));
      }
      else if(diff<=24*3600000) urgency=75;
      else if(diff<=72*3600000) urgency=58;
      else if(diff<=7*86400000) urgency=40;
      else if(diff<=14*86400000) urgency=22;
      else urgency=8;
    }
    const priority=(Number(task.priority)||1)*10;
    const estimate=estimateMinutes(task);
    const estimateBonus=estimate<=30?4:(estimate<=60?3:(estimate<=90?1:(estimate>180?-3:0)));
    const todayBonus=task.date===todayStr?4:0;
    return urgency+priority+estimateBonus+todayBonus;
  }

  function rankFocusTasks(tasks, nowMs, todayStr, helpers){
    const hasReal=tasks.some(function(t){return !t.demo;});
    const pool=tasks.filter(function(t){return !t.done&&(!hasReal||!t.demo);});
    return pool.map(function(task){return {task:task,score:scoreTask(task,nowMs,todayStr,helpers)};})
      .sort(function(a,b){
        if(b.score!==a.score) return b.score-a.score;
        const deadlineMs=(helpers&&helpers.deadlineMs)||function(){return 0;};
        const da=deadlineMs(a.task)||0, db=deadlineMs(b.task)||0;
        if(da!==db) return da-db;
        return String(a.task.title).localeCompare(String(b.task.title));
      }).map(function(x){return x.task;});
  }

  function completedTasksBetween(tasks, startKey, endKey, toDateKey){
    return (tasks||[]).filter(function(t){
      if(!t.done||!t.completedAt) return false;
      const key=toDateKey(t.completedAt);
      return key>=startKey&&key<=endKey;
    });
  }

  function toMinutes(value){
    const m=/^(\d{1,2}):(\d{2})/.exec(String(value||''));
    if(!m) return 0;
    return Number(m[1])*60+Number(m[2]);
  }

  function suggestPlanSlots(task, options){
    const duration=options.estimateMinutes(task);
    const now=options.now;
    const nowMin=now.getHours()*60+now.getMinutes();
    const deadlineKey=task.deadline?String(task.deadline).slice(0,10):'';
    const deadlineMin=task.deadline&&/^\d{2}:\d{2}$/.test(String(task.deadline).slice(11,16))?toMinutes(task.deadline.slice(11,16)):24*60-1;
    const deadline=options.deadlineMs(task);
    const overdue=deadline&&deadline<options.nowMs;
    const slots=[];
    for(let offset=0;offset<7&&slots.length<3;offset++){
      const dateKey=options.toKey(options.addDays(now,offset));
      if(deadlineKey&&dateKey>deadlineKey) break;
      let latest=22*60+30;
      if(deadlineKey&&dateKey===deadlineKey) latest=Math.min(latest,deadlineMin);
      if(latest<=8*60) continue;
      const busy=options.getBusy(dateKey);
      const windows=[];
      if(offset===0){
        const earliest=Math.max(8*60,Math.ceil((nowMin+15)/5)*5);
        if(earliest<19*60) windows.push([earliest,Math.min(19*60,latest)]);
        windows.push([Math.max(earliest,19*60),latest]);
      }else if(duration>4*60){
        windows.push([8*60,latest]);
      }else{
        windows.push([8*60,Math.min(12*60,latest)]);
        windows.push([14*60,Math.min(18*60,latest)]);
        windows.push([19*60,latest]);
      }
      for(let wi=0;wi<windows.length&&slots.length<3;wi++){
        const win=windows[wi];
        if(win[1]-win[0]<duration) continue;
        const found=findFreeSlot(busy,win[0],win[1],duration);
        if(!found) continue;
        const dayLabel=options.getDayLabel(dateKey,found.start);
        let reason=overdue?'已逾期，先补上':'空档 · 已避开课程和已有日程';
        if(offset>0&&!overdue) reason+=' · 没有课程冲突';
        slots.push({date:dateKey,start:found.start,end:found.end,dayLabel:dayLabel,reason:reason});
        if(offset===0) continue;
        break;
      }
    }
    return slots;
  }

  function suggestWeekPlan(picks, options){
    const reserved={};
    return (picks||[]).map(function(task){
      if(task.startTime){
        return {task:task,slot:null,note:'已经排在 '+task.startTime+(task.endTime?'–'+task.endTime:'')+'，不需要重复安排。'};
      }
      const base=options||{};
      const taskOptions=Object.assign({},base,{
        getBusy:function(dateKey){
          const busy=(base.getBusy?base.getBusy(dateKey):[])||[];
          return mergeIntervals(busy.concat(reserved[dateKey]||[]));
        }
      });
      const slots=suggestPlanSlots(task,taskOptions);
      const slot=slots[0]||null;
      if(slot){
        reserved[slot.date]=(reserved[slot.date]||[]).concat([[slot.start,slot.end]]);
      }
      return {task:task,slot:slot,note:slot?'':'未来 7 天没有足够长的连续空档，可以缩短预计耗时或手动安排。'};
    });
  }

  function reviewAutoSummary(stats,completed,nextOpen){
    const doneList=completed||[];
    const openList=nextOpen||[];
    const habitRows=stats&&stats.habitRows?stats.habitRows:[];
    const due=stats&&stats.due?stats.due:[];
    const overdue=stats&&stats.overdue?stats.overdue:[];
    let text='';
    if(doneList.length){
      const names=doneList.slice(0,3).map(function(t){return '「'+t.title+'」';}).join('、');
      text+='本周完成了 '+doneList.length+' 项任务'+(names?'（'+names+(doneList.length>3?'等':'')+'）':'')+'。';
    }else{
      text+='本周还没有勾掉的任务。';
    }
    if(habitRows.length){
      const total=habitRows.reduce(function(sum,row){return sum+row.count;},0);
      const hit=habitRows.filter(function(row){return row.count>=row.target;}).length;
      text+='习惯打卡 '+total+' 次，'+hit+'/'+habitRows.length+' 项达标。';
    }else{
      text+='还没有设置习惯。';
    }
    text+='本周截止 '+due.length+' 项，完成率 '+((stats&&stats.rate)||0)+'%'+(overdue.length?'，还有 '+overdue.length+' 项待收尾。':'。');
    if(openList.length){
      text+='下周建议先处理：'+openList.map(function(t){return '「'+t.title+'」';}).join('、')+'。';
    }
    return text;
  }

  function reviewTaskStats(input){
    const tasks=input.tasks||[];
    const weekKeys=input.weekKeys||[];
    const realTasks=tasks.filter(function(t){return !t.demo;});
    const due=realTasks.filter(function(t){
      const key=String(t.deadline||t.date||'').slice(0,10);
      return weekKeys.indexOf(key)>=0;
    });
    const done=due.filter(function(t){return t.done;});
    const overdue=due.filter(function(t){return !t.done&&input.deadlineMs(t)&&input.deadlineMs(t)<input.now;});
    const completedThisWeek=completedTasksBetween(realTasks,input.startKey,input.endKey,input.toKey);
    const counts={};
    due.forEach(function(t){
      const key=t.course||t.category||'其他';
      counts[key]=(counts[key]||0)+1;
    });
    const categories=Object.keys(counts).map(function(key){return {name:key,count:counts[key]};})
      .sort(function(a,b){return b.count-a.count;}).slice(0,6);
    return {
      due:due,
      done:done,
      overdue:overdue,
      completedThisWeek:completedThisWeek,
      rate:due.length?Math.round(done.length/due.length*100):0,
      categories:categories
    };
  }

  return {
    mergeIntervals:mergeIntervals,
    findFreeSlot:findFreeSlot,
    scoreTask:scoreTask,
    rankFocusTasks:rankFocusTasks,
    completedTasksBetween:completedTasksBetween,
    suggestPlanSlots:suggestPlanSlots,
    suggestWeekPlan:suggestWeekPlan,
    reviewAutoSummary:reviewAutoSummary,
    reviewTaskStats:reviewTaskStats
  };
});
