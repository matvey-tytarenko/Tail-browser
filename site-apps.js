const {app,BrowserWindow,dialog,shell,Menu,nativeImage}=require('electron')
const fs=require('fs'),path=require('path'),crypto=require('crypto')
const shield=require('./shield')
const linux=process.platform==='linux'
const mac=process.platform==='darwin'
const macLink=id=>'<plist version="1.0"><dict><key>URL</key><string>tail-site://open/'+id+'</string></dict></plist>'
const iconExt=linux||mac?'.png':'.ico'
const desktopEntry=a=>require('./linux-desktop').entry(a.name,file(a.id,iconExt),'--tail-site='+a.id)
const folder=()=>path.join(app.getPath('userData'),'site-apps')
const file=(id,ext)=>path.join(folder(),id+ext)
const valid=id=>/^[a-f0-9]{24}$/.test(id)
const key=url=>crypto.createHash('sha256').update(url).digest('hex').slice(0,24)
const windows=new Map()
function read(id){
 if(!valid(id))return
 try{
  const {name,url}=JSON.parse(fs.readFileSync(file(id,'.json'),'utf8'))
  if(key(url)===id&&/^https?:\/\//i.test(url)&&typeof name==='string')return {id,name,url}
 }catch{}
}
function list(){
 if(!fs.existsSync(folder()))return []
 return fs.readdirSync(folder()).filter(n=>n.endsWith('.json')).map(n=>read(n.slice(0,-5))).filter(Boolean).map(a=>{
  try{
   const image=nativeImage.createFromPath(file(a.id,iconExt))
   if(!image.isEmpty())a.icon=image.resize({width:32,height:32}).toDataURL()
  }catch{}
  return a
 })
}
function shortcut(a){
 if(mac)return path.join(app.getPath('desktop'),(a.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim()||'Tail')+'-'+a.id.slice(0,6)+'.webloc')
 if(linux)return path.join(app.getPath('desktop'),'tail-'+a.id+'.desktop')
 const label=a.name.replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,48).trim()||'Сайт'
 return path.join(app.getPath('desktop'),label+' (Tail '+a.id.slice(0,6)+').lnk')
}
const args=id=>(app.isPackaged?'':'"'+app.getAppPath()+'" ')+'--tail-site='+id
function owned(a){
 try{
  if(mac)return fs.readFileSync(shortcut(a),'utf8')===macLink(a.id)
  if(linux)return fs.readFileSync(shortcut(a),"utf8")===desktopEntry(a)
  const link=shell.readShortcutLink(shortcut(a))
  return link.args===args(a.id)&&link.target.toLowerCase()===process.execPath.toLowerCase()
 }catch{return false}
}
function saveIcon(id,data){
 if(typeof data!=='string'||data.length>120000||!data.startsWith('data:image/png;base64,'))throw Error('Некорректный значок')
 const image=nativeImage.createFromDataURL(data)
 if(image.isEmpty())throw Error('Значок не загрузился')
 const png=image.resize({width:128,height:128}).toPNG()
 if(linux||mac)return fs.writeFileSync(file(id,iconExt),png)
 const header=Buffer.from([0,0,1,0,1,0,128,128,0,0,1,0,32,0,0,0,0,0,22,0,0,0])
 header.writeUInt32LE(png.length,14)
 fs.writeFileSync(file(id,'.ico'),Buffer.concat([header,png]))
}
function install(url,name,icon){
 const u=new URL(url)
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('Выберите обычную страницу сайта')
 const id=key(u.href)
 fs.mkdirSync(folder(),{recursive:true})
 const a=read(id)||{id,url:u.href,name:name.trim().slice(0,48)||u.hostname}
 if(fs.existsSync(shortcut(a))&&!owned(a))throw Error('Имя ярлыка уже занято')
 saveIcon(id,icon)
 fs.writeFileSync(file(id,'.json'),JSON.stringify(a))
 if(linux||mac){
  fs.mkdirSync(app.getPath('desktop'),{recursive:true})
  if(owned(a))fs.unlinkSync(shortcut(a))
  fs.writeFileSync(shortcut(a),mac?macLink(id):desktopEntry(a),{mode:mac?0o644:0o755,flag:'wx'})
 }else if(!shell.writeShortcutLink(shortcut(a),'create',{target:process.execPath,args:args(id),cwd:app.getAppPath(),icon:file(id,'.ico'),iconIndex:0,description:a.name,appUserModelId:'Tail.Site.'+id}))throw Error('Ярлык не создан. Проверьте доступ к рабочему столу.')
 return a
}
function remove(a){
 if(owned(a))fs.unlinkSync(shortcut(a))
 for(const ext of [iconExt,'.json'])fs.rmSync(file(a.id,ext),{force:true})
}
function open(a,browse){
 const existing=windows.get(a.id)
 if(existing){if(existing.isMinimized())existing.restore();existing.show();existing.focus();return existing}
 const origin=new URL(a.url).origin
 const w=new BrowserWindow({title:a.name+' — '+origin,width:1140,height:800,icon:file(a.id,iconExt),backgroundColor:'#181827',webPreferences:{partition:'persist:tail',sandbox:true,contextIsolation:true,nodeIntegration:false}})
 windows.set(a.id,w)
 w.on('closed',()=>windows.delete(a.id))
 if(process.platform==='win32')w.setAppDetails({appId:'Tail.Site.'+a.id})
 if(!mac)w.setMenu(null)
 const page=w.webContents
 w.on('page-title-updated',e=>e.preventDefault())
 function external(e,url){
  if(URL.parse(url)?.origin===origin&&/^https?:/i.test(url))return
  e.preventDefault()
  if(/^https?:\/\//i.test(url))browse(url)
 }
 page.on('will-navigate',e=>external(e,e.url))
 page.on('will-redirect',e=>{if(e.isMainFrame)external(e,e.url)})
 page.on('dom-ready',()=>shield.cosmetic(page))
 page.setWindowOpenHandler(({url})=>{
  if(shield.popup(page,url))return {action:'deny'}
  if(/^https?:\/\//i.test(url))setImmediate(()=>browse(url))
  return {action:'deny'}
 })
 const back=()=>{if(page.navigationHistory.canGoBack())page.navigationHistory.goBack()}
 const forward=()=>{if(page.navigationHistory.canGoForward())page.navigationHistory.goForward()}
 page.on('before-input-event',(e,k)=>{
  if(k.type!=='keyDown')return
  const key=k.key.toLowerCase()
  const fn=k.alt?{arrowleft:back,arrowright:forward}[key]:(mac?k.meta:k.control)?{r:()=>page.reload(),w:()=>w.close(),l:()=>browse(page.getURL())}[key]:key==='f5'?()=>page.reload():null
  if(typeof fn==='function'){e.preventDefault();fn()}
 })
 page.on('context-menu',(_,p)=>{
  const items=[{label:'Назад',click:back},{label:'Вперёд',click:forward},{label:'Обновить',click:()=>page.reload()},{label:'Открыть в Tail',click:()=>browse(page.getURL())}]
  if(p.selectionText)items.push({role:'copy'})
  if(p.isEditable)items.push({role:'paste'})
  if(/^https?:/i.test(p.linkURL))items.push({label:'Открыть ссылку в Tail',click:()=>browse(p.linkURL)})
  Menu.buildFromTemplate(items).popup({window:w})
 })
 page.on('did-fail-load',(_,code,msg,url,main)=>{
  if(main&&code!==-3&&!w.isDestroyed())dialog.showMessageBox(w,{message:'Не удалось загрузить сайт',detail:msg,buttons:['Повторить','Закрыть']}).then(({response})=>{if(!w.isDestroyed())response?w.close():page.reload()})
 })
 page.loadURL(a.url).catch(()=>{})
 return w
}
module.exports={open,install,read,list,remove,shortcut,openIds:()=>[...windows.keys()]}
