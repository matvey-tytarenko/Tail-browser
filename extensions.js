const {app,dialog,session}=require('electron')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {promisify}=require('node:util')
const {pipeline}=require('node:stream/promises')
const yauzl=require('yauzl')
const store='https://chromewebstore.google.com/'
const root=()=>path.join(app.getPath('userData'),'TailExtensions')
const api=()=>session.fromPartition('persist:tail').extensions
const valid=id=>/^[a-p]{32}$/.test(id)
function listing(url){
 const u=URL.parse(url)
 if(u?.origin===store.slice(0,-1))return u.pathname.match(/^\/detail\/(?:[^/]+\/)?([a-p]{32})\/?$/)?.[1]
}
// CRX3 protobuf fields used by SignedData and AsymmetricKeyProof.
function fields(b,key){
 let i=0
 function number(){
  let n=0
  for(let m=1;m<=2**28;m*=128){
   if(i>=b.length)throw Error('Invalid header')
   const v=b[i++]
   n+=(v&127)*m
   if(v<128)return n
  }
  throw Error('Invalid length')
 }
 const result=[]
 while(i<b.length){
  const tag=number()
  if(tag%8!==2)throw Error('Unknown field')
  const len=number()
  if(i+len>b.length)throw Error('Truncated header')
  if(tag===key*8+2)result.push(b.subarray(i,i+len))
  i+=len
 }
 return result
}
function verify(b,id){
 if(b.toString('ascii',0,4)!=='Cr24'||b.readUInt32LE(4)!==3)throw Error('Invalid CRX')
 const end=12+b.readUInt32LE(8)
 if(end>1048576||end>=b.length)throw Error('Invalid header')
 const header=b.subarray(12,end),zip=b.subarray(end)
 const [signed]=fields(header,10000)
 const len=Buffer.alloc(4)
 len.writeUInt32LE(signed.length)
 for(const proof of [...fields(header,2),...fields(header,3)]){
  const [key]=fields(proof,1)
  const hash=crypto.createHash('sha256').update(key).digest().subarray(0,16)
  const code=hash.toString('hex').replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)))
  if(code!==id||!hash.equals(fields(signed,1)[0]))continue
  const check=crypto.createVerify('sha256')
  check.update('CRX3 SignedData\0').update(len).update(signed).update(zip)
  if(check.verify({key,format:'der',type:'spki'},fields(proof,2)[0]))return {zip,key:key.toString('base64')}
 }
 throw Error('Invalid signature')
}
async function fetchPackage(id){
 if(!valid(id))throw Error('Invalid ID')
 const url=new URL('https://clients2.google.com/service/update2/crx')
 url.search=new URLSearchParams({response:'redirect',prodversion:process.versions.chrome,acceptformat:'crx3',x:'id='+id+'&installsource=ondemand&uc'})
 const res=await fetch(url,{signal:AbortSignal.timeout(90000)})
 if(res.status!==200||!/^https:\/\/[\w.-]+\.(google\.com|googleusercontent\.com)\//.test(res.url))throw Error('Store unavailable')
 const parts=[]
 let size=0
 for await(const part of res.body){
  if((size+=part.length)>64*1024*1024)throw Error('Too large')
  parts.push(part)
 }
 return verify(Buffer.concat(parts),id)
}
async function unpack({zip,key},dir){
 const archive=await promisify(yauzl.fromBuffer)(zip,{lazyEntries:true,strictFileNames:true})
 let total=0
 if(archive.entryCount>10000)throw Error('Too many files')
 await new Promise((resolve,reject)=>{
  archive.on('error',reject).on('end',resolve).on('entry',entry=>{
   async function extract(){
    const name=entry.fileName.replace(/\/$/,'')
    if(name.split('/').some(s=>!s||/[. ]$|[\\:\x00-\x1f]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)))throw Error('Invalid path')
    if(entry.fileName.endsWith('/')||name.startsWith('_metadata/'))return
    if((total+=entry.uncompressedSize)>192*1024*1024)throw Error('Too large')
    const file=path.join(dir,name)
    await fs.promises.mkdir(path.dirname(file),{recursive:true})
    const stream=await promisify(archive.openReadStream.bind(archive))(entry)
    await pipeline(stream,fs.createWriteStream(file,{flags:'wx'}))
   }
   extract().then(()=>archive.readEntry()).catch(reject)
  })
  archive.readEntry()
 })
 const file=path.join(dir,'manifest.json')
 const m=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
 if(m.manifest_version!==3||typeof m.name!=='string')throw Error('Requires MV3')
 m.key=key
 fs.writeFileSync(file,JSON.stringify(m))
 return m
}
const skipManifest=require('./skip/manifest.json')
const skipId=crypto.createHash('sha256').update(Buffer.from(skipManifest.key,'base64')).digest('hex').slice(0,32).replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)))
const folder=id=>path.join(root(),id===skipId?'builtin-skip':id)
function prepareSkip(){
 const source=path.join(__dirname,'skip')
 const target=folder(skipId)
 fs.mkdirSync(target,{recursive:true})
 for(const name of fs.readdirSync(source)){
  const file=path.join(target,name)
  const data=fs.readFileSync(path.join(source,name))
  if(!fs.existsSync(file)||!data.equals(fs.readFileSync(file)))fs.writeFileSync(file,data)
 }
}
const disabled=id=>folder(id)+'.off'
const ids=()=>[skipId,...fs.readdirSync(root()).filter(id=>valid(id)&&id!==skipId)]
async function load(id){
 const ext=await api().loadExtension(folder(id),{allowFileAccess:false})
 if(ext.id!==id){api().removeExtension(ext.id);throw Error('ID mismatch')}
}
async function init(){
 fs.mkdirSync(root(),{recursive:true})
 try{prepareSkip()}catch(e){console.warn('Skip Extension',e.message)}
 for(const id of ids())if(!fs.existsSync(disabled(id)))await load(id).catch(e=>console.warn(e.message))
}
function displayName(m,dir){
 const key=m.name.match(/^__MSG_(\w+)__$/)?.[1]
 if(!key)return m.name
 for(const lang of ['ru',m.default_locale,'en']){
  if(!/^[a-zA-Z_]+$/.test(lang))continue
  try{
   const messages=JSON.parse(fs.readFileSync(path.join(dir,'_locales',lang,'messages.json'),'utf8'))
   if(messages[key]?.message)return messages[key].message
  }catch{}
 }
 return m.name
}
let installing=false
async function install(win,id,enabled=true){
 if(installing||!valid(id))return
 if(fs.existsSync(folder(id)))return dialog.showMessageBox(win,{message:'Расширение уже установлено',detail:'Управление доступно в меню ☰ → Расширения.'})
 installing=true
 let dir
 try{
  dir=fs.mkdtempSync(path.join(root(),'pending-'))
  const m=await unpack(await fetchPackage(id),dir)
  const rights=[...new Set([...(m.permissions||[]),...(m.host_permissions||[]),...(m.content_scripts||[]).flatMap(c=>c.matches)])]
  const {response}=await dialog.showMessageBox(win,{message:'Установить расширение в Tail?',detail:[displayName(m,dir)+' · '+m.version,id,'Запрошенные права и сайты',rights.join(', ')||'Нет', 'Расширение может читать и менять данные на разрешённых сайтах. Совместимость с Chrome частичная.'].join('\n'),buttons:['Отмена','Установить'],cancelId:0})
  if(response!==1)return
  fs.renameSync(dir,folder(id))
  dir=null
  try{
   if(enabled)await load(id)
   else fs.writeFileSync(disabled(id),'')
  }catch(e){fs.rmSync(folder(id),{recursive:true});throw e}
  dialog.showMessageBox(win,{message:'Расширение установлено',detail:'Перезагрузите открытые страницы. Управление доступно в меню ☰ → Расширения.'})
 }catch(e){
  console.warn(e.message)
  if(!win.isDestroyed())dialog.showMessageBox(win,{message:'Не удалось установить расширение',detail:'Проверьте соединение и совместимость. Tail поддерживает часть расширений Manifest V3 до 64 МБ.'})
 }finally{
  installing=false
  if(dir)fs.rmSync(dir,{recursive:true,force:true})
 }
}

function list(){
 return ids().map(id=>{
  const ext=api().getExtension(id)
  let name=id
  try{name=displayName(JSON.parse(fs.readFileSync(path.join(folder(id),'manifest.json'))),folder(id))}catch{}
  return {id,builtin:id===skipId,name:ext?.name||name,enabled:!!ext,popup:!!ext?.manifest.action?.default_popup}
 })
}
function popupURL(id){
 if(!valid(id))return
 const file=api().getExtension(id)?.manifest.action?.default_popup
 if(!file)return
 const origin='chrome-extension://'+id+'/'
 const url=URL.parse(file,origin)
 if(url?.href.startsWith(origin))return url.href
}
async function manage(win,op,id){
 if(op==='list')return list()
 if(typeof id!=='string'||!valid(id)||!ids().includes(id))return list()
 const ext=api().getExtension(id)
 if(op==='disable'&&ext){
  fs.writeFileSync(disabled(id),'')
  api().removeExtension(id)
 }
 if(op==='enable'&&!ext){
  await load(id)
  fs.rmSync(disabled(id),{force:true})
 }
 if(op==='remove'&&id!==skipId&&dialog.showMessageBoxSync(win,{message:'Удалить расширение?',buttons:['Отмена','Удалить'],cancelId:0})===1){
  if(ext)api().removeExtension(id)
  fs.rmSync(folder(id),{recursive:true,force:true})
  fs.rmSync(disabled(id),{force:true})
 }
 return list()
}
module.exports={skipId,list,init,manage,popupURL,listing,install,fetchPackage,unpack,verify}
