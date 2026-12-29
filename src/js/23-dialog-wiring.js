  /* ---------------- dialog wiring ---------------- */
  function bindEvents(){
    // top
    els.addTop.addEventListener('click',function(){openTaskModal();});
    els.mobileAdd.addEventListener('click',function(){openTaskModal();});
    els.addDayBtn.addEventListener('click',function(){openTaskModal();});
    els.exportBtn.addEventListener('click',openExport);
    els.cleanupDdlBtn.addEventListener('click',cleanupPastDeadlines);
    els.exportQuick.addEventListener('click',function(){openExport();});
    els.tipIcs.addEventListener('click',function(){exportICS(true);});
    els.notifyBtn.addEventListener('click',enableNotifications);
    els.notifyBtn2.addEventListener('click',enableNotifications);
    els.searchBtn.addEventListener('click',openSearch);
    els.focusBtn.addEventListener('click',function(){
      if(focusTaskId&&tasks.some(function(t){return t.id===focusTaskId;})) focusTask(focusTaskId);
      else openTaskModal();
    });
    els.courseFilter.addEventListener('click',function(e){
      const open=e.target.closest('[data-open-course]');
      if(open){openCourseHome(open.dataset.openCourse);return;}
      const pill=e.target.closest('[data-course]');
      if(!pill) return;
      const value=pill.dataset.course||'';
      courseFilter=value&&courseFilter===value?'':value;
      renderAll();
    });
    if(els.openScheduleBtn) els.openScheduleBtn.addEventListener('click',function(){scheduleWeekOffset=0;setView('schedule');});
    if(els.todayClassList) els.todayClassList.addEventListener('click',function(e){
      const open=e.target.closest('[data-open-course]');
      if(open) openCourseHome(open.dataset.openCourse);
    });
    if(els.courseList) els.courseList.addEventListener('click',function(e){
      const open=e.target.closest('[data-open-course]');
      if(open) openCourseHome(open.dataset.openCourse);
    });
    if(els.ttGrid) els.ttGrid.addEventListener('click',function(e){
      const open=e.target.closest('[data-open-course]');
      if(open) openCourseHome(open.dataset.openCourse);
    });
    if(els.classAddTop) els.classAddTop.addEventListener('click',function(){openClassModal(null);});
    if(els.semesterBtn) els.semesterBtn.addEventListener('click',openSemesterModal);
    if(els.ttPrev) els.ttPrev.addEventListener('click',function(){scheduleWeekOffset--;renderSchedule();});
    if(els.ttNext) els.ttNext.addEventListener('click',function(){scheduleWeekOffset++;renderSchedule();});
    if(els.ttThis) els.ttThis.addEventListener('click',function(){scheduleWeekOffset=0;renderSchedule();});
    if(els.classDialog){
      if(els.closeClassModal) els.closeClassModal.addEventListener('click',closeClassModal);
      if(els.cancelClass) els.cancelClass.addEventListener('click',closeClassModal);
      if(els.classForm) els.classForm.addEventListener('submit',submitClassForm);
      if(els.deleteClass) els.deleteClass.addEventListener('click',deleteEditingClass);
      els.classDialog.addEventListener('click',function(e){if(e.target===els.classDialog) closeClassModal();});
    }
    if(els.semesterDialog){
      if(els.closeSemesterModal) els.closeSemesterModal.addEventListener('click',closeSemesterModal);
      if(els.cancelSemester) els.cancelSemester.addEventListener('click',closeSemesterModal);
      if(els.semesterForm) els.semesterForm.addEventListener('submit',submitSemesterForm);
      if(els.switchSemesterBtn) els.switchSemesterBtn.addEventListener('click',function(){
        const target=switchSemesterPreset();
        closeSemesterModal();
        renderAll();
        showToast('已切换课表',target.name+' · '+classSchedule.length+' 个上课时段');
      });
      els.semesterDialog.addEventListener('click',function(e){if(e.target===els.semesterDialog) closeSemesterModal();});
    }
    if(els.courseDialog){
      if(els.closeCourseModal) els.closeCourseModal.addEventListener('click',closeCourseHome);
      els.courseDialog.addEventListener('click',function(e){if(e.target===els.courseDialog) closeCourseHome();});
    }
    if(els.courseBody){
      els.courseBody.addEventListener('click',function(e){
        const del=e.target.closest('[data-delete-material]');
        if(del){deleteMaterial(del.dataset.deleteMaterial);return;}
        const taskBtn=e.target.closest('[data-course-task]');
        if(taskBtn){
          const task=tasks.find(function(t){return t.id===taskBtn.dataset.courseTask;});
          if(task){closeCourseHome();openTaskModal(task);}
          return;
        }
        const addTask=e.target.closest('[data-course-addtask]');
        if(addTask){
          const course=addTask.dataset.courseAddtask;
          closeCourseHome();
          openTaskModal(null,{course:course,date:selectedDate,title:'',category:'作业'});
        }
      });
      els.courseBody.addEventListener('submit',function(e){
        const form=e.target.closest('[data-material-form]');
        if(!form) return;
        e.preventDefault();
        addMaterialFromForm(form);
      });
    }
    els.prevWeek.addEventListener('click',function(){shiftWeek(-7);});
    els.nextWeek.addEventListener('click',function(){shiftWeek(7);});
    els.weekToday.addEventListener('click',function(){selectDate(todayKey());});
    els.prevMonth.addEventListener('click',function(){calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()-1,1);renderCalendar();});
    els.nextMonth.addEventListener('click',function(){calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()+1,1);renderCalendar();});
    // delegated date clicks
    els.weekGrid.addEventListener('click',function(e){
      const btn=e.target.closest('[data-date]');
      if(btn) selectDate(btn.dataset.date);
    });
    els.calGrid.addEventListener('click',function(e){
      const btn=e.target.closest('[data-date]');
      if(btn) selectDate(btn.dataset.date,{scroll:true});
    });
    // memos
    els.memoAdd.addEventListener('click',function(){openMemoModal();});
    els.memoList.addEventListener('click',function(e){
      const actionEl=e.target.closest('[data-memo-action]');
      if(!actionEl) return;
      const memoEl=e.target.closest('[data-memo-id]');
      if(!memoEl) return;
      const memo=memos.find(m=>m.id===memoEl.dataset.memoId);
      if(!memo) return;
      if(actionEl.dataset.memoAction==='toggle'){
        memo.done=!memo.done;
        memo.updatedAt=Date.now();
        saveMemos();
        renderMemos();
      }else if(actionEl.dataset.memoAction==='edit'){
        openMemoModal(memo);
      }
    });
    els.memoForm.addEventListener('submit',submitMemo);
    els.closeMemoModal.addEventListener('click',closeMemoModal);
    els.memoCancel.addEventListener('click',closeMemoModal);
    els.memoDialog.addEventListener('click',function(e){if(e.target===els.memoDialog) closeMemoModal();});
    els.memoText.addEventListener('keydown',function(e){
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){
        e.preventDefault();
        els.memoForm.requestSubmit();
      }
    });
    els.memoDelete.addEventListener('click',function(){
      if(editingMemoId) deleteMemoById(editingMemoId);
    });
    // quick add
    els.quickForm.addEventListener('submit',handleQuickSubmit);
    els.quickInput.addEventListener('input',function(){if(!els.quickPreview.hidden) clearPreview();});
    document.querySelectorAll('[data-example]').forEach(function(btn){
      btn.addEventListener('click',function(){
        els.quickInput.value=btn.dataset.example;
        els.quickInput.focus();
        const draft=parseQuick(btn.dataset.example,selectedDate);
        if(draft) previewDraft(draft);
      });
    });
    els.previewConfirm.addEventListener('click',confirmQuick);
    els.previewCancel.addEventListener('click',function(){clearPreview();els.quickInput.value='';});
    els.previewTweak.addEventListener('click',function(){
      if(!quickDraft) return;
      const draft=quickDraft;
      clearPreview();
      openTaskModal(null,draft);
    });
    // task list
    els.taskList.addEventListener('click',function(e){
      const openCourseEl=e.target.closest('[data-open-course]');
      if(openCourseEl){e.preventDefault();openCourseHome(openCourseEl.dataset.openCourse);return;}
      const clearFilter=e.target.closest('[data-clear-course]');
      if(clearFilter){courseFilter='';renderAll();return;}
      const emptyAdd=e.target.closest('[data-empty-add]');
      if(emptyAdd){openTaskModal();return;}
      const actionEl=e.target.closest('[data-action]');
      if(!actionEl) return;
      const taskEl=e.target.closest('[data-task-id]');
      if(!taskEl) return;
      const id=taskEl.dataset.taskId;
      const task=tasks.find(t=>t.id===id);
      if(!task) return;
      if(actionEl.dataset.action==='toggle'){
        const wasDone=task.done;
        const wasCompletedAt=task.completedAt;
        task.done=!task.done;
        task.completedAt=task.done?Date.now():null;
        task.updatedAt=Date.now();
        clearTombstone('tasks',task.id);
        let next=null;
        if(task.done) next=ensureNextOccurrence(task);
        saveTasks();
        renderAll();
        if(typeof afterTaskToggled==='function') afterTaskToggled(task,wasDone,wasCompletedAt,next);
      }else if(actionEl.dataset.action==='edit'){
        openTaskModal(task);
      }else if(actionEl.dataset.action==='reschedule'){
        openRescheduleDialog(task.id);
      }else if(actionEl.dataset.action==='focus'){
        openFocusDialog(task.id);
      }else if(actionEl.dataset.action==='delete'){
        askConfirm({title:'删除这件事？',message:'<b>'+escapeHTML(task.title)+'</b><br>删除后不可撤销，但不会影响其他日程。',okText:'删除',danger:true}).then(function(ok){
          if(ok) deleteTaskById(task.id);
        });
      }
    });
    els.taskList.addEventListener('change',function(e){
      const box=e.target.closest('input[data-subtask-index]');
      if(!box) return;
      const taskEl=e.target.closest('[data-task-id]');
      if(!taskEl) return;
      const task=tasks.find(function(t){return t.id===taskEl.dataset.taskId;});
      if(!task||!Array.isArray(task.subtasks)) return;
      const idx=Number(box.dataset.subtaskIndex);
      if(!task.subtasks[idx]) return;
      task.subtasks[idx].done=box.checked;
      task.updatedAt=Date.now();
      saveTasks();
      renderAll();
    });
    // DDL list
    els.ddlList.addEventListener('click',function(e){
      const groupBtn=e.target.closest('[data-ddl-group]');
      if(groupBtn){ddlOverdueOpen=!ddlOverdueOpen;renderDdl();return;}
      const btn=e.target.closest('[data-ddl-task]');
      if(btn) focusTask(btn.dataset.ddlTask);
    });
    // sample
    els.clearSample.addEventListener('click',function(){
      const count=tasks.filter(t=>t.demo).length;
      askConfirm({title:'清空示例日程？',message:'将移除 <b>'+count+' 项</b>示例内容，你自己添加的日程会保留。',okText:'清空示例'}).then(function(ok){
        if(!ok) return;
        tasks=tasks.filter(t=>!t.demo);
        saveTasks();
        renderAll();
        showToast('示例已经清空','现在可以开始记录你自己的安排了。',{icon:'check'});
      });
    });
    // task modal
    els.closeTaskModal.addEventListener('click',closeTaskModal);
    els.cancelTask.addEventListener('click',closeTaskModal);
    els.taskForm.addEventListener('submit',submitTask);
    els.fDate.addEventListener('change',function(){
      if(deadlineAuto&&els.fDate.value){
        els.fDeadline.value=els.fDate.value+'T23:59';
      }
    });
    els.fDeadline.addEventListener('input',function(){deadlineAuto=false;});
    els.fStart.addEventListener('change',function(){
      if(els.fStart.value&&!els.fEnd.value){
        const mins=toMinutes(els.fStart.value)+60;
        if(mins<24*60) els.fEnd.value=pad(Math.floor(mins/60))+':'+pad(mins%60);
      }
    });
    els.deleteTask.addEventListener('click',function(){
      if(!editingId) return;
      const task=tasks.find(t=>t.id===editingId);
      if(!task) return;
      closeTaskModal();
      askConfirm({title:'删除这件事？',message:'<b>'+escapeHTML(task.title)+'</b><br>删除后不可撤销。',okText:'删除',danger:true}).then(function(ok){
        if(ok) deleteTaskById(task.id);
      });
    });
    els.taskDialog.addEventListener('click',function(e){
      if(e.target===els.taskDialog) closeTaskModal();
    });
    // export modal
    els.closeExportModal.addEventListener('click',function(){els.exportDialog.close();});
    document.querySelectorAll('[data-export]').forEach(function(btn){
      btn.addEventListener('click',function(){
        const type=btn.dataset.export;
        if(type==='phone') exportPhoneHTML();
        else if(type==='ics') exportICS(true);
        else if(type==='json') exportJSON();
        else if(type==='print'){els.exportDialog.close();window.setTimeout(function(){window.print();},200);}
      });
    });
    els.importBtn.addEventListener('click',function(){els.importFile.click();});
    els.importFile.addEventListener('change',function(){importJSONFile(els.importFile.files[0]);});
    els.icsBtn.addEventListener('click',function(){els.icsFile.click();});
    els.icsFile.addEventListener('change',function(){importICSFile(els.icsFile.files[0]);});
    // GitHub gist sync
    if(els.syncBtn) els.syncBtn.addEventListener('click',openSyncDialog);
    if(els.syncBtnInline) els.syncBtnInline.addEventListener('click',openSyncDialog);
    if(els.syncForm) els.syncForm.addEventListener('submit',function(e){
      e.preventDefault();
      saveSyncForm(true);
    });
    if(els.syncTestBtn) els.syncTestBtn.addEventListener('click',testSyncConnection);
    if(els.syncNowBtn) els.syncNowBtn.addEventListener('click',function(){
      const cfg=saveSyncForm(false);
      if(cfg) syncNow(false);
    });
    if(els.syncClearBtn) els.syncClearBtn.addEventListener('click',clearSyncCredentials);
    if(els.syncClose) els.syncClose.addEventListener('click',closeSyncDialog);
    if(els.closeSyncModal) els.closeSyncModal.addEventListener('click',closeSyncDialog);
    if(els.syncDialog){
      els.syncDialog.addEventListener('click',function(e){if(e.target===els.syncDialog) closeSyncDialog();});
      els.syncDialog.addEventListener('cancel',function(e){e.preventDefault();closeSyncDialog();});
    }
    // confirm dialog
    els.confirmClose.addEventListener('click',function(){settleConfirm(false);});
    els.confirmCancel.addEventListener('click',function(){settleConfirm(false);});
    els.confirmOk.addEventListener('click',function(){settleConfirm(true);});
    els.confirmDialog.addEventListener('cancel',function(e){e.preventDefault();settleConfirm(false);});
    els.confirmDialog.addEventListener('click',function(e){if(e.target===els.confirmDialog) settleConfirm(false);});
    // search dialog
    els.searchDialog.addEventListener('click',function(e){if(e.target===els.searchDialog) closeSearch();});
    els.searchClose.addEventListener('click',closeSearch);
    els.searchInput.addEventListener('input',function(){renderSearch(els.searchInput.value);});
    els.searchInput.addEventListener('keydown',function(e){
      if(e.key==='Enter'){
        const first=els.searchResults.querySelector('.search-result');
        if(first){e.preventDefault();first.click();}
      }
    });
    els.searchResults.addEventListener('click',function(e){
      const btn=e.target.closest('[data-search-kind]');
      if(!btn) return;
      const kind=btn.dataset.searchKind;
      const id=btn.dataset.searchId;
      if(kind==='task'){
        const task=tasks.find(function(t){return t.id===id;});
        if(!task) return;
        closeSearch();
        courseFilter='';
        selectDate(task.date);
        focusTask(task.id);
      }else if(kind==='memo'){
        const memo=memos.find(function(m){return m.id===id;});
        closeSearch();
        if(memo) openMemoModal(memo);
      }
    });
    // rhythm: navigation, habits, weekly review
    [els.viewNav,els.bottomNav].forEach(function(nav){
      if(!nav) return;
      nav.addEventListener('click',function(e){
        const btn=e.target.closest('[data-view]');
        if(!btn) return;
        setView(btn.dataset.view);
      });
    });
    if(els.todayHabitManage) els.todayHabitManage.addEventListener('click',function(){setView('habits');});
    if(els.todayHabitList) els.todayHabitList.addEventListener('click',function(e){
      const btn=e.target.closest('[data-habit-toggle]');
      if(btn) toggleHabit(btn.dataset.habitToggle,btn.dataset.date);
    });
    if(els.habitAddTop) els.habitAddTop.addEventListener('click',function(){openHabitModal();});
    if(els.habitGrid) els.habitGrid.addEventListener('click',function(e){
      const add=e.target.closest('[data-habit-add]');
      if(add){openHabitModal();return;}
      const edit=e.target.closest('[data-habit-edit]');
      if(edit){openHabitModal(edit.dataset.habitEdit);return;}
      const del=e.target.closest('[data-habit-delete]');
      if(del){deleteHabit(del.dataset.habitDelete);return;}
      const toggle=e.target.closest('[data-habit-toggle]');
      if(toggle){toggleHabit(toggle.dataset.habitToggle,toggle.dataset.date);return;}
      const dot=e.target.closest('[data-habit-dot]');
      if(dot) toggleHabit(dot.dataset.habitDot,dot.dataset.date);
    });
    if(els.habitDialog){
      if(els.habitClose) els.habitClose.addEventListener('click',closeHabitModal);
      if(els.habitCancel) els.habitCancel.addEventListener('click',closeHabitModal);
      if(els.habitForm) els.habitForm.addEventListener('submit',function(e){e.preventDefault();saveHabitFromForm();});
      if(els.habitDelete) els.habitDelete.addEventListener('click',function(){
        if(editingHabitId) deleteHabit(editingHabitId);
      });
      if(els.habitFreqTabs) els.habitFreqTabs.addEventListener('change',syncHabitFreqUI);
      if(els.habitColors) els.habitColors.addEventListener('click',function(e){
        const btn=e.target.closest('[data-habit-color]');
        if(!btn) return;
        habitColorDraft=btn.dataset.habitColor;
        renderHabitColors();
      });
      els.habitDialog.addEventListener('click',function(e){if(e.target===els.habitDialog) closeHabitModal();});
      els.habitDialog.addEventListener('cancel',function(e){e.preventDefault();closeHabitModal();});
    }
    if(els.reviewPrev) els.reviewPrev.addEventListener('click',function(){changeReviewWeek(-1);});
    if(els.reviewNext) els.reviewNext.addEventListener('click',function(){changeReviewWeek(1);});
    if(els.reviewThis) els.reviewThis.addEventListener('click',goReviewThisWeek);
    if(els.reviewContent){
      els.reviewContent.addEventListener('input',function(e){
        if(e.target&&e.target.matches('[data-review-field]')) scheduleReviewSave();
      });
      els.reviewContent.addEventListener('submit',function(e){
        if(e.target&&e.target.id==='reviewForm'){
          e.preventDefault();
          saveReviewDraftNow(true);
        }
      });
      els.reviewContent.addEventListener('keydown',function(e){
        if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&e.target&&e.target.matches('[data-review-field]')){
          e.preventDefault();
          saveReviewDraftNow(true);
        }
      });
      els.reviewContent.addEventListener('click',function(e){
        const copyBtn=e.target.closest('[data-review-copy]');
        if(copyBtn){
          saveReviewDraftNow(false);
          const fields=readReviewFields()||{wins:'',blockers:'',next:'',note:''};
          const stats=reviewStatsFor(reviewWeekStart);
          const md=reviewMarkdown(toKey(reviewWeekStart),fields,stats);
          copyText(md).then(function(ok){
            showToast(ok?'周报已复制':'复制失败',ok?'可以粘贴到笔记、微信或任何地方。':'浏览器没有允许复制，请手动选中文字复制。',{icon:ok?'check':'alert'});
          });
          return;
        }
        const weekBtn=e.target.closest('[data-review-week]');
        if(weekBtn){
          saveReviewDraftNow(false);
          reviewWeekStart=parseKey(weekBtn.dataset.reviewWeek);
          renderReview();
          return;
        }
        const toggleBtn=e.target.closest('[data-review-toggle]');
        if(toggleBtn){
          saveReviewDraftNow(false);
          const task=tasks.find(function(t){return t.id===toggleBtn.dataset.reviewToggle;});
          if(!task) return;
          const wasDone=task.done;
          const wasCompletedAt=task.completedAt;
          task.done=!task.done;
          task.completedAt=task.done?Date.now():null;
          task.updatedAt=Date.now();
          clearTombstone('tasks',task.id);
          saveTasks();
          renderAll();
          if(typeof afterTaskToggled==='function') afterTaskToggled(task,wasDone,wasCompletedAt,null);
          return;
        }
      });
    }
    // keyboard
    document.addEventListener('keydown',function(e){
      const tag=(document.activeElement&&document.activeElement.tagName)||'';
      const typing=/INPUT|TEXTAREA|SELECT/.test(tag);
      const dialogOpen=document.querySelector('dialog[open]');
      if(e.key==='Escape') return;
      if(dialogOpen||typing||e.metaKey||e.ctrlKey||e.altKey) return;
      if(e.key==='n'||e.key==='N'){e.preventDefault();openTaskModal();}
      else if(e.key==='t'||e.key==='T'){e.preventDefault();selectDate(todayKey());}
      else if(e.key==='/'){e.preventDefault();els.quickInput.focus();}
    });
    document.addEventListener('keydown',function(e){
      if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){
        e.preventDefault();
        if(els.searchDialog.open) closeSearch();
        else if(!document.querySelector('dialog[open]')) openSearch();
      }
    });
    // scroll to day on mobile when date selected? no
  }
