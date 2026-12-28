  /* ---------------- PWA: install + offline shell ---------------- */
  let deferredInstallPrompt=null;
  const pwaStandalone=function(){
    try{
      return (window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;
    }catch(e){return false;}
  };
  function updatePwaInstallUi(){
    const row=document.getElementById('pwaInstallRow');
    const btn=document.getElementById('installBtn');
    const hint=document.getElementById('installHint');
    if(!row||!btn||!hint) return;
    if(pwaStandalone()){
      row.hidden=true;
      return;
    }
    row.hidden=false;
    btn.classList.toggle('is-ready',!!deferredInstallPrompt);
    if(deferredInstallPrompt){
      btn.textContent='安装到手机桌面';
      hint.textContent='已可安装：点左侧按钮，离线也能打开你的日程。';
    }else if(!window.isSecureContext||location.protocol==='file:'){
      btn.textContent='安装到手机桌面';
      hint.textContent='本地文件可直接使用；通过 HTTPS 打开后可安装到桌面。';
    }else{
      btn.textContent='安装到手机桌面';
      hint.textContent='Android Chrome 菜单「安装应用 / 添加到主屏幕」；iPhone Safari「分享 → 添加到主屏幕」。';
    }
  }
  async function promptPwaInstall(){
    if(deferredInstallPrompt){
      const promptEvent=deferredInstallPrompt;
      deferredInstallPrompt=null;
      try{
        promptEvent.prompt();
        const choice=await promptEvent.userChoice;
        if(choice&&choice.outcome==='accepted'){
          showToast('已加入手机桌面','像应用一样打开日序，离线也能用。',{icon:'bell'});
        }
        updatePwaInstallUi();
      }catch(e){
        showToast('安装没有完成','可以稍后从浏览器菜单添加到主屏幕。',{icon:'alert'});
      }
      return;
    }
    if(pwaStandalone()){
      showToast('已经在应用模式里','日序已经作为应用打开。',{icon:'check'});
      return;
    }
    showToast('安装到手机桌面','Android Chrome：右上角菜单 → 安装应用 / 添加到主屏幕；iPhone Safari：分享 → 添加到主屏幕。',{icon:'bell',duration:6500});
  }
  function registerPwaShell(){
    if(!('serviceWorker' in navigator)) return;
    if(!window.isSecureContext||location.protocol==='file:') return;
    const register=function(){
      navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(function(e){
        console.warn('[日序] PWA Service Worker 注册失败',e);
      });
    };
    if(document.readyState==='complete') register();
    else window.addEventListener('load',register,{once:true});
  }
  window.addEventListener('beforeinstallprompt',function(event){
    event.preventDefault();
    deferredInstallPrompt=event;
    updatePwaInstallUi();
  });
  window.addEventListener('appinstalled',function(){
    deferredInstallPrompt=null;
    updatePwaInstallUi();
    showToast('已安装到桌面','以后可以从手机桌面直接打开日序。',{icon:'check'});
  });
  const pwaInstallBtn=document.getElementById('installBtn');
  if(pwaInstallBtn) pwaInstallBtn.addEventListener('click',promptPwaInstall);
  updatePwaInstallUi();
  registerPwaShell();
