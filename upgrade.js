const {app,session,dialog,safeStorage}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {pipeline}=require('node:stream/promises')
const records=require('./records')
const sites=require('./site-apps')
const file=()=>path.join(app.getPath('userData'),'update-session.bin')
const allowed=url=>typeof url==='string'&&/^(https?:\/\/|file:\/\/\/[a-z]:\/.*\.html?(?:[?#]|$))/i.test(url)
function save(tabs,active){
 const pages=tabs.map(t=>{
  const h=t.w?.navigationHistory
  const entries=h?.getAllEntries()||t.sleep?.entries||[]
  const index=h?.getActiveIndex()??t.sleep?.index
  const url=t.w?.getURL()||t.sleep?.url||t.pending
  if(!allowed(url))return null
  const title=t.w?.getTitle()||t.sleep?.title||url
  const keep=entries[index]?.url===url&&entries.every(e=>allowed(e.url))
  return {url,title,index:keep?index:0,entries:keep?entries.map(({url,title})=>({url,title})):[{url,title}]}
 })
 const state={pages,index:tabs.indexOf(active),apps:sites.openIds()}
 fs.writeFileSync(file()+'.tmp',safeStorage.encryptString(JSON.stringify(state)),{flush:true})
 fs.renameSync(file()+'.tmp',file())
}
const cache=()=>path.join(app.getPath('userData'),'update-cache')
function restore(){
 try{fs.rmSync(cache(),{recursive:true,force:true})}catch{}
 if(!fs.existsSync(file()))return
 try{
  const state=JSON.parse(safeStorage.decryptString(fs.readFileSync(file())))
  fs.unlinkSync(file())
  return state
 }catch(e){console.warn('Session restore failed',e.message)}
}
async function download(version,dir,progress){
 const repo='matvey-tytarenko/Tail-browser'
 const name='Tail-Setup-x64.exe'
 const tag='v'+version
 const meta=await fetch('https://api.github.com/repos/'+repo+'/releases/tags/'+tag,{redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!meta.ok)throw Error('Release unavailable')
 const release=await meta.json()
 const a=release.assets?.find(x=>x.name===name)
 if(release.draft||release.prerelease||release.tag_name!==tag||!/^sha256:[a-f0-9]{64}$/.test(a?.digest)||!(a.size>0&&a.size<524288000))throw Error('Invalid release')
 const res=await fetch('https://github.com/'+repo+'/releases/download/'+tag+'/'+name,{signal:AbortSignal.timeout(300000)})
 if(!res.ok||!['https://github.com','https://release-assets.githubusercontent.com'].includes(new URL(res.url).origin))throw Error('Invalid source')
 const output=path.join(dir,name),hash=createHash('sha256')
 let size=0,percent=-1
 await pipeline(res.body,async function*(chunks){
  for await(const chunk of chunks){
   size+=chunk.length
   if(size>a.size)throw Error('Too large')
   hash.update(chunk)
   const p=Math.floor(size*100/a.size)
   if(p!==percent)progress(percent=p)
   yield chunk
  }
 },fs.createWriteStream(output,{flags:'wx'}))
 if(size!==a.size||'sha256:'+hash.digest('hex')!==a.digest)throw Error('Checksum mismatch')
 return output
}
let busy=false
async function install(version,win,tabs,current){
 if(!version||busy)return
 if(process.platform!=='win32'||!app.isPackaged||!fs.existsSync(path.join(path.dirname(process.execPath),'Uninstall Tail.exe')))return 'Для автообновления установите Tail через EXE.'
 busy=true
 let dir
 try{
  const {response}=await dialog.showMessageBox(win,{message:'Обновить Tail до '+version+'?',detail:'Tail скачает обновление и перезапустится. Вкладки и настройки сохранятся. Сохраните введённый текст и завершите звонки.',buttons:['Обновить','Отмена'],cancelId:1})
  if(response!==0)return
  fs.mkdirSync(cache(),{recursive:true})
  dir=fs.mkdtempSync(path.join(cache(),'Tail-update-'))
  const exe=await download(version,dir,p=>win.webContents.send('progress',p))
  if(win.isDestroyed())return
  if(records.downloading())return 'Дождитесь завершения загрузок и повторите обновление.'
  for(const s of [session.defaultSession,session.fromPartition('persist:tail')]){
   s.flushStorageData()
   await s.cookies.flushStore()
  }
  if(win.isDestroyed()||records.downloading())throw Error('Session changed')
  save(tabs,current())
  try{
   const child=spawn(exe,['/S','/currentuser','--updated','--force-run'],{cwd:dir,detached:true,stdio:'ignore'})
   await once(child,'spawn')
   child.unref()
  }catch(e){fs.unlinkSync(file());throw e}
  dir=null
  app.exit(0)
 }catch(e){
  console.warn('Update failed',e.message)
  return 'Не удалось скачать, проверить или запустить обновление. Попробуйте позже.'
 }finally{
  busy=false
  if(dir)fs.rmSync(dir,{recursive:true,force:true})
 }
}
module.exports={install,restore,save,download}
