// ==UserScript==
// @name         日序 × PIBB 自动同步
// @namespace    local.rixu.pibb
// @version      1.1.5
// @description  PIBB 个人日历 + 网页 API 双通道，把作业 DDL 自动合并进「日序」
// @author       local
// @match        file:///*
// @match        https://pibb.scu.edu.cn/*
// @match        http://pibb.scu.edu.cn/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      pibb.scu.edu.cn
// @connect      *.scu.edu.cn
// @run-at       document-idle
// ==/UserScript==

/*
 * 双通道：
 * 1. iCal：在 PIBB 的「日历」里找到个人 iCal 链接（获取外部日历链接 / 共享日历）。
 *    这个链接包含你的私人令牌，等同于密码，不要发到群里或公开网页。
 * 2. 网页桥：在 PIBB 任意页面左下角点击「日序 · 读取 PIBB 作业」，脚本会用
 *    你当前登录的 PIBB 会话读取课程/作业/截止时间（只读 API），存成本机快照；
 *    回到日序页面后自动合并。脚本不读取或保存你的密码。
 *
 * 使用前请在 Tampermonkey 中开启「允许访问文件网址」，否则脚本无法在
 * 双击打开的 日序.html 上运行。iCal 链接与网页桥快照都只保存在
 * Tampermonkey 的本地存储中，不会上传到任何服务器。
 */
(function(){
  'use strict';

  // Tampermonkey 在 @grant 沙箱里时，页面自己的 window.RIXU 要通过 unsafeWindow 才能可靠读到。
  const pageWindow=(typeof unsafeWindow!=='undefined')?unsafeWindow:window;
  const URL_KEY='pibb.ical.url';
  const LAST_KEY='pibb.ical.lastSync';
  const BRIDGE_KEY='pibb.api.snapshot';
  const BRIDGE_LAST_KEY='pibb.api.lastSync';
  const BRIDGE_APPLIED_KEY='pibb.api.applied';
  const BRIDGE_ATTEMPT_KEY='pibb.api.lastAttempt';
  const BRIDGE_INTERVAL=30*60*1000;
  const SYNC_INTERVAL=4*60*60*1000;
  const CHECK_INTERVAL=30*60*1000;

  let app=null;
  let button=null;
  let syncing=false;
  let autoTimer=null;
  let pibbButton=null;
  let pibbSyncing=false;
  let bridgeApplying=false;

  function isTargetPage(){
    if(pageWindow.__RIXU_EXPORTED__) return false;
    if(location.protocol!=='file:') return false;
    let path='';
    try{path=decodeURIComponent(location.pathname);}catch(e){path=location.pathname;}
    // 兼容 日序.html、日序(1).html、日序 - 副本.html 等本地副本。
    if(/(?:日序|rixu).*\.html?$/i.test(path)) return true;
    // 文件名被改过时，再认页面结构（新版日序的导出按钮 + 备忘录栏）。
    return !!(document.getElementById('exportBtn')&&document.getElementById('memoList'));
  }

  function sleep(ms){
    return new Promise(function(resolve){window.setTimeout(resolve,ms);});
  }

  async function waitForApp(){
    for(let i=0;i<80;i++){
      const candidate=pageWindow.RIXU||window.RIXU;
      if(candidate&&typeof candidate.importICS==='function') return candidate;
      await sleep(250);
    }
    return null;
  }

  function getUrl(){
    return String(GM_getValue(URL_KEY,'')||'').trim();
  }
  function getLastSync(){
    return Number(GM_getValue(LAST_KEY,0))||0;
  }
  function setButtonText(text){
    if(button) button.textContent=text;
  }
  function toast(title,message,icon){
    if(app&&typeof app.toast==='function') app.toast(title,message,{icon:icon||'check',duration:5600});
  }
  function isScuHost(url){
    try{
      const host=new URL(url).hostname.toLowerCase();
      return host==='scu.edu.cn'||host.endsWith('.scu.edu.cn');
    }catch(e){return false;}
  }

  function isPibbPage(){
    return /^https?:$/.test(location.protocol)&&location.hostname.toLowerCase()==='pibb.scu.edu.cn';
  }

  function getBridgeSnapshot(){
    try{
      const raw=GM_getValue(BRIDGE_KEY,'');
      if(!raw) return null;
      const snap=typeof raw==='string'?JSON.parse(raw):raw;
      if(!snap||!Array.isArray(snap.assignments)) return null;
      return snap;
    }catch(e){return null;}
  }

  function cleanPibbCourseName(name){
    return String(name||'')
      .replace(/^\d{4}[A-Za-z]?-/,'')
      .replace(/-Section\s*\d+$/i,'')
      .replace(/\s+/g,' ')
      .trim();
  }

  function pibbHtmlToText(html){
    const raw=String(html||'');
    if(!raw) return '';
    try{
      const doc=new DOMParser().parseFromString(raw,'text/html');
      doc.querySelectorAll('script,style,noscript').forEach(function(node){node.remove();});
      const text=(doc.body?doc.body.textContent:'').replace(/\u00a0/g,' ');
      return text.replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim().slice(0,8000);
    }catch(e){
      return raw.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,8000);
    }
  }

  function pibbRequestUrl(path){
    return /^https?:\/\//i.test(path)?path:('https://pibb.scu.edu.cn'+path);
  }

  function parsePibbJson(text,status){
    if(status<200||status>=300) throw new Error('HTTP '+status);
    let data=null;
    try{data=JSON.parse(text);}catch(e){}
    if(!data||typeof data!=='object') throw new Error('返回内容不是 JSON（登录状态可能已过期）');
    return data;
  }

  async function fetchJsonOnPage(path){
    const response=await fetch(path,{
      method:'GET',
      credentials:'same-origin',
      headers:{'Accept':'application/json'}
    });
    const text=await response.text();
    return parsePibbJson(text,response.status);
  }

  function gmFetchJson(path){
    return new Promise(function(resolve,reject){
      if(typeof GM_xmlhttpRequest!=='function'){
        reject(new Error('当前脚本环境不能跨域读取 PIBB'));
        return;
      }
      GM_xmlhttpRequest({
        method:'GET',
        url:pibbRequestUrl(path),
        timeout:25000,
        headers:{'Accept':'application/json'},
        onload:function(response){
          try{resolve(parsePibbJson(String(response.responseText||''),response.status));}
          catch(e){reject(e);}
        },
        onerror:function(){reject(new Error('网络请求失败，请检查网络'));},
        ontimeout:function(){reject(new Error('请求 PIBB 超时'));}
      });
    });
  }

  function pibbFetchJson(path){
    return isPibbPage()?fetchJsonOnPage(path):gmFetchJson(path);
  }

  async function pibbFetchAll(path){
    const all=[];
    let next=path;
    let guard=0;
    while(next&&guard<20){
      const page=await pibbFetchJson(next);
      if(Array.isArray(page.results)) all.push.apply(all,page.results);
      const nextPage=page.paging&&page.paging.nextPage;
      next=(typeof nextPage==='string'&&nextPage&&nextPage!==next)?nextPage:'';
      guard++;
    }
    return all;
  }

  async function fetchPibbBridgeSnapshot(){
    const enrollments=await pibbFetchAll('/learn/api/public/v1/users/me/courses?limit=100');
    const courses=[];
    const assignments=[];
    const seenCourses=new Set();
    let skippedNoDue=0;
    let errors=0;
    const errorSamples=[];

    function recordError(scope,error){
      errors++;
      if(errorSamples.length<6){
        const message=String(error&&error.message||error||'未知错误');
        errorSamples.push(scope+': '+message);
      }
    }

    for(const enrollment of enrollments){
      const courseId=String(enrollment&&enrollment.courseId||'').trim();
      if(!courseId||seenCourses.has(courseId)) continue;
      seenCourses.add(courseId);

      let fullName=courseId;
      try{
        const course=await pibbFetchJson('/learn/api/public/v1/courses/'+encodeURIComponent(courseId));
        fullName=String(course.name||courseId);
      }catch(e){recordError('课程 '+courseId,e);}
      const shortName=cleanPibbCourseName(fullName)||fullName;
      courses.push({id:courseId,name:shortName,fullName:fullName});

      let columns=[];
      try{
        columns=await pibbFetchAll('/learn/api/public/v2/courses/'+encodeURIComponent(courseId)+'/gradebook/columns?limit=200');
      }catch(e){recordError('成绩列 '+courseId,e);}
      const columnByContent={};
      const columnById={};
      columns.forEach(function(column){
        if(column&&column.contentId) columnByContent[column.contentId]=column;
        if(column&&column.id) columnById[column.id]=column;
      });

      const visited=new Set();
      const found=[];
      async function walk(parentId,depth){
        if(depth>5) return;
        const base='/learn/api/public/v1/courses/'+encodeURIComponent(courseId)+'/contents';
        const path=base+(parentId?'/'+encodeURIComponent(parentId)+'/children':'')+'?limit=200';
        let items=[];
        try{items=await pibbFetchAll(path);}catch(e){recordError('内容 '+courseId,e);return;}
        for(const item of items){
          if(!item||!item.id||visited.has(item.id)) continue;
          visited.add(item.id);
          const type=item.contentHandler&&item.contentHandler.id;
          if(item.hasChildren||type==='resource/x-bb-folder'){
            await walk(item.id,depth+1);
          }else if(type==='resource/x-bb-assignment'){
            found.push(item);
          }
        }
      }
      await walk('',0);

      for(const item of found){
        if(item.availability&&item.availability.available==='No') continue;
        const handler=item.contentHandler||{};
        const column=columnByContent[item.id]||columnById[handler.gradeColumnId]||{};
        const due=(column.grading&&column.grading.due)||column.due||item.due||item.dueDate||'';
        if(!due){skippedNoDue++;continue;}
        const title=String(item.title||column.name||'').trim();
        if(!title) continue;
        const alternate=(Array.isArray(item.links)?item.links:[]).find(function(link){
          return link&&link.rel==='alternate';
        });
        let url='';
        if(alternate&&alternate.href){
          try{url=new URL(alternate.href,location.origin).href;}catch(e){}
        }
        if(!url){
          url='https://pibb.scu.edu.cn/webapps/assignment/uploadAssignment?content_id='+
            encodeURIComponent(item.id)+'&course_id='+encodeURIComponent(courseId)+'&group_id=&mode=view';
        }
        const possible=column.score&&column.score.possible;
        assignments.push({
          id:item.id,
          gradeColumnId:handler.gradeColumnId||column.id||'',
          courseId:courseId,
          course:shortName,
          courseFullName:fullName,
          title:title,
          body:pibbHtmlToText(item.body||''),
          due:due,
          url:url,
          points:Number.isFinite(Number(possible))?Number(possible):null
        });
      }
    }

    const existing=getBridgeSnapshot();
    if(!courses.length&&existing&&Array.isArray(existing.courses)&&existing.courses.length){
      throw new Error('接口返回 0 门课程，已保留上次快照；请确认 PIBB 登录状态和课程权限');
    }
    return {
      version:1,
      source:'pibb-api',
      syncedAt:new Date().toISOString(),
      courses:courses,
      assignments:assignments,
      skippedNoDue:skippedNoDue,
      errors:errors,
      errorSamples:errorSamples
    };
  }

  function setPibbButton(text,title){
    if(!pibbButton) return;
    pibbButton.textContent=text;
    if(title) pibbButton.title=title;
  }

  function createPibbButton(){
    if(document.getElementById('rixu-pibb-api-btn')) return;
    pibbButton=document.createElement('button');
    pibbButton.id='rixu-pibb-api-btn';
    pibbButton.type='button';
    pibbButton.textContent='日序 · 读取 PIBB 作业';
    pibbButton.title='读取 PIBB 课程和作业，供日序网页桥同步';
    pibbButton.style.cssText=[
      'position:fixed','left:18px','bottom:18px','z-index:2147483000',
      'padding:8px 12px','border-radius:999px','border:1px solid #d6c9b8',
      'background:rgba(255,252,246,.95)','color:#5b5144',
      'font:600 11px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',
      'box-shadow:0 4px 14px rgba(51,42,28,.15)','cursor:pointer','backdrop-filter:blur(6px)'
    ].join(';');
    pibbButton.addEventListener('click',function(){syncPibbBridge(true);});
    document.body.appendChild(pibbButton);
  }

  async function syncPibbBridge(manual){
    if(pibbSyncing) return;
    pibbSyncing=true;
    GM_setValue(BRIDGE_ATTEMPT_KEY,Date.now());
    setPibbButton('日序 · 读取中…');
    if(app&&typeof app.reportPIBB==='function') app.reportPIBB({pending:true});
    try{
      const snapshot=await fetchPibbBridgeSnapshot();
      GM_setValue(BRIDGE_KEY,JSON.stringify(snapshot));
      GM_setValue(BRIDGE_LAST_KEY,Date.now());
      const time=new Date(snapshot.syncedAt).toLocaleString();
      setPibbButton('日序 · 作业已同步','网页桥快照：'+time+' · '+snapshot.assignments.length+' 项作业');
      if(app&&typeof app.reportPIBB==='function'){
        app.reportPIBB({
          syncedAt:snapshot.syncedAt,
          courses:snapshot.courses.length,
          assignments:snapshot.assignments.length,
          errors:snapshot.errors||0
        });
      }
      if(app) applyBridgeSnapshot(manual);
      if(manual&&isPibbPage()){
        window.alert('已读取 PIBB 作业：'+snapshot.assignments.length+' 项，课程 '+snapshot.courses.length+' 门'+
          (snapshot.skippedNoDue?'，跳过无截止时间 '+snapshot.skippedNoDue+' 项':'')+
          (snapshot.errors?'，有 '+snapshot.errors+' 个接口请求失败':'')+
          '。\n回到「日序」页面会自动合并。');
      }
    }catch(e){
      const message=String(e&&e.message||e||'未知错误');
      setPibbButton('日序 · 同步失败（点击重试）',message);
      if(manual){
        if(isPibbPage()) window.alert('PIBB 网页桥同步失败：'+message+'\n请确认已登录 PIBB，然后点击重试。');
        else if(app){
          if(typeof app.reportPIBB==='function') app.reportPIBB({error:message});
          toast('PIBB 网页桥同步失败',message+'。请确认已在同一浏览器登录 PIBB，或打开 PIBB 页面点击左下角按钮。','alert');
        }
      }
    }finally{
      pibbSyncing=false;
    }
  }

  function maybeSyncPibb(){
    const last=Math.max(Number(GM_getValue(BRIDGE_LAST_KEY,0))||0,Number(GM_getValue(BRIDGE_ATTEMPT_KEY,0))||0);
    if(Date.now()-last<BRIDGE_INTERVAL) return;
    syncPibbBridge(false);
  }

  function maybeDirectPibbSync(){
    if(isPibbPage()) return;
    const last=Math.max(Number(GM_getValue(BRIDGE_LAST_KEY,0))||0,Number(GM_getValue(BRIDGE_ATTEMPT_KEY,0))||0);
    if(Date.now()-last<BRIDGE_INTERVAL) return;
    syncPibbBridge(false);
  }

  function applyBridgeSnapshot(manual){
    if(bridgeApplying||!app) return;
    if(typeof app.importPIBB!=='function'){
      if(manual) toast('日序版本太旧','请使用最新版 日序.html，才能接收 PIBB 网页桥。','alert');
      return;
    }
    const snapshot=getBridgeSnapshot();
    if(!snapshot){
      if(manual) toast('还没有 PIBB 网页快照','先打开 PIBB 任意页面，或使用脚本菜单「立即读取 PIBB 网页桥（当前登录）」。','alert');
      return;
    }
    const stamp=String(snapshot.syncedAt||'');
    if(!manual&&stamp&&GM_getValue(BRIDGE_APPLIED_KEY,'')===stamp) return;
    bridgeApplying=true;
    try{
      const result=app.importPIBB(snapshot,{silent:true});
      GM_setValue(BRIDGE_APPLIED_KEY,stamp);
      if(typeof app.reportPIBB==='function'){
        app.reportPIBB({
          syncedAt:snapshot.syncedAt,
          courses:(snapshot.courses||[]).length,
          assignments:(snapshot.assignments||[]).length,
          errors:snapshot.errors||0,
          added:result.added||0,
          updated:result.updated||0,
          skipped:result.skipped||0,
          existing:result.existing||0,
          completed:result.completed||0
        });
      }
      const warning=snapshot.errors?'（有 '+snapshot.errors+' 个接口请求失败，部分作业可能缺失）':'';
      if(result.added||result.updated){
        const time=stamp?new Date(stamp).toLocaleString():'';
        toast('PIBB 网页桥已合并','新增 '+result.added+' 项，更新 '+result.updated+' 项'+(time?' · 快照 '+time:'')+'。'+warning,'check');
      }else if(manual){
        const time=stamp?new Date(stamp).toLocaleString():'未知时间';
        toast('PIBB 网页桥已是最新','快照来自 '+time+'。'+warning,'check');
      }
    }catch(e){
      if(manual) toast('PIBB 网页桥合并失败',String(e&&e.message||e),'alert');
    }finally{
      bridgeApplying=false;
    }
  }

  async function mainPibb(){
    createPibbButton();
    GM_registerMenuCommand('立即同步 PIBB 网页桥',function(){syncPibbBridge(true);});
    maybeSyncPibb();
    window.setInterval(function(){
      if(!document.hidden) maybeSyncPibb();
    },BRIDGE_INTERVAL);
    document.addEventListener('visibilitychange',function(){
      if(!document.hidden) maybeSyncPibb();
    });
  }

  function askForUrl(){
    const old=getUrl();
    const input=window.prompt(
      '粘贴 PIBB 个人日历的 iCal 链接（以 .ics 结尾）。\n\n'+
      '获取方法：登录 PIBB → 日历 → 获取外部日历链接 / 共享日历。\n'+
      '这个链接含私人令牌，请只填在这里，不要公开分享。',
      old
    );
    if(input===null) return '';
    let url=input.trim();
    if(!url){ GM_setValue(URL_KEY,''); GM_setValue(LAST_KEY,0); setButtonText('PIBB 设置'); return ''; }
    if(/^webcal:\/\//i.test(url)) url='https://'+url.replace(/^webcal:\/\//i,'');
    let parsed;
    try{parsed=new URL(url);}catch(e){
      window.alert('链接格式不对，请复制完整的 http(s) 地址。');
      return '';
    }
    if(!/^https?:$/.test(parsed.protocol)){
      window.alert('只支持 http 或 https 链接。');
      return '';
    }
    if(!isScuHost(url)&&!window.confirm('这个链接不是 scu.edu.cn 域名，仍然保存吗？')){
      return '';
    }
    GM_setValue(URL_KEY,url);
    GM_setValue(LAST_KEY,0);
    setButtonText('PIBB 同步');
    return url;
  }

  function syncNow(manual){
    const url=getUrl();
    const hasBridge=!!getBridgeSnapshot();
    if(!url){
      if(manual){
        if(hasBridge) applyBridgeSnapshot(true);
        else askForUrl();
      }
      return;
    }
    if(manual&&hasBridge) applyBridgeSnapshot(false);
    if(syncing) return;
    syncing=true;
    setButtonText('PIBB 同步中…');
    GM_xmlhttpRequest({
      method:'GET',
      url:url,
      timeout:25000,
      headers:{'Accept':'text/calendar,text/plain,*/*'},
      onload:function(response){
        syncing=false;
        if(response.status<200||response.status>=300){
          setButtonText('PIBB 重试');
          if(manual) toast('PIBB 同步失败','HTTP '+response.status+'。链接可能过期，请重新复制。','alert');
          return;
        }
        const text=String(response.responseText||'');
        if(text.indexOf('BEGIN:VCALENDAR')<0){
          setButtonText('PIBB 重试');
          if(manual) toast('PIBB 同步失败','返回的内容不是日历文件，可能需要重新登录 PIBB。','alert');
          return;
        }
        let result;
        try{
          result=app.importICS(text,{source:'pibb',silent:true});
        }catch(e){
          setButtonText('PIBB 重试');
          if(manual) toast('PIBB 解析失败','日历格式暂时无法识别，请把 .ics 文件导入日序试试。','alert');
          return;
        }
        GM_setValue(LAST_KEY,Date.now());
        setButtonText('PIBB 已同步');
        if(result.added||result.updated){
          toast('PIBB 已同步','新增 '+result.added+' 项，更新 '+result.updated+' 项。','check');
        }else if(manual){
          toast('PIBB 已是最新','没有发现新的作业或时间改动。','check');
        }
        window.setTimeout(function(){setButtonText('PIBB 同步');},5000);
      },
      onerror:function(){
        syncing=false;
        setButtonText('PIBB 重试');
        if(manual) toast('PIBB 同步失败','网络请求没有完成。请检查网络，或确认链接仍然有效。','alert');
      },
      ontimeout:function(){
        syncing=false;
        setButtonText('PIBB 重试');
        if(manual) toast('PIBB 同步超时','PIBB 没有在 25 秒内返回，稍后再试。','alert');
      }
    });
  }

  function maybeAutoSync(){
    applyBridgeSnapshot(false);
    maybeDirectPibbSync();
    const url=getUrl();
    if(!url) return;
    if(Date.now()-getLastSync()<SYNC_INTERVAL) return;
    syncNow(false);
  }

  function createButton(){
    button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-label','PIBB 日历同步');
    button.textContent=(getUrl()||getBridgeSnapshot())?'PIBB 同步':'PIBB 设置';
    button.title='PIBB 个人日历 / 网页桥同步作业 DDL';
    button.style.cssText=[
      'position:fixed','left:18px','bottom:18px','z-index:80',
      'padding:7px 11px','border-radius:999px','border:1px solid #d6c9b8',
      'background:rgba(255,252,246,.94)','color:#5b5144',
      'font:600 11px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',
      'letter-spacing:.02em','box-shadow:0 4px 12px rgba(51,42,28,.10)',
      'cursor:pointer','backdrop-filter:blur(6px)'
    ].join(';');
    button.addEventListener('click',function(){
      if(!getUrl()){
        if(getBridgeSnapshot()){ applyBridgeSnapshot(true); return; }
        if(askForUrl()) syncNow(true);
        return;
      }
      syncNow(true);
    });
    document.body.appendChild(button);
  }

  function registerMenus(){
    GM_registerMenuCommand('设置 / 更换 PIBB 日历链接',function(){
      if(askForUrl()) syncNow(true);
    });
    GM_registerMenuCommand('立即同步 PIBB 日历（iCal）',function(){syncNow(true);});
    GM_registerMenuCommand('立即读取 PIBB 网页桥（当前登录）',function(){syncPibbBridge(true);});
    GM_registerMenuCommand('应用 PIBB 网页桥快照',function(){applyBridgeSnapshot(true);});
    GM_registerMenuCommand('清除 PIBB 网页桥快照',function(){
      if(!window.confirm('清除本机保存的 PIBB 网页桥快照？')) return;
      GM_setValue(BRIDGE_KEY,'');
      GM_setValue(BRIDGE_LAST_KEY,0);
      GM_setValue(BRIDGE_APPLIED_KEY,'');
      GM_setValue(BRIDGE_ATTEMPT_KEY,0);
      toast('已清除网页桥快照','下次打开 PIBB 页面会重新读取。','check');
    });
    GM_registerMenuCommand('清除 PIBB 链接',function(){
      if(!window.confirm('清除本机保存的 PIBB 日历链接？')) return;
      GM_setValue(URL_KEY,'');
      GM_setValue(LAST_KEY,0);
      setButtonText('PIBB 设置');
      toast('已清除 PIBB 链接','可以在 PIBB 重新获取链接后再设置。','check');
    });
  }

  function showNotReady(){
    const tip=document.createElement('button');
    tip.type='button';
    tip.textContent='PIBB 脚本未就绪';
    tip.title='日序页面没有暴露同步接口，可能打开的是旧版文件';
    tip.style.cssText=[
      'position:fixed','left:18px','bottom:18px','z-index:80',
      'padding:7px 11px','border-radius:999px','border:1px solid #d8b9a8',
      'background:#fff4ee','color:#9a3f25',
      'font:600 11px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',
      'box-shadow:0 4px 12px rgba(51,42,28,.10)','cursor:pointer'
    ].join(';');
    tip.addEventListener('click',function(){
      window.alert('脚本已运行，但日序页面没有 window.RIXU 接口。\n\n请用最新的 日序.html 重新打开，或按 F12 查看 Console 里的报错。');
    });
    document.body.appendChild(tip);
  }

  (async function main(){
    if(isPibbPage()){ mainPibb(); return; }
    if(!isTargetPage()) return;
    console.info('[日序 × PIBB] 已进入日序页面，等待同步接口…');
    app=await waitForApp();
    if(!app){
      console.warn('[日序 × PIBB] 没有等到 window.RIXU，同步脚本未启用。请确认打开的是最新版 日序.html。');
      showNotReady();
      return;
    }
    console.info('[日序 × PIBB] 同步接口已就绪，创建左下角按钮。');
    createButton();
    registerMenus();
    document.addEventListener('rixu:pibb-sync',function(){ syncPibbBridge(true); });
    const initialSnapshot=getBridgeSnapshot();
    if(initialSnapshot&&app&&typeof app.reportPIBB==='function'){
      app.reportPIBB({
        syncedAt:initialSnapshot.syncedAt,
        courses:Array.isArray(initialSnapshot.courses)?initialSnapshot.courses.length:0,
        assignments:initialSnapshot.assignments.length,
        errors:initialSnapshot.errors||0
      });
    }else if(app&&typeof app.reportPIBB==='function'){
      app.reportPIBB({ready:true,version:'1.1.5'});
    }
    maybeAutoSync();
    autoTimer=window.setInterval(maybeAutoSync,CHECK_INTERVAL);
    document.addEventListener('visibilitychange',function(){
      if(!document.hidden) maybeAutoSync();
    });
    window.addEventListener('beforeunload',function(){
      if(autoTimer) window.clearInterval(autoTimer);
    });
  })();
})();
