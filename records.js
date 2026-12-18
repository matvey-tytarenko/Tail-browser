const {app,shell,dialog}=require('electron')
const fs=require('fs'),path=require('path')
const {randomUUID}=require('crypto')
const safety=require('./download-safety')
const lists=new Map(),running=new Map()
function filename(type){return path.join(app.getPath('userData'),type+'.json')}
function list(type){
 if(!lists.has(type)){
  let rows=[]
  try{rows=JSON.parse(fs.readFileSync(filename(type),'utf8'))}catch{}
  lists.set(type,Array.isArray(rows)?rows:[])
 }
 return lists.get(type)
}
let timer
function flush(){
 clearTimeout(timer)
 for(const [type,rows] of lists){
  try{fs.writeFileSync(filename(type),JSON.stringify(rows))}catch(e){console.error(e.message)}
 }
}
app.on('will-quit',()=>{if(app.hasSingleInstanceLock())flush()})
function save(type,row){
 const rows=list(type)
 rows.unshift(row)
 rows.splice(500)
 clearTimeout(timer);timer=setTimeout(flush,500)
}
function visit(w){
 const url=w.getURL()
 if(!/^https?:\/\//i.test(url)||url.length>8192)return
 const u=new URL(url)
 u.username='';u.password=''
 const rows=list('history')
 if(rows[0]?.url===u.href)rows.shift()
 save('history',{title:w.getTitle().slice(0,200)||u.hostname,url:u.href,time:Date.now()})
}
function download(item,notify=()=>{},risk=''){
 item.setSaveDialogOptions({title:'Сохранить файл'})
 const row={id:randomUUID(),title:item.getFilename(),time:Date.now(),state:'Ожидание',risk}
 running.set(row.id,row)
 function report(done=false){
  notify({id:row.id,title:row.title,state:row.state,risk:row.risk,done})
 }
 item.on('updated',(_,state)=>{
  const size=item.getTotalBytes()
  row.state=item.isPaused()?'Пауза':state==='interrupted'?'Ожидание':
   size>0?Math.min(99,Math.floor(100*item.getReceivedBytes()/size))+' %':'Загрузка…'
  report()
 })
 item.once('done',async(_,state)=>{
  row.state=state==='completed'?'Загружено':state==='cancelled'?'Отменено':'Прервано'
  if(state==='completed'){
   row.path=item.getSavePath()
   row.title=path.basename(row.path)
   row.risk=safety.reason(row.title)||risk
   if(!row.risk){
    row.state='Проверка…'
    try{row.risk=await safety.signature(row.path)}
    catch{row.risk='Не удалось проверить тип файла.'}
    row.state='Загружено'
   }
  }
  running.delete(row.id)
  save('downloads',row)
  report(true)
 })
}
async function handle(type,action,id,win){
 if(!['history','downloads'].includes(type))return []
 const rows=list(type)
 if(action==='clear'){rows.length=0;flush()}
 if(type==='history')return rows
 if(['open','show','trash'].includes(action)){
  const row=rows.find(r=>r.id===id)
  const missing='Файл перемещён или удалён.'
  if(!row?.path||!path.isAbsolute(row.path))return missing
  try{
   const file=row.path
   const stat=await fs.promises.lstat(file)
   if(!stat.isFile())return missing
   if(action==='open'){
    const risk=safety.reason(path.basename(file))||row.risk||await safety.signature(file)
    if(risk){
     const result=await dialog.showMessageBox(win,safety.warning(path.basename(file),risk,'Всё равно открыть'))
     if(result.response!==1||!rows.includes(row))return null
    }
    const now=await fs.promises.lstat(file)
    if(!now.isFile()||stat.ino!==now.ino||stat.mtimeMs!==now.mtimeMs||stat.size!==now.size)return 'Файл изменился. Открытие отменено.'
    return await shell.openPath(file)?'Не удалось открыть файл. Проверьте приложение для этого типа файлов.':null
   }
   if(action==='show'){shell.showItemInFolder(file);return null}
   const {response}=await dialog.showMessageBox(win,{
    type:'question',title:'Загрузки Tail',message:'Переместить файл в корзину Windows?',
    detail:file,buttons:['В корзину','Отмена'],defaultId:1,cancelId:1,noLink:true
   })
   if(response!==0||!rows.includes(row))return null
   const now=await fs.promises.lstat(file)
   if(!now.isFile()||stat.ino!==now.ino||stat.mtimeMs!==now.mtimeMs)return 'Файл изменился. Удаление отменено.'
   await shell.trashItem(file)
   const index=rows.indexOf(row)
   if(index!==-1){rows.splice(index,1);flush()}
   return null
  }catch(e){
   if(e.code==='ENOENT')return missing
   return action==='trash'?'Не удалось переместить файл в корзину.':'Не удалось получить доступ к файлу.'
  }
 }
 return [...running.values(),...rows].map(({path,...row})=>({...row,risk:row.risk||(path?safety.reason(row.title):''),available:!!path&&row.state!=='Проверка…'}))
}
module.exports={visit,download,handle,downloading:()=>running.size>0}
