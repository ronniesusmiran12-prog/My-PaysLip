const STATIC_CACHE='my-timecard-static-v1';
const PAGE_CACHE='my-timecard-private-page-v1';
const scope=new URL(self.registration.scope);
const appUrl=new URL('app.php',scope);
const homePaths=[scope.pathname,new URL('index.php',scope).pathname];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const assets=await caches.open(STATIC_CACHE);
    await assets.addAll([new URL('app.js',scope),new URL('style.css',scope)]);
    const response=await fetch(appUrl,{credentials:'include',cache:'no-store'});
    if(response.ok&&!response.redirected){
      const pages=await caches.open(PAGE_CACHE);
      await pages.put(appUrl,response);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const cacheNames=await caches.keys();
    await Promise.all(cacheNames.filter(name=>name.startsWith('my-timecard-')&&![STATIC_CACHE,PAGE_CACHE].includes(name)).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const requestUrl=new URL(event.request.url);
  if(requestUrl.origin!==scope.origin)return;

  if(event.request.mode==='navigate'&&(requestUrl.pathname===appUrl.pathname||homePaths.includes(requestUrl.pathname))){
    event.respondWith((async()=>{
      try{
        const response=await fetch(event.request);
        if(response.ok&&!response.redirected){
          const pages=await caches.open(PAGE_CACHE);
          await pages.put(appUrl,response.clone());
        }
        return response;
      }catch{
        const cached=await caches.match(appUrl);
        return cached||new Response('Connect to the internet and open your timecard once to enable offline access.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());
    return;
  }

  if([new URL('app.js',scope).pathname,new URL('style.css',scope).pathname].includes(requestUrl.pathname)){
    event.respondWith((async()=>{
      try{
        const response=await fetch(event.request);
        if(response.ok){
          const assets=await caches.open(STATIC_CACHE);
          await assets.put(event.request,response.clone());
        }
        return response;
      }catch(error){
        const cached=await caches.match(event.request);
        if(cached)return cached;
        throw error;
      }
    })());
  }
});
