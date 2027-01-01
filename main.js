const {app,BrowserWindow,WebContentsView,ipcMain,Menu,session,clipboard}=require('electron')
const path=require('path')
const records=require('./records')
const downloadSafety=require('./download-safety')
const passwords=require('./passwords')
const permissions=require('./permissions')
const updates=require('./updates')
const pageMenu=require('./page-menu')
const shield=require('./shield')
const translate=require('./translate')
const upgrade=require('./upgrade')
const extensions=require('./extensions')
app.setName('Tail')
let win,active,overlay=false,serial=0
const tabs=[]
const safe=url=>/^https?:\/\//i.test(url)
function launchTarget(argv){
 const split=argv.lastIndexOf('--')
 if(split<0||argv.length!==split+2)return
 const target=argv[split+1]
 if(process.platform==='linux'||process.platform==='darwin'){
  if(path.isAbsolute(target)&&/\.html?$/i.test(target))return require('node:url').pathToFileURL(target).href
  const local=URL.parse(target)
  if(local?.protocol==='file:'&&!local.host&&/\.html?$/i.test(local.pathname))return local.href
 }
 if(safe(target))return URL.parse(target)?.href
 if(/^[a-z]:[\\/].*\.html?$/i.test(target))return require('node:url').pathToFileURL(target).href
}
let sleepMinutes=0
function sleepBackground(minAge){
 let changed=false
 for(const t of tabs){
  const w=t.w
  if(!w||t===active||t.edited||t.media||Date.now()-t.lastUsed<minAge)continue
  if(w.isLoading()||w.isCurrentlyAudible()||w.isBeingCaptured()||w.isDevToolsOpened()||!safe(w.getURL()))continue
  const entries=w.navigationHistory.getAllEntries()
  if(!entries.length||entries.some(e=>!safe(e.url)))continue
  t.sleep={entries,index:w.navigationHistory.getActiveIndex(),url:w.getURL(),title:w.getTitle()}
  win.contentView.removeChildView(t.view)
  t.view=null;t.w=null
  w.close({waitForBeforeUnload:false})
  changed=true
 }
 if(changed)sync()
}
setInterval(()=>{if(sleepMinutes)sleepBackground(sleepMinutes*60000)},30000).unref()

let pending=false,fullscreenTab=null
function leaveVideo(t=fullscreenTab){
 if(!t||fullscreenTab!==t)return
 fullscreenTab=null
 if(!win||win.isDestroyed())return
 if(t.w&&!t.w.isDestroyed())t.w.executeJavaScript('if(document.fullscreenElement)document.exitFullscreen()').catch(()=>{})
 win.setFullScreen(false)
 layout()
}
function scheduleSync(){
 if(pending)return
 pending=true
 setImmediate(()=>{pending=false;sync()})
}
let drawer=0,extensionView
function detachExtension(){
 if(!extensionView)return
 const view=extensionView
 extensionView=null
 if(win&&!win.isDestroyed())win.contentView.removeChildView(view)
 if(!view.webContents.isDestroyed())view.webContents.close({waitForBeforeUnload:false})
}
function hideDrawer(){
 if(!drawer)return
 drawer=0
 detachExtension()
 if(win&&!win.isDestroyed()){
  win.webContents.send('drawer',null)
  layout()
 }
}
function toggleDrawer(selection,translator=false){
 if(drawer)return hideDrawer()
 drawer=312
 win.webContents.focus()
 win.webContents.send('drawer',{width:drawer,selection,translator})
 layout()
}
function openExtension(id){
 let url=extensions.popupURL(id)
 if(!drawer||!url)return false
 if(id===extensions.skipId&&active?.w){
  const page=URL.parse(active.w.getURL())
  if(page&&/^https?:$/.test(page.protocol)&&/(^|\.)(rezka\.ag|dreamerscast\.com)$/.test(page.hostname)){
   url+='#'+encodeURIComponent(JSON.stringify({id:active.w.id,url:page.origin+page.pathname+(page.hash.match(/^#s:\d+-e:\d+$/)?.[0]||''),title:active.w.getTitle().slice(0,160)}))
  }
 }
 detachExtension()
 drawer=400
 const view=extensionView=new WebContentsView({webPreferences:{partition:'persist:tail',sandbox:true,contextIsolation:true,nodeIntegration:false}})
 const w=view.webContents
 w.setWindowOpenHandler(({url})=>{
  if(safe(url))setImmediate(()=>{if(win&&view===extensionView)add(url)})
  return {action:'deny'}
 })
 w.on('will-navigate',e=>e.preventDefault())
 w.on('before-input-event',(_,input)=>{if(input.type==='keyDown'&&input.key==='Escape')hideDrawer()})
 w.on('destroyed',()=>{if(view===extensionView)hideDrawer()})
 win.contentView.addChildView(view)
 layout()
 w.loadURL(url).catch(()=>{if(view===extensionView){hideDrawer();require('electron').dialog.showErrorBox('Tail','Не удалось открыть расширение')}})
 return true
}
function layout(){
 if(!win||win.isDestroyed())return
 if(extensionView){
  const [width,height]=win.getContentSize()
  extensionView.setBounds({x:width-drawer,y:140,width:drawer,height:Math.max(1,height-140)})
 }
 if(!active?.view||overlay||win.isDestroyed())return
 const [width,height]=win.getContentSize()
 const y=fullscreenTab===active?0:88
 active.view.setBounds({x:0,y,width:width-drawer,height:Math.max(1,height-y)})
}
function sync(){
 if(!win||win.isDestroyed()||!active)return
 win.webContents.send('state',tabs.filter(t=>!t.w?.isDestroyed()).map(({id,w,error,sleep,icon})=>({
  id,icon,title:sleep?.title||sleep?.url||w?.getTitle()||w?.getURL()||'Новая вкладка',
  url:sleep?.url||w?.getURL()||'',web:!!w,sleeping:!!sleep,error,
  loading:w?.isLoading(),back:w?.navigationHistory.canGoBack(),
  forward:w?.navigationHistory.canGoForward(),active:id===active.id
 })))
}
function select(t){
 if(active!==t){pageMenu.close();hideDrawer()}
 if(!t)return
 if(fullscreenTab!==t)leaveVideo()
 if(active&&active!==t&&tabs.includes(active)){
  active.lastUsed=Date.now()
  active.view?.setVisible(false)
 }
 active=t;overlay=false
 if(t.sleep){
  const history=t.sleep
  t.sleep=null
  go(history.url,history,history.url.startsWith('file:///'))
  return
 }
 layout();t.view?.setVisible(true);sync()
 if(t.w)t.w.focus()
 else win.webContents.focus()
}
function add(url,fromWindows=false,source=false){
 pageMenu.close()
 hideDrawer()
 leaveVideo()
 const t={id:++serial}
 tabs.push(t)
 if(url&&(safe(url)||fromWindows)){
  if(active&&tabs.includes(active)){
   active.lastUsed=Date.now()
   active.view?.setVisible(false)
  }
  active=t
  go(url,undefined,fromWindows,source)
 }else select(t)
}
function close(t){
 const i=tabs.indexOf(t)
 if(i<0||!win||win.isDestroyed())return
 leaveVideo(t)
 tabs.splice(i,1)
 if(t.view)win.contentView.removeChildView(t.view)
 if(t.w&&!t.w.isDestroyed())t.w.close({waitForBeforeUnload:false})
 if(!tabs.length)add()
 else if(t===active)select(tabs[Math.min(i,tabs.length-1)])
 else sync()
}
function readIcon(t,w,urls){
 const src=urls.find(u=>typeof u==='string'&&u.length<65536&&(safe(u)||u.startsWith('data:image/')))
 if(!src||src===t.iconRequest||!safe(w.getURL()))return
 t.iconRequest=src
 // Rasterize in the site's isolated world. Only PNG pixels enter the browser UI.
 w.executeJavaScriptInIsolatedWorld(1001,[{code:'('+rasterIcon.toString()+')('+JSON.stringify(src)+')'}]).then(icon=>{
  if(t.w===w&&t.iconRequest===src&&icon?.startsWith('data:image/png;base64,')&&icon.length<12000){
   t.icon=icon
   scheduleSync()
  }
 }).catch(()=>{})
}
async function installationIcon(favicon){
 const candidates=[]
 function addIcon(src,sizes,base,priority){
  try{
   const url=new URL(src,base)
   if(!/^https?:$/.test(url.protocol)&&!url.href.startsWith('data:image/'))return
   if(location.protocol==='https:'&&url.protocol==='http:')return
   const size=sizes==='any'?512:parseInt(sizes,10)||priority
   candidates.push({url:url.href,size})
  }catch{}
 }
 for(const link of document.querySelectorAll('link[href][rel]')){
  if(/(?:^|\s)(?:apple-touch-icon(?:-precomposed)?|icon)(?:\s|$)/i.test(link.rel)){
   addIcon(link.href,link.sizes.value,location.href,link.rel.includes('apple')?180:32)
  }
 }
 const manifest=document.querySelector('link[rel~="manifest"]')
 if(manifest)try{
  const res=await fetch(manifest.href,{credentials:'omit',signal:AbortSignal.timeout(850)})
  if(res.ok&&Number(res.headers.get('content-length'))<524288){
   const data=await res.json()
   for(const icon of data.icons.slice(0,20)){
    if(icon.src&&icon.purpose!=='monochrome')addIcon(icon.src,icon.sizes,res.url,128)
   }
  }
 }catch{}
 if(favicon)addIcon(favicon,'',location.href,24)
 addIcon('/favicon.ico','',location.href,1)
 const urls=new Set(candidates.sort((a,b)=>b.size-a.size).map(c=>c.url))
 for(const src of [...urls].slice(0,6)){
  try{
   const img=new Image()
   if(new URL(src).origin!==location.origin)img.crossOrigin='anonymous'
   img.src=src
   await Promise.race([img.decode(),new Promise((_,fail)=>setTimeout(fail,600))])
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=128
   const scale=128/Math.max(img.naturalWidth,img.naturalHeight)
   const width=img.naturalWidth*scale,height=img.naturalHeight*scale
   canvas.getContext('2d').drawImage(img,(128-width)/2,(128-height)/2,width,height)
   return canvas.toDataURL()
  }catch{}
 }
}
async function rasterIcon(src){
 const img=new Image()
 if(new URL(src).origin!==location.origin)img.crossOrigin='anonymous'
 img.src=src
 await img.decode()
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=32
 canvas.getContext('2d').drawImage(img,0,0,32,32)
 return canvas.toDataURL()
}
function go(url,history,fromWindows=false,source=false){
 if(!safe(url)&&!(fromWindows&&url.startsWith('file:///')))return
 const t=active
 if(!t.w){
  t.view=new WebContentsView({webPreferences:{partition:'persist:tail',preload:path.join(__dirname,'activity.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  win.contentView.addChildView(t.view)
  const w=t.w=t.view.webContents
  // A sign-in page can call window.close() independently of our toolbar.
  w.once('destroyed',()=>{
   if(t.w===w&&tabs.includes(t))close(t)
  })
  w.on('focus',()=>{if(active===t&&drawer&&!extensionView)hideDrawer()})
  w.on('did-navigate',()=>{if(t===active&&extensionView?.webContents.getURL().startsWith('chrome-extension://'+extensions.skipId+'/'))hideDrawer();t.icon=null;t.iconRequest=null;scheduleSync()})
  w.on('page-favicon-updated',(_,urls)=>readIcon(t,w,urls))
  w.on('enter-html-full-screen',()=>{
   hideDrawer()
   if(t!==active||overlay||!win)return
   fullscreenTab=t
   win.setFullScreen(true)
   layout()
  })
  for(const event of ['leave-html-full-screen','did-navigate','render-process-gone'])w.on(event,()=>leaveVideo(t))
  w.ipc.on('edited',()=>{t.edited=true})
  w.on('before-input-event',(_,input)=>{
   if(input.type==='keyDown'&&input.key==='Escape'&&fullscreenTab===t)leaveVideo(t)
   if(input.type==='keyDown'&&(!input.control||['v','x'].includes(input.key.toLowerCase())))t.edited=true
  })
  w.on('media-started-playing',()=>{t.media=true})
  w.on('media-paused',()=>{t.media=false})
  w.on('did-navigate',()=>{t.edited=false;t.media=false})
  w.on('dom-ready',()=>shield.cosmetic(w))
  w.on('did-finish-load',()=>{if(!t.error)records.visit(w)})
  w.on('did-navigate-in-page',e=>{if(e.isMainFrame)records.visit(w)})
  // OAuth popups need a real WindowProxy, opener and the same session.
  w.setWindowOpenHandler(({url,disposition})=>{
   if(shield.popup(w,url))return {action:'deny'}
   const blank=url==='about:blank'
   const target=URL.parse(url)
   const local=target&&['127.0.0.1','localhost','[::1]'].includes(target.hostname)
   if(active===t&&!overlay&&permissions.origin(w.getURL())&&
      (blank||target?.protocol==='https:'||local&&safe(url))&&
      (disposition==='new-window'||target?.origin==='https://accounts.google.com')){
    return {action:'allow',overrideBrowserWindowOptions:{
     parent:win,frame:true,transparent:false,alwaysOnTop:false,fullscreen:false,
     autoHideMenuBar:true,width:540,height:700,show:true,
     webPreferences:{session:w.session,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}
    }}
   }
   if(safe(url))setImmediate(()=>add(url))
   return {action:'deny'}
  })
  w.on('did-create-window',child=>{
   const popup=child.webContents
   popup.on('dom-ready',()=>shield.cosmetic(popup))
   popup.setWindowOpenHandler(()=>({action:'deny'}))
   for(const event of ['will-navigate','will-redirect']){
    popup.on(event,(e,url)=>{if(!safe(url)&&url!=='about:blank')e.preventDefault()})
   }
   child.on('page-title-updated',e=>e.preventDefault())
   const title=()=>child.setTitle('Tail  •  '+(URL.parse(popup.getURL())?.origin||''))
   popup.on('did-navigate',title)
   title()
  })
  w.on('will-navigate',(e,url)=>{if(!safe(url))e.preventDefault()})
  for(const event of ['page-title-updated','did-start-loading','did-stop-loading','did-navigate','did-navigate-in-page'])w.on(event,scheduleSync)
  w.on('did-fail-load',(_,code,msg,url,main)=>{if(main&&code!==-3){t.error=msg;sync()}})
  w.on('did-start-navigation',(_,details)=>{if(details.isMainFrame)t.error=null})
  const showMenu=pageMenu.attach(win,t,{
   active:()=>!!win&&active===t&&t.w===w&&!overlay,
   source:url=>add(url,false,true),
   translate:()=>{hideDrawer();leaveVideo();toggleDrawer('',true)}
  })
  w.on('context-menu',(_,p)=>{
   const items=[]
   if(safe(p.linkURL))items.push({label:'Открыть в новой вкладке',click:()=>add(p.linkURL)},{label:'Копировать ссылку',click:()=>clipboard.writeText(p.linkURL)})
   if(p.isEditable)items.push({role:'cut'},{role:'paste'})
   if(p.selectionText&&!p.isEditable)items.push({label:'Перевести выделенное',click:()=>{
    if(t!==active||!win)return
    hideDrawer()
    leaveVideo()
    toggleDrawer(p.selectionText.slice(0,5000))
   }})
   if(p.selectionText)items.push({role:'copy'})
   if(items.length){
    pageMenu.close()
    items.push({type:'separator'},{label:'Проверить элемент',click:()=>w.inspectElement(p.x,p.y)})
    Menu.buildFromTemplate(items).popup({window:win})
   }else showMenu(p)
  })
 }
 t.error=null
 const w=t.w
 t.pending=url
 if(history)w.navigationHistory.restore(history).catch(()=>{if(!w.isDestroyed())w.loadURL(url).catch(()=>{})})
 else w.loadURL(source?'view-source:'+url:url).catch(()=>{})
 select(t)
}
function showSection(section){
 hideDrawer()
 win.webContents.send('menu',section)
}
function command(action,value){
 pageMenu.close()
 if(['address','panel','menu','history','downloads'].includes(action))leaveVideo()
 const w=active?.w
 const t=tabs.find(t=>t.id===value)
 switch(action){
 case 'history':case 'downloads':showSection(action);break
 case 'extension':{
  const id=extensions.listing(w?.getURL())
  if(id)extensions.install(win,id)
  break
 }
 case 'menu':toggleDrawer();break
 case 'dismiss':hideDrawer();break
 case 'store':hideDrawer();add('https://chromewebstore.google.com/category/extensions');break
 case 'apps':case 'installed':case 'settings':showSection(action);break
 case 'minimize':win.minimize();break
 case 'maximize':win.isMaximized()?win.unmaximize():win.maximize();break
 case 'quit':win.close();break
 case 'icon':{
  if(typeof value!=='string'||value.length>150000||!value.startsWith('data:image/png;base64,'))break
  const icon=require('electron').nativeImage.createFromDataURL(value)
  if(!icon.isEmpty())win.setIcon(icon)
  break
 }
 case 'private':hideDrawer();require('./private').open();break
 case 'fillLogin':
  hideDrawer()
  if(!overlay)passwords.choose(win,w,()=>active?.w===w&&!overlay)
  break
 case 'foxSurprise':add('https://www.youtube.com/watch?v=dQw4w9WgXcQ');break
 case 'new':add();break
 case 'go':go(value);break
 case 'select':select(t);break
 case 'close':close(value===undefined?active:t);break
 case 'back':if(w?.navigationHistory.canGoBack())w.navigationHistory.goBack();break
 case 'forward':if(w?.navigationHistory.canGoForward())w.navigationHistory.goForward();break
 case 'reload':w?.reload();break
 case 'stop':w?.stop();break
 case 'panel':if(value)hideDrawer();overlay=!!value;layout();active?.view?.setVisible(!overlay);if(!overlay&&!drawer)w?.focus();break
 case 'sleep':sleepBackground(0);break
 case 'timer':if([0,5,15,30,60].includes(value))sleepMinutes=value;break
 case 'address':win.webContents.focus();win.webContents.send('address');break
 case 'next':select(tabs[(tabs.indexOf(active)+1)%tabs.length]);break
 }
}
function setupSession(){
 const s=session.fromPartition('persist:tail')
 shield.setup(s)
 permissions.setup(s,w=>active?.w===w&&!overlay?win:null)
 s.on('will-download',(e,item,source)=>{
  const checked=downloadSafety.check(e,item,(source&&BrowserWindow.fromWebContents(source))||win)
  if(!checked)return
  records.download(item,event=>{
   if(win&&!win.isDestroyed())win.webContents.send('download-status',event)
  },checked.risk)
 })
}
function browse(url,fromWindows=false){
 if(win&&!win.isDestroyed()){
  if(win.isMinimized())win.restore()
  win.show();win.focus()
  if(url&&(safe(url)||fromWindows)){
   if(tabs.length)add(url,fromWindows)
   else win.webContents.once('dom-ready',()=>add(url,fromWindows))
  }
  return
 }
 win=new BrowserWindow({icon:process.platform==='linux'?path.join(__dirname,'installer/fox.png'):undefined,frame:false,width:1320,height:850,minWidth:760,minHeight:550,backgroundColor:'#100f1e',title:'Tail',webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true}})
 for(const event of ['maximize','unmaximize'])win.on(event,()=>win.webContents.send('maximized',win.isMaximized()))
 const keys={private:'Ctrl+Shift+N',fillLogin:'Ctrl+Shift+L',foxSurprise:'Ctrl+Shift+F',history:'Ctrl+H',downloads:'Ctrl+J',new:'Ctrl+T',close:'Ctrl+W',address:'Ctrl+L',reload:'Ctrl+R',next:'Ctrl+Tab',back:'Alt+Left',forward:'Alt+Right'}
 if(process.platform==='darwin')require('./mac-menu').register(win,keys,command)
 else win.setMenu(Menu.buildFromTemplate([{label:'Tail',submenu:Object.entries(keys).map(([label,accelerator])=>({label,accelerator,click:()=>command(label)}))}]))
 if(process.platform!=='darwin')win.setMenuBarVisibility(false)
 win.on('resize',layout)
 win.on('enter-full-screen',layout)
 win.on('leave-full-screen',()=>{leaveVideo();layout()})
 win.on('closed',()=>{
  hideDrawer()
  const old=tabs.splice(0)
  active=null;overlay=false;fullscreenTab=null;win=null
  for(const t of old)if(t.w&&!t.w.isDestroyed())t.w.close()
 })
 const opening=win
 win.webContents.once('dom-ready',async()=>{
  const state=await upgrade.restore()
  if(win!==opening||opening.isDestroyed())return
  if(state?.pages.length){
   for(const sleep of state.pages)tabs.push({id:++serial,sleep})
   select(tabs[state.index]||tabs[0])
   for(const id of state.apps){
    const site=sites.read(id)
    if(site)sites.open(site,browse)
   }
  }
  if(url||!tabs.length)add(url,fromWindows)
 })
 win.loadFile(path.join(__dirname,'index.html'))
}
const sites=require('./site-apps')
function trusted(e){
 return win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame
}
ipcMain.on('action',(e,...args)=>{if(trusted(e))command(...args)})
ipcMain.handle('tools',async(e,op,arg,text,id)=>{
 if(!trusted(e)||!drawer)return
 const w=active?.w
 if(['shield','site','global'].includes(op))return shield.settings(w,op,arg)
 if(id!==active?.id)return
 if(op==='stop'){translate.cancel(w||win.webContents);return}
 if(op!=='text'&&op!=='restore'&&(!w||!safe(w.getURL())))return
 return translate.run(w||win.webContents,op,arg,text,p=>{
  if(win&&drawer&&active?.id===id)win.webContents.send('translating',p)
 })
})
ipcMain.handle('extensions',async(e,op,id)=>{
 if(!trusted(e)||!drawer)return
 if(op==='open')return openExtension(id)
 if(op==='back'){
  detachExtension()
  drawer=312
  layout()
  op='list'
 }
 return extensions.manage(win,op,id)
})
ipcMain.handle('updates',(e,action)=>{
 if(!trusted(e))return
 if(action==='install'&&process.platform!=='win32')return updates.show()
 if(action==='install')return upgrade.install(updates.available(),win,tabs,()=>active)
 if(action==='open')return updates.show()
 if(action==='check')return updates.check()
})
const defaults=require('./default-browser')
ipcMain.handle('default-browser',(e,action)=>{
 if(!trusted(e))return 'error'
 return action==='choose'?defaults.openSettings():defaults.status()
})
ipcMain.handle('profile-sync',(e,op,data)=>{
 if(!trusted(e)||e.senderFrame.url!==require('node:url').pathToFileURL(path.join(__dirname,'index.html')).href)return
 return require('./profile-sync').handle(win,op,data)
})
ipcMain.handle('passwords',(e,op)=>{if(trusted(e))return passwords.manage(win,op)})
ipcMain.handle('records',(e,type,action,id)=>{if(trusted(e))return records.handle(type,action,id,win)})
ipcMain.handle('permissions',(e,change)=>{
 if(!trusted(e))return
 return {...permissions.settings(change),current:permissions.origin(active?.w?.getURL())}
})
ipcMain.handle('sites',async(e,op,data={})=>{
 if(!trusted(e))return
 try{
  if(op==='install'){
   if(!active?.w||active.w.getURL()!==data.url)throw Error('Страница изменилась. Откройте меню заново.')
   const page=active.w
   const code='('+installationIcon.toString()+')('+JSON.stringify(active.iconRequest||'')+')'
   const icon=await Promise.race([
    page.executeJavaScriptInIsolatedWorld(1001,[{code}]).catch(()=>null),
    new Promise(resolve=>setTimeout(resolve,3000))
   ])
   if(active?.w!==page||page.isDestroyed()||page.getURL()!==data.url)throw Error('Страница изменилась. Откройте меню заново.')
   const a=sites.install(data.url,data.name,icon||active.icon||data.icon)
   sites.open(a,browse)
  }
  if(op==='open'||op==='remove'){
   const a=sites.read(data.id)
   if(!a)throw Error('Приложение не найдено')
   if(op==='open')sites.open(a,browse)
   else sites.remove(a)
  }
  return {apps:sites.list()}
 }catch(err){return {error:err.message}}
})
function launch(argv){
 const arg=argv.find(v=>/^--tail-site=[a-f0-9]{24}$/.test(v))
 const a=arg&&sites.read(arg.split('=')[1])
 if(a)sites.open(a,browse)
 else browse(launchTarget(argv),true)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
 const pending=[]
 let initialized=false
 if(process.platform==='darwin'){
  function receive(action){
   if(initialized)action()
   else pending.push(action)
  }
  app.on('open-url',(event,url)=>{
   event.preventDefault()
   const site=/^tail-site:\/\/open\/([a-f0-9]{24})$/.exec(url)
   if(site)receive(()=>launch(['--tail-site='+site[1]]))
   else if(safe(url)&&URL.parse(url))receive(()=>browse(url))
  })
  app.on('open-file',(event,file)=>{
   event.preventDefault()
   if(path.isAbsolute(file)&&/\.html?$/i.test(file))receive(()=>browse(require('node:url').pathToFileURL(file).href,true))
  })
  app.on('activate',()=>{if(initialized&&!BrowserWindow.getAllWindows().length)browse()})
 }
 const ready=app.whenReady().then(async()=>{
  setupSession()
  await extensions.init().catch(e=>console.warn(e.message))
  Menu.setApplicationMenu(null)
  initialized=true
  if(pending.length)pending.splice(0).forEach(action=>action())
  else launch(process.argv)
 })
 app.on('second-instance',(_,argv)=>ready.then(()=>launch(argv)))
 app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()})
}
