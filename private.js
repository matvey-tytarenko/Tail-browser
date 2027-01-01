const {BrowserWindow,WebContentsView,session,Menu}=require('electron')
const {randomUUID}=require('node:crypto')
const path=require('node:path')
const shield=require('./shield')
const downloadSafety=require('./download-safety')
function web(url){
 const u=URL.parse(url)
 return u&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password
}
function open(){
 const isolated=session.fromPartition('private-'+randomUUID(),{cache:false})
 isolated.setPermissionCheckHandler(()=>false)
 isolated.setPermissionRequestHandler((_,__,reply)=>reply(false))
 shield.setup(isolated)
 const win=new BrowserWindow({title:'Tail · Инкогнито',width:1160,height:780,minWidth:640,minHeight:440,
  backgroundColor:'#100f1e',webPreferences:{session:isolated,preload:path.join(__dirname,'private-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
 const guard=(e,item)=>downloadSafety.check(e,item,win)
 isolated.on('will-download',guard)
 const ui=win.webContents,tabs=[]
 let active,closing=false,serial=0
 ui.on('will-navigate',e=>e.preventDefault())
 ui.setWindowOpenHandler(()=>({action:'deny'}))
 function layout(){
  if(!active?.view||closing)return
  const [width,height]=win.getContentSize()
  active.view.setBounds({x:0,y:92,width,height:Math.max(1,height-92)})
 }
 function sync(){
  if(closing||ui.isDestroyed())return
  ui.send('tabs',tabs.map(t=>{
   const w=t.view?.webContents
   if(!w||w.isDestroyed())return {id:t.id,active:active===t,title:'Новая вкладка'}
   return {id:t.id,active:active===t,url:w.getURL()||t.url,title:w.getTitle()||t.url,
    back:w.navigationHistory.canGoBack(),forward:w.navigationHistory.canGoForward(),loading:w.isLoading()}
  }))
 }
 function select(t){
  if(!t||closing)return
  active?.view?.setVisible(false)
  active=t
  layout()
  t.view?.setVisible(true)
  sync()
  if(t.view)t.view.webContents.focus()
  else command('address')
 }
 function close(t){
  const i=tabs.indexOf(t)
  if(i<0||closing)return
  tabs.splice(i,1)
  if(t.view){
   win.contentView.removeChildView(t.view)
   const w=t.view.webContents
   if(!w.isDestroyed())w.close({waitForBeforeUnload:false})
  }
  if(!tabs.length)return win.close()
  if(t===active){active=null;select(tabs[Math.min(i,tabs.length-1)])}
  else sync()
 }
 function add(url){
  if(closing)return
  const t={id:++serial}
  tabs.push(t)
  select(t)
  if(url)go(url)
 }
 function go(url){
  if(!web(url)||!active)return
  const t=active
  t.url=url
  if(!t.view){
   t.view=new WebContentsView({webPreferences:{session:isolated,sandbox:true,contextIsolation:true,nodeIntegration:false}})
   win.contentView.addChildView(t.view)
   const w=t.view.webContents
   w.setWindowOpenHandler(({url})=>{
    if(shield.popup(w,url))return {action:'deny'}
    if(web(url))setImmediate(()=>add(url))
    return {action:'deny'}
   })
   for(const event of ['will-navigate','will-redirect'])w.on(event,(e,url)=>{if(!web(url))e.preventDefault()})
   for(const event of ['page-title-updated','did-start-loading','did-stop-loading','did-navigate','did-navigate-in-page'])w.on(event,sync)
   w.on('dom-ready',()=>shield.cosmetic(w))
   w.once('destroyed',()=>close(t))
   layout()
  }
  t.view.webContents.focus()
  t.view.webContents.loadURL(url).catch(()=>{})
  sync()
 }
 function command(op,value){
  if(closing)return
  const w=active?.view?.webContents
  switch(op){
   case 'go':return go(value)
   case 'new':return add()
   case 'select':return select(tabs.find(t=>t.id===value))
   case 'close':return close(value===undefined?active:tabs.find(t=>t.id===value))
   case 'back':if(w?.navigationHistory.canGoBack())w.navigationHistory.goBack();break
   case 'forward':if(w?.navigationHistory.canGoForward())w.navigationHistory.goForward();break
   case 'reload':if(w?.isLoading())w.stop();else w?.reload();break
   case 'address':ui.focus();ui.send('address');break
   case 'next':select(tabs[(tabs.indexOf(active)+1)%tabs.length]);break
   case 'private':open();break
  }
 }
 ui.ipc.on('private-command',(e,op,value)=>{if(e.senderFrame===ui.mainFrame)command(op,value)})
 const keys={new:'Ctrl+T',close:'Ctrl+W',address:'Ctrl+L',private:'Ctrl+Shift+N',next:'Ctrl+Tab',back:'Alt+Left',forward:'Alt+Right',reload:'Ctrl+R'}
 if(process.platform==='darwin')require('./mac-menu').register(win,keys,command)
 else win.setMenu(Menu.buildFromTemplate([{label:'Tail',submenu:Object.entries(keys).map(([label,accelerator])=>({label,accelerator,click:()=>command(label)}))}]))
 if(process.platform!=='darwin')win.setMenuBarVisibility(false)
 win.on('resize',layout)
 win.on('closed',()=>{
  closing=true
  isolated.off('will-download',guard)
  for(const t of tabs.splice(0)){
   const w=t.view?.webContents
   if(w&&!w.isDestroyed())w.close({waitForBeforeUnload:false})
  }
  active=null
  isolated.clearData().catch(()=>{})
  isolated.closeAllConnections().catch(()=>{})
 })
 ui.once('did-finish-load',()=>add())
 win.loadFile(path.join(__dirname,'private.html'))
 return win
}
module.exports={open}
