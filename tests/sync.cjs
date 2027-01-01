const assert=require('node:assert/strict')
const {app,dialog}=require('electron')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const dir=require('node:fs').mkdtempSync(path.join(os.tmpdir(),'tail-sync-'))
app.setPath('userData',dir)
const root=require('./app-root.cjs')
const vault=require(path.join(root,'passwords'))
const google=require(path.join(root,'google-drive'))
const extensions=require(path.join(root,'extensions'))
const {handle}=require(path.join(root,'profile-sync'))
const {clean,derive,unseal}=require(path.join(root,'sync-profile'))
const filename=path.join(dir,'profile.tailbackup')
const sample={origin:'https://example.test',user:'test',password:'fake-password-123'}
const phrase='test recovery phrase'
const preferences={mode:'anime',links:'[["Demo","https://example.test"]]',cookies:'dummy-private'}
const id='a'.repeat(32)
let entries=[{id,enabled:true}],remoteData,version=''
extensions.list=()=>entries
extensions.install=async(_,id)=>entries.push({id,enabled:true})
dialog.showMessageBox=async()=>({response:1})
dialog.showSaveDialog=async()=>({filePath:filename})
dialog.showOpenDialog=async()=>({filePaths:[filename]})
process.env.TAIL_GOOGLE_CLIENT_ID='mock.apps.googleusercontent.com'
process.env.TAIL_GOOGLE_CLIENT_SECRET='fixture'
google.authorize=async()=>({refresh_token:'mock-token'})
google.drive=async()=>({revision:version,read:async()=>JSON.parse(remoteData),write:async data=>{remoteData=data;return version=String(Number(version)+1)}})
app.whenReady().then(async()=>{
 await vault.merge([sample])
 const data={phrase,preferences,include:true}
 assert.match((await handle({isDestroyed:()=>false},'export',data)).message,/сохранена/)
 const text=await fs.readFile(filename,'utf8')
 for(const field of [phrase,sample.password,sample.origin,id])assert(!text.includes(field))
 const blob=JSON.parse(text),key=await derive(phrase,blob.salt)
 const decoded=unseal(blob,key)
 assert(!decoded.preferences.cookies)
 assert.deepEqual(decoded.logins,[sample])
 assert.throws(()=>unseal({...blob,data:'AA=='},key))
 assert.throws(()=>clean({extensions:[{id:'../bad',enabled:true}]}))
 await fs.unlink(path.join(dir,'passwords.bin'))
 entries=[]
 assert.match((await handle({isDestroyed:()=>false},'import',{...data,phrase:'wrong passphrase'})).message,/Неверная/)
 assert.deepEqual(await vault.read(),[])
 assert.equal((await handle({isDestroyed:()=>false},'import',data)).skipped,0)
 assert.deepEqual(await vault.read(),[sample])
 assert.equal(entries[0].id,id)
 const connected=await handle({isDestroyed:()=>false},'connect',data)
 assert(connected.connected,connected.message)
 assert(!remoteData.includes(sample.password))
 await handle({isDestroyed:()=>false},'auto',data)
 assert.equal(version,'1')
 await handle({isDestroyed:()=>false},'auto',{preferences:{mode:'game'}})
 assert.equal(version,'2')
 await handle({isDestroyed:()=>false},'disconnect')
 entries=[]
 const restored=await handle({isDestroyed:()=>false},'connect',data)
 assert.equal(restored.preferences.mode,'game')
 assert.equal(entries[0].id,id)
 version='3'
 assert.match((await handle({isDestroyed:()=>false},'auto',data)).message,/другая версия/)
 assert.equal(version,'3')
 console.log('Encrypted file, tamper rejection, password merge, mock Drive backup, restore and conflicts OK')
 app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)})
