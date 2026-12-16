const {app,dialog,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const labels={audio:'Микрофон',video:'Камера',notifications:'Уведомления',geolocation:'Местоположение'}
const kinds=Object.keys(labels)
const choices=new Map()
const blocked=new Set()
const pending=new WeakSet()
const file=()=>path.join(app.getPath('userData'),'site-permissions.json')
function origin(url){
 const u=URL.parse(url)
 if(!u)return null
 if(u.protocol==='https:'||(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))return u.origin
 return null
}
function snapshot(){
 return {labels,blocked:[...blocked],sites:Object.fromEntries(choices)}
}
function save(){
 const tmp=file()+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify(snapshot()),'utf8')
 fs.renameSync(tmp,file())
}
function update({site,kind,mode}){
 if(!kinds.includes(kind))return
 if(site===null){
  if(mode==='block')blocked.add(kind)
  if(mode==='ask')blocked.delete(kind)
 }else if(site&&origin(site)===site){
  const rules={...choices.get(site)}
  if(mode==='ask')delete rules[kind]
  else if(['allow','block'].includes(mode))rules[kind]=mode
  if(Object.keys(rules).length)choices.set(site,rules)
  else choices.delete(site)
 }
}
function settings(change){
 if(change){
  if(change.reset)choices.clear()
  else update(change)
  try{save()}catch{return {...snapshot(),error:true}}
 }
 return snapshot()
}
function identify(w,details,requesting){
 if(!w||w.isDestroyed()||!details.isMainFrame)return null
 const site=origin(w.getURL())
 if(!site||![requesting,details.requestingUrl,details.securityOrigin,details.embeddingOrigin].every(s=>!s||origin(s)===site))return null
 return site
}
function needs(permission,details,check){
 if(permission!=='media')return kinds.includes(permission)&&!['video','audio'].includes(permission)?[permission]:[]
 const types=check?[details.mediaType]:details.mediaTypes
 return Array.isArray(types)&&types.every(k=>k==='audio'||k==='video')?[...new Set(types)]:[]
}
function decision(site,k){return blocked.has(k)?'block':choices.get(site)?.[k]||'ask'}
function setup(session,windowFor){
 function visiblePage(w){
  if(!w||w.isDestroyed())return false
  const host=windowFor(w)||BrowserWindow.fromWebContents(w)
  return !!host&&(host.webContents===w||windowFor(w)===host)&&host.isVisible()&&!host.isMinimized()
 }
 try{
  const stored=JSON.parse(fs.readFileSync(file(),'utf8'))
  for(const kind of stored.blocked||[])update({site:null,kind,mode:'block'})
  for(const [site,values] of Object.entries(stored.sites||{})){
   for(const [kind,mode] of Object.entries(values))update({site,kind,mode})
  }
 }catch(e){if(e.code!=='ENOENT')console.warn('Tail: site preferences could not be loaded')}
 session.setPermissionCheckHandler((w,p,requesting,d)=>{
  if(p==='fullscreen')return visiblePage(w)
  const site=identify(w,d,requesting)
  const types=needs(p,d,true)
  return !!site&&types.length>0&&types.every(k=>decision(site,k)==='allow')
 })
 async function ask(w,p,d){
  if(p==='fullscreen')return visiblePage(w)
  const site=identify(w,d)
  const types=needs(p,d,false)
  if(!site||!types.length||types.some(k=>decision(site,k)==='block'))return false
  const unknown=types.filter(k=>decision(site,k)==='ask')
  if(!unknown.length)return true
  const owner=BrowserWindow.fromWebContents(w)
  const host=windowFor(w)||(owner?.webContents===w?owner:null)
  if(!host||host.isDestroyed()||!host.isVisible()||host.isMinimized()||pending.has(w))return false
  pending.add(w)
  let changed=false
  const navigation=e=>{if(e.isMainFrame&&!e.isSameDocument)changed=true}
  w.on('did-start-navigation',navigation)
  try{
   const result=await dialog.showMessageBox(host,{
    title:'Tail · Разрешения сайта',type:'question',message:site,
    detail:'Разрешить сайту доступ?\n\n'+unknown.map(k=>labels[k]).join(' и ')+'\n\nБез сохранения выбор действует только для этого запроса.',
    buttons:['Не разрешать','Разрешить'],defaultId:0,cancelId:0,
    checkboxLabel:'Запомнить выбор для этого сайта',checkboxChecked:false
   })
   if(changed||identify(w,d)!==site||host.isDestroyed()||types.some(k=>decision(site,k)==='block'))return false
   const allow=result.response===1
   if(result.checkboxChecked){
    for(const kind of unknown)update({site,kind,mode:allow?'allow':'block'})
    save()
   }
   return allow
  }finally{pending.delete(w);w.removeListener('did-start-navigation',navigation)}
 }
 session.setPermissionRequestHandler((w,p,cb,d)=>{ask(w,p,d).then(cb,()=>cb(false))})
}
module.exports={setup,settings,origin}
