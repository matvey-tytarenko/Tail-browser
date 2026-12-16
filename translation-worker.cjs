// Adapt Bergamot's Web Worker to Node's worker_threads and local files only.
const {parentPort,workerData}=require('node:worker_threads')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const dir=path.join(__dirname,'node_modules/@browsermt/bergamot-translator/worker')
const pair=workerData.from+workerData.to
const binary=name=>new Uint8Array(readFileSync(path.join(__dirname,'models',name))).buffer
global.self=global
global.location=pathToFileURL(path.join(dir,'translator-worker.js'))
global.fetch=()=>new Response(readFileSync(path.join(dir,'bergamot-translator-worker.wasm')),{headers:{'Content-Type':'application/wasm'}})
global.importScripts=()=>require('node:vm').runInThisContext(readFileSync(path.join(dir,'bergamot-translator-worker.js'),'utf8'))
let dispatch,resolve,reject
global.addEventListener=(_,fn)=>{dispatch=fn}
global.postMessage=({result,error})=>error?reject(Error(error.message)):resolve(result)
function call(name,...args){
 return new Promise((ok,fail)=>{
  resolve=ok;reject=fail
  dispatch({data:{id:1,name,args}})
 })
}
async function start(){
 await import(pathToFileURL(path.join(dir,'translator-worker.js')))
 await call('initialize',{cacheSize:0})
 await call('loadTranslationModel',workerData,{
  model:binary('model.'+pair+'.intgemm.alphas.bin'),
  shortlist:binary('lex.50.50.'+pair+'.s2t.bin'),
  vocabs:[binary('vocab.'+pair+'.spm')],config:{}
 })
 parentPort.on('message',async lines=>{
  const result=await call('translate',{models:[workerData],texts:lines.map(text=>({text,html:false,qualityScores:false}))})
  parentPort.postMessage(result.map(r=>r.target.text))
 })
}
start().catch(e=>{throw e})
