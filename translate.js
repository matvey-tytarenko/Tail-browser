const {Worker}=require('node:worker_threads')
const path=require('node:path')
const jobs=new WeakMap()
function translateDOM(action,values){
 const state=globalThis.tailTranslation
 if(action==='restore'||action==='collect'){
  for(const {node,original,translated} of state||[]){
   if(node.isConnected&&node.data===translated)node.data=original
  }
  delete globalThis.tailTranslation
  if(action==='restore')return
 }
 if(action==='apply'){
  if(!state)return 0
  let count=0
  for(const [index,text] of values){
   const item=state[index]
   if(!item||!item.node.isConnected||item.node.data!==item.original||!text)continue
   item.translated=item.original.replace(/\S[\s\S]*\S|\S/,()=>text)
   item.node.data=item.translated
   count++
  }
  return count
 }
 if(action==='status')return !!state?.length
 const entries=globalThis.tailTranslation=[]
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 const script=values==='ru'?/[a-zA-Z]/:/[а-яё]/i
 let total=0,limited=false
 while(walker.nextNode()){
  const node=walker.currentNode,el=node.parentElement,text=node.data.trim()
  if(!text||!script.test(text)||!el||el.isContentEditable||el.closest('input,textarea,select,script,style,pre,code,noscript,svg,[hidden],[translate=no],.notranslate,[aria-hidden=true],[role=textbox]'))continue
  if(!el.getClientRects().length||getComputedStyle(el).visibility!=='visible')continue
  if(text.length>5000){limited=true;continue}
  if(entries.length>=900||total+text.length>40000){limited=true;break}
  entries.push({node,original:node.data})
  total+=text.length
 }
 return {lines:entries.map(x=>x.original.trim()),limited}
}
const dom=(w,op,args)=>w.executeJavaScriptInIsolatedWorld(1002,[{code:'('+translateDOM.toString()+')('+JSON.stringify(op)+','+JSON.stringify(args??null)+')'}])
function cancel(w){jobs.get(w)?.abort()}
async function run(w,op,to,text,progress){
 if(!w||w.isDestroyed())return
 if(op==='status')return dom(w,op)
 cancel(w)
 if(op==='restore')return dom(w,'restore')
 if(!['page','text'].includes(op)||!['ru','en'].includes(to))return
 const job=new AbortController()
 jobs.set(w,job)
 const stop=()=>job.abort()
 w.once('did-start-loading',stop)
 w.once('destroyed',stop)
 let worker,timer
 try{
  const page=op==='page'
  const {lines,limited}=page?await dom(w,'collect',to):{lines:[String(text).trim().slice(0,5000)]}
  if(!lines.length||!lines[0])return {error:'Нет текста на исходном языке.'}
  job.signal.throwIfAborted()
  const file=path.join(__dirname,'translation-worker.cjs').replace(/([\\/])app\.asar([\\/])/,'$1app.asar.unpacked$2')
  worker=new Worker(file,{workerData:{from:to==='ru'?'en':'ru',to}})
  let failure
  worker.on('error',err=>{failure=err;stop()})
  worker.on('exit',()=>stop())
  const unique=[...new Set(lines)],cache=new Map()
  for(let i=0;i<unique.length;i+=12){
   job.signal.throwIfAborted()
   const batch=unique.slice(i,i+12)
   const result=await new Promise((resolve,reject)=>{
    const abort=()=>reject(failure||Error('Перевод остановлен'))
    job.signal.addEventListener('abort',abort,{once:true})
    timer=setTimeout(stop,60000)
    worker.once('message',data=>{
     clearTimeout(timer)
     job.signal.removeEventListener('abort',abort)
     resolve(data)
    })
    worker.postMessage(batch)
   })
   if(!page)return {text:result[0]}
   batch.forEach((s,j)=>cache.set(s,result[j]))
   progress(Math.round(100*cache.size/unique.length))
  }
  job.signal.throwIfAborted()
  const count=await dom(w,'apply',lines.map((s,i)=>[i,cache.get(s)]))
  return {count,limited}
 }catch(e){
  if(jobs.get(w)===job&&op==='page'&&!w.isDestroyed())await dom(w,'restore').catch(()=>{})
  if(!job.signal.aborted)console.warn(e.message)
  return {error:job.signal.aborted?'Перевод остановлен':'Не удалось перевести текст.'}
 }finally{
  clearTimeout(timer)
  worker?.terminate()
  w.removeListener('did-start-loading',stop)
  w.removeListener('destroyed',stop)
  if(jobs.get(w)===job)jobs.delete(w)
 }
}
module.exports={run,cancel}
