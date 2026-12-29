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
async function save(tabs,active){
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
 const encrypted=await safeStorage.encryptStringAsync(JSON.stringify(state))
 await fs.promises.writeFile(file()+'.tmp',encrypted,{flush:true})
 await fs.promises.rename(file()+'.tmp',file())
}
const cache=()=>path.join(app.getPath('userData'),'update-cache')
async function restore(){
 fs.promises.readdir(cache()).then(names=>Promise.all(names.filter(n=>/^Tail-update-[a-zA-Z0-9]+$/.test(n)).map(name=>fs.promises.rm(path.join(cache(),name),{recursive:true,force:true,maxRetries:5,retryDelay:800})))).catch(()=>{})
 const failed=path.join(app.getPath('userData'),'update-failed')
 if(fs.existsSync(failed)){
  fs.promises.unlink(failed).catch(()=>{})
  dialog.showMessageBox({type:'warning',message:'Не удалось установить обновление Tail',detail:'Проверьте версию в настройках. Можно повторить обновление или запустить установщик вручную. Подробности сохранены в update.log в папке профиля.'})
 }
 if(!fs.existsSync(file()))return
 try{
  const state=JSON.parse((await safeStorage.decryptStringAsync(await fs.promises.readFile(file()))).result)
  fs.unlinkSync(file())
  return state
 }catch(e){console.warn('Session restore failed',e.message)}
}
async function download(version,dir,progress,verified=()=>{}){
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
 verified(a.digest.slice(7))
 return output
}
async function prepare(dir,version,digest,source=path.join(process.resourcesPath,'TailUpdate.exe')){
 const helper=path.join(dir,'TailUpdate.exe')
 await fs.promises.copyFile(source,helper,fs.constants.COPYFILE_EXCL)
 const child=spawn(helper,[String(process.pid),version,digest],{cwd:dir,detached:true,stdio:'ignore'})
 await once(child,'spawn')
 child.unref()
 const limit=Date.now()+60000
 try{
  while(Date.now()<limit){
   if(child.exitCode!==null||child.signalCode)throw Error('Helper stopped')
   if(await fs.promises.access(path.join(dir,'ready')).then(()=>true,()=>false))return child
   await new Promise(resolve=>setTimeout(resolve,150))
  }
  throw Error('Helper timeout')
 }catch(e){if(child.exitCode===null)child.kill();throw e}
}
let busy=false
async function install(version,win,tabs,current){
 if(!version||busy)return
 if(process.platform!=='win32'||!app.isPackaged||!fs.existsSync(path.join(path.dirname(process.execPath),'Uninstall Tail.exe')))return 'Для автообновления установите Tail через EXE.'
 busy=true
 let dir,child,saved=false,handedOff=false
 const progress=p=>{if(!win.isDestroyed())win.webContents.send('progress',p)}
 try{
  const {response}=await dialog.showMessageBox(win,{message:'Обновить Tail до '+version+'?',detail:'Tail скачает обновление и перезапустится. Вкладки и настройки сохранятся. Сохраните введённый текст и завершите звонки.',buttons:['Обновить','Отмена'],cancelId:1})
  if(response!==0)return
  progress('Подключение…')
  await fs.promises.mkdir(cache(),{recursive:true})
  dir=await fs.promises.mkdtemp(path.join(cache(),'Tail-update-'))
  let digest
  await download(version,dir,progress,value=>{digest=value})
  if(win.isDestroyed())return
  if(records.downloading())return 'Дождитесь завершения загрузок и повторите обновление.'
  progress('Подготовка установки…')
  child=await prepare(dir,version,digest)
  if(win.isDestroyed())return
  progress('Сохраняю вкладки…')
  for(const s of [session.defaultSession,session.fromPartition('persist:tail')]){
   s.flushStorageData()
   await s.cookies.flushStore()
  }
  if(win.isDestroyed()||records.downloading())throw Error('Session changed')
  await save(tabs,current())
  saved=true
  if(win.isDestroyed()||records.downloading()||child.exitCode!==null)throw Error('Update interrupted')
  progress('Перезапуск Tail…')
  await fs.promises.writeFile(path.join(dir,'install'),version,{flag:'wx'})
  // A page can cancel a normal quit. Disarm the helper if Tail stays open.
  await new Promise((resolve,reject)=>{
   const quitting=()=>{
    clearTimeout(timeout)
    handedOff=true
    resolve()
   }
   const timeout=setTimeout(()=>{
    app.removeListener('quit',quitting)
    reject(Error('Quit cancelled'))
   },15000)
   app.once('quit',quitting)
   app.quit()
  })
 }catch(e){
  console.warn('Update failed',e.message)
  await fs.promises.appendFile(path.join(app.getPath('userData'),'update.log'),new Date().toISOString()+' preparation failed '+e.message+'\n').catch(()=>{})
  return 'Не удалось подготовить обновление. Tail останется открытым. Повторите попытку или скачайте установщик со страницы релиза.'
 }finally{
  if(!handedOff){
   if(child&&child.exitCode===null)child.kill()
   if(saved)await fs.promises.unlink(file()).catch(()=>{})
   if(dir)fs.promises.rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{})
   busy=false
  }
 }
}
module.exports={install,restore,save,download,prepare}
