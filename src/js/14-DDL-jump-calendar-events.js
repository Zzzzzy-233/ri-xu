  /* ---------------- DDL jump & calendar events ---------------- */
  function focusTask(id){
    const task=tasks.find(t=>t.id===id);
    if(!task) return;
    if(selectedDate!==task.date){
      flashId=id;
      selectDate(task.date);
    }else{
      flashId=id;
      renderDay();
    }
  }
