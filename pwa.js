// Registers the NAVAURIC app worker and offers "Install app" where the browser supports it. Same pages on every device.
(function(){
 if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});
 var deferred=null;
 addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;if(document.getElementById('navInstall'))return;var b=document.createElement('button');b.id='navInstall';b.type='button';b.textContent='Install app';b.setAttribute('aria-label','Install the NAVAURIC app');b.style.cssText='position:fixed;right:16px;bottom:calc(16px + var(--tabbar-h,env(safe-area-inset-bottom)));z-index:9999;background:#68A7FF;color:#000;border:0;border-radius:999px;padding:10px 16px;font:600 14px system-ui;box-shadow:0 6px 24px rgba(104,167,255,.35);cursor:pointer';b.onclick=function(){b.remove();deferred.prompt();deferred=null;};document.body.appendChild(b);});
 addEventListener('appinstalled',function(){var b=document.getElementById('navInstall');if(b)b.remove();});
})();
