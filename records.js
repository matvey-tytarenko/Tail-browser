const {app,shell}=require('electron')
const fs=require('fs'),path=require('path')
const {randomUUID}=require('crypto')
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
function download(item,notify=()=>{}){
 item.setSaveDialogOptions({title:'Сохранить файл'})
 const row={id:randomUUID(),title:item.getFilename(),time:Date.now(),state:'Ожидание'}
 running.set(row.id,row)
 function report(done=false){
  notify({id:row.id,title:row.title,state:row.state,done})
 }
 item.on('updated',(_,state)=>{
  const size=item.getTotalBytes()
  row.state=item.isPaused()?'Пауза':state==='interrupted'?'Ожидание':
   size>0?Math.min(99,Math.floor(100*item.getReceivedBytes()/size))+' %':'Загрузка…'
  report()
 })
 item.once('done',(_,state)=>{
  running.delete(row.id)
  row.state=state==='completed'?'Загружено':state==='cancelled'?'Отменено':'Прервано'
  if(state==='completed'){
   row.path=item.getSavePath()
   row.title=path.basename(row.path)
  }
  save('downloads',row)
  report(true)
 })
}
function handle(type,action,id){
 if(!['history','downloads'].includes(type))return []
 const rows=list(type)
 if(action==='clear'){rows.length=0;flush()}
 if(type==='history')return rows
 if(action==='show'){
  const row=rows.find(r=>r.id===id)
  if(row?.path&&fs.existsSync(row.path))shell.showItemInFolder(row.path)
  else return false
 }
 return [...running.values(),...rows].map(({path,...row})=>({...row,available:!!path}))
}
module.exports={visit,download,handle,downloading:()=>running.size>0}
