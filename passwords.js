const {app,safeStorage,dialog,Menu}=require('electron')
const fs=require('node:fs/promises'),path=require('node:path')
const {parse}=require('csv-parse/sync')
const file=()=>path.join(app.getPath('userData'),'passwords.bin')
function origin(value){
 const url=URL.parse(value)
 if(url?.protocol==='https:'&&!url.username&&!url.password)return url.origin
}
async function read(){
 if(!await safeStorage.isAsyncEncryptionAvailable())throw Error('Encryption unavailable')
 try{return JSON.parse((await safeStorage.decryptStringAsync(await fs.readFile(file()))).result)}
 catch(e){if(e.code==='ENOENT')return [];throw e}
}
function rows(csv){
 const [head,...data]=parse(csv,{bom:true,skip_empty_lines:true,max_record_size:65536})
 const columns=head?.map(h=>h.trim().toLowerCase())||[]
 const [site,user,pass]=['url','username','password'].map(k=>columns.indexOf(k))
 if(Math.min(site,user,pass)<0)throw Error('Invalid Edge CSV')
 const result=[]
 for(const row of data){
  const address=origin(row[site])
  if(address&&row[pass]&&row[user].length<=512)result.push({origin:address,user:row[user],password:row[pass]})
 }
 return {result,skipped:data.length-result.length}
}
let busy=false
async function manage(win,op){
 if(busy)return 'Дождитесь завершения операции.'
 busy=true
 try{
  if(op==='clear'){
   const answer=await dialog.showMessageBox(win,{message:'Удалить все импортированные пароли из Tail?',detail:'Пароли в Edge сохранятся.',buttons:['Удалить','Отмена'],defaultId:1,cancelId:1})
   if(answer.response!==0)return 'Отменено.'
   await fs.rm(file(),{force:true})
   return 'Импортированные пароли удалены.'
  }
  if(op!=='import')return
  const {canceled,filePaths}=await dialog.showOpenDialog(win,{title:'Пароли из Microsoft Edge',properties:['openFile'],filters:[{name:'CSV',extensions:['csv']}]})
  if(canceled)return 'Импорт отменён.'
  if((await fs.stat(filePaths[0])).size>10485760)return 'Выберите файл меньше 10 МБ.'
  const {result,skipped}=rows(await fs.readFile(filePaths[0],'utf8'))
  if(!result.length)return 'Нет паролей для HTTPS-сайтов.'
  const previous=await read()
  const key=r=>JSON.stringify([r.origin,r.user])
  const entries=new Map(previous.map(r=>[key(r),r]))
  for(const entry of result)entries.set(key(entry),entry)
  const answer=await dialog.showMessageBox(win,{message:'Импортировать пароли в Tail?',detail:'Записей для HTTPS: '+result.length+'. Пропущено: '+skipped+'. Совпадающие записи будут обновлены.',buttons:['Импортировать','Отмена'],defaultId:1,cancelId:1})
  if(answer.response!==0)return 'Импорт отменён.'
  const encrypted=await safeStorage.encryptStringAsync(JSON.stringify([...entries.values()]))
  await fs.writeFile(file()+'.tmp',encrypted)
  await fs.rename(file()+'.tmp',file())
  return 'Сохранено в Tail: '+entries.size+'. Удалите незашифрованный CSV после проверки.'
 }catch{return 'Импорт или удаление не выполнены. Проверьте CSV из Edge и доступ к системному хранилищу.'}
 finally{busy=false}
}
async function choose(win,w,current){
 const info=message=>dialog.showMessageBox(win,{message,title:'Пароли Tail'})
 try{
  const site=w&&!w.isDestroyed()&&origin(w.getURL())
  if(!site)return info('Откройте страницу входа по HTTPS.')
  const frame=w.mainFrame
  const valid=()=>!win.isDestroyed()&&!w.isDestroyed()&&current()&&w.mainFrame===frame&&origin(w.getURL())===site
  const logins=(await read()).filter(r=>r.origin===site)
  if(!valid())return
  if(!logins.length)return info('Нет записей для '+site+'. Импорт доступен в настройках Tail.')
  Menu.buildFromTemplate([{label:site,enabled:false},{type:'separator'},...logins.map(entry=>({
   label:(entry.user||'Без логина').replaceAll('&','&&'),
   click:()=>{if(valid())frame.send('fill-login',entry)}
  }))]).popup({window:win})
 }catch{if(!win.isDestroyed())return info('Не удалось открыть хранилище паролей.')}
}
async function merge(records){
 if(busy)throw Error('Vault busy')
 busy=true
 try{
  const current=await read()
  const key=entry=>JSON.stringify([entry.origin,entry.user])
  const entries=new Map(current.map(entry=>[key(entry),entry]))
  for(const entry of records)if(!entries.has(key(entry)))entries.set(key(entry),entry)
  const encrypted=await safeStorage.encryptStringAsync(JSON.stringify([...entries.values()]))
  await fs.writeFile(file()+'.tmp',encrypted,{mode:0o600})
  await fs.rename(file()+'.tmp',file())
 }finally{busy=false}
}
module.exports={manage,choose,rows,read,merge}
