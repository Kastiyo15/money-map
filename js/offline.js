(function(){
  if(location.hash==='#selftest')return;
  const status=document.getElementById('offlineStatus');
  if(!status)return;
  if(!('serviceWorker' in navigator)||location.protocol==='file:'){status.textContent='Offline installation requires HTTPS or localhost.';return;}
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(reg=>{
    function waiting(){if(reg.waiting&&navigator.serviceWorker.controller)status.textContent='Update ready. Close all Money Map tabs and viewers, then reopen.';}
    waiting();reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',waiting);});
    return navigator.serviceWorker.ready;
  }).then(reg=>{if(!reg.waiting)status.textContent='Offline app ready on this device.';}).catch(()=>{status.textContent='Offline setup unavailable. Your existing data is unchanged.';});
})();
