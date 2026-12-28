  /* ---------------- selection & navigation ---------------- */
  function selectDate(key,options){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    selectedDate=key;
    const d=parseKey(key);
    calCursor=new Date(d.getFullYear(),d.getMonth(),1);
    renderAll();
    if(options&&options.scroll){
      window.setTimeout(function(){document.getElementById('dayCard').scrollIntoView({behavior:'smooth',block:'start'});},30);
    }
  }
  function shiftWeek(days){
    const d=addDays(parseKey(selectedDate),days);
    selectDate(toKey(d));
  }
