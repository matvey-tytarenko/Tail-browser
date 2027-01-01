const {app,safeStorage,shell,dialog}=require('electron')
const fs=require('node:fs/promises')
const path=require('node:path')
const crypto=require('node:crypto')
const {derive,clean,seal,unseal}=require('./sync-profile')
const google=require('./google-drive')
const passwords=require('./passwords')
const extensions=require('./extensions')
const file=()=>path.join(app.getPath('userData'),'drive-sync.bin')
let busy=false,sessionState
function sessionOnly(){
 return process.platform==='linux'&&['basic_text','unknown'].includes(safeStorage.getSelectedStorageBackend())
}
const fail=message=>{throw new SyncError(message)}
class SyncError extends Error{}
const fingerprint=profile=>crypto.createHash('sha256').update(JSON.stringify(profile)).digest('hex')
async function local(){
 if(sessionOnly())return sessionState
 try{
  const encrypted=await fs.readFile(file())
  return JSON.parse((await safeStorage.decryptStringAsync(encrypted)).result)
 }catch(e){if(e.code!=='ENOENT')throw e}
}
async function remember(state){
 if(sessionOnly()){sessionState=state;return}
 const encrypted=await safeStorage.encryptStringAsync(JSON.stringify(state))
 await fs.writeFile(file()+'.tmp',encrypted,{mode:0o600})
 await fs.rename(file()+'.tmp',file())
}
async function clientConfig(win){
 const id=process.env.TAIL_GOOGLE_CLIENT_ID
 if(id&&process.env.TAIL_GOOGLE_CLIENT_SECRET)return {client_id:id,client_secret:process.env.TAIL_GOOGLE_CLIENT_SECRET}
 const {filePaths}=await dialog.showOpenDialog(win,{title:'Выберите JSON OAuth-клиента Tail для ПК',defaultPath:path.join(app.getPath('downloads'),'tail-google.json'),properties:['openFile'],filters:[{name:'Google Desktop OAuth',extensions:['json']}]})
 if(!filePaths.length)fail('Для входа нужен OAuth-клиент Tail. Доступна локальная копия.')
 if((await fs.stat(filePaths[0])).size>65536)fail('Неверный формат клиента Google.')
 const text=await fs.readFile(filePaths[0],'utf8')
 const info=JSON.parse(text).installed
 if(!info?.client_id?.endsWith('.apps.googleusercontent.com')||!info.client_secret)fail('Нужен JSON OAuth-клиента типа Desktop app.')
 return {client_id:info.client_id,client_secret:info.client_secret}
}
async function snapshot(preferences,include){
 const profile={preferences,extensions:extensions.list().filter(e=>!e.builtin).map(({id,enabled})=>({id,enabled}))}
 if(include)profile.logins=await passwords.read()
 return clean(profile)
}
async function restore(win,blob,key,include){
 let profile
 try{profile=unseal(blob,key)}catch{fail('Неверная фраза восстановления или повреждённая копия. Данные не изменены.')}
 const imported=include?profile.logins||[]:[]
 const installed=new Set(extensions.list().map(e=>e.id))
 const missing=profile.extensions.filter(e=>!installed.has(e.id))
 const answer=await dialog.showMessageBox(win,{message:'Восстановить профиль Tail?',detail:'Настройки и быстрые ссылки из копии заменят соответствующие локальные значения. Новых расширений: '+missing.length+'. Паролей в копии для импорта: '+imported.length+'. Существующие пароли сохранятся. Подтверди права каждого нового расширения.',buttons:['Отмена','Восстановить'],cancelId:0,defaultId:0})
 if(answer.response!==1)fail('Восстановление отменено.')
 if(imported.length)await passwords.merge(imported)
 for(const item of missing){
  if(win.isDestroyed())fail('Окно закрыто.')
  await extensions.install(win,item.id,item.enabled)
 }
 const now=new Set(extensions.list().map(e=>e.id))
 const skipped=missing.filter(e=>!now.has(e.id)).length
 return {preferences:profile.preferences,skipped,excluded:!!profile.logins&&!include}
}
async function run(win,op,{phrase,preferences,include=false}={}){
 if(op==='disconnect'){
  sessionState=undefined
  await fs.rm(file(),{force:true})
  return {connected:false,message:'Синхронизация отключена. Копия осталась на Google Диске.'}
 }
 if(op==='status'){
  const state=await local()
  return {connected:!!state,include:state?.include,message:state?'Google Диск подключён. Последняя запись или загрузка: '+state.time:'Синхронизация отключена.'}
 }
 if(op==='export'||op==='import'||op==='connect'){
  if(typeof phrase!=='string'||phrase.length<12||phrase.length>512)fail('Введи отдельную фразу восстановления от 12 до 512 символов.')
 }
 if(op==='export'){
  const {filePath}=await dialog.showSaveDialog(win,{defaultPath:'Tail-profile.tailbackup',filters:[{name:'Tail',extensions:['tailbackup']}]})
  if(!filePath)fail('Сохранение отменено.')
  const salt=crypto.randomBytes(16).toString('base64')
  const key=await derive(phrase,salt)
  const data=seal(await snapshot(preferences,include),key,salt)
  await fs.writeFile(filePath,data,{mode:0o600})
  return {message:'Зашифрованная копия сохранена. Сохрани фразу отдельно.'}
 }
 if(op==='import'){
  const {filePaths}=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Tail',extensions:['tailbackup']}]})
  if(!filePaths.length)fail('Восстановление отменено.')
  if((await fs.stat(filePaths[0])).size>24000000)fail('Слишком большой файл.')
  const blob=JSON.parse(await fs.readFile(filePaths[0],'utf8'))
  return restore(win,blob,await derive(phrase,blob.salt),include)
 }
 if(!['connect','save','auto'].includes(op))fail('Неизвестная операция.')
 if(!sessionOnly()&&!await safeStorage.isAsyncEncryptionAvailable())
  fail('Для Google Диска необходимо защищённое системное хранилище ключей. Доступна локальная копия.')
 let state=await local()
 if(op==='connect'){
  if(state)fail('Сначала отключи синхронизацию.')
  const client=await clientConfig(win)
  const access=await google.authorize(client,url=>shell.openExternal(url))
  if(!access.refresh_token)fail('Google не предоставил длительный доступ.')
  const remote=await google.drive(client,access.refresh_token)
  const blob=remote.revision?await remote.read():null
  const salt=blob?blob.salt:crypto.randomBytes(16).toString('base64')
  const key=await derive(phrase,salt)
  state={client,refresh:access.refresh_token,include,salt,key:key.toString('base64'),revision:remote.revision,time:new Date().toLocaleString('ru')}
  if(blob){
   const result=await restore(win,blob,key,include)
   if(result.skipped||result.excluded)return {...result,connected:false}
   state.hash=fingerprint(await snapshot({...preferences,...result.preferences},include))
   await remember(state)
   return {...result,connected:true,include}
  }
  const answer=await dialog.showMessageBox(win,{message:'Создать зашифрованную копию на Google Диске?',detail:'Tail будет сохранять изменения автоматически каждые 5 минут, пока открыт.'+(include?' Включены пароли из хранилища Tail.':''),buttons:['Отмена','Включить'],cancelId:0,defaultId:0})
  if(answer.response!==1)fail('Отменено.')
 }
 if(!state)return {connected:false}
 const profile=await snapshot(preferences,state.include)
 const hash=fingerprint(profile)
 if(op==='auto'&&state.hash===hash)return {}
 const remote=await google.drive(state.client,state.refresh)
 if(remote.revision!==state.revision)fail('На Google Диске есть другая версия. Локальные изменения не отправлены. Сохрани файл и подключись заново для восстановления.')
 if(hash!==state.hash){
  state.revision=await remote.write(seal(profile,Buffer.from(state.key,'base64'),state.salt))
  state.hash=hash
  state.time=new Date().toLocaleString('ru')
  await remember(state)
 }
 return {connected:true,include:state.include,message:'Копия на Google Диске актуальна. '+state.time}
}
async function handle(win,op,data){
 if(busy)return op==='auto'?{}:{message:'Дождись завершения текущей операции.'}
 busy=true
 try{return {...await run(win,op,data),sessionOnly:sessionOnly()}}
 catch(error){return {message:error instanceof SyncError?error.message:'Операция не выполнена. Проверь файл, доступ к Google Диску и системному хранилищу.'}}
 finally{busy=false}
}
module.exports={handle}
