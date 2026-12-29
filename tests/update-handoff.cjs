// Isolated copy of Electron plus a no-op installer. Never targets a registered app.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFileSync,spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tail-handoff-'))
const runtime=path.join(temp,'runtime')
const host=path.join(runtime,'Tail.exe')
fs.cpSync('node_modules/electron/dist',runtime,{recursive:true})
fs.renameSync(path.join(runtime,'electron.exe'),host)
fs.copyFileSync('dist/release125/win-unpacked/resources/TailUpdate.exe',path.join(runtime,'resources','TailUpdate.exe'))
fs.writeFileSync(path.join(runtime,'Uninstall Tail.exe'),'')
const appDir=path.join(runtime,'resources','app')
fs.mkdirSync(appDir,{recursive:true})
fs.writeFileSync(path.join(appDir,'package.json'),JSON.stringify({name:'tail-update-test',main:'index.js'}))
fs.writeFileSync(path.join(appDir,'index.js'),String.raw`
const {app,BrowserWindow}=require('electron')
const fs=require('fs'),p=require('path'),crypto=require('crypto')
const base=process.env.TAIL_TEST_DIR
app.setPath('userData',base)
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false})
 const api=require('electron')
 api.dialog.showMessageBox=async()=>({response:0})
 const upgrade=require(process.env.TAIL_TEST_UPGRADE)
 const tab={pending:'https://example.org/'}
 if(process.argv.includes('--updated')){
  const restored=await upgrade.restore()
  fs.writeFileSync(p.join(base,'restarted'),restored?.pages[0]?.url||'missing')
  setTimeout(()=>app.quit(),3500)
  return
 }
 const dir=p.join(base,'update-cache','Tail-update-test')
 const installer=p.join(dir,'Tail-Setup-x64.exe')
 const hash=crypto.createHash('sha256').update(fs.readFileSync(installer)).digest('hex')
 const version=process.versions.electron.split('.').slice(0,3).join('.')
 try{
  const asset={name:'Tail-Setup-x64.exe',size:fs.statSync(installer).size,digest:'sha256:'+hash}
  global.fetch=async url=>url.startsWith('https://api.')?{ok:true,json:async()=>({tag_name:'v'+version,assets:[asset]})}:{ok:true,url,body:fs.createReadStream(installer)}
  const error=await upgrade.install(version,win,[tab],()=>tab)
  if(error)throw Error(error)
 }catch(e){fs.writeFileSync(p.join(base,'error'),e.message);app.exit(1)}
})
`)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function test(code){
 const base=path.join(temp,String(code)),dir=path.join(base,'update-cache','Tail-update-test')
 fs.mkdirSync(dir,{recursive:true})
 const cs=path.join(base,'fixture.cs')
 fs.writeFileSync(cs,'using System.IO;class Fixture {static int Main(string[] args){File.WriteAllText(@"'+path.join(base,'installed')+'",string.Join(" ",args));return '+code+';}}')
 execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/out:'+path.join(dir,'Tail-Setup-x64.exe'),cs],{windowsHide:true})
 const child=spawn(host,[],{cwd:base,windowsHide:true,stdio:'ignore',env:{...process.env,TAIL_TEST_DIR:base,TAIL_TEST_UPGRADE:path.resolve('upgrade.js')}})
 const log=path.join(base,'update.log')
 for(let n=0;n<160;n++){
  if(fs.existsSync(path.join(base,'error')))throw Error(fs.readFileSync(path.join(base,'error'),'utf8'))
  if(fs.existsSync(log)&&fs.readFileSync(log,'utf8').includes('restarted'))break
  await wait(250)
 }
 assert.equal(child.exitCode,0)
 console.log(fs.readFileSync(log,'utf8'))
 assert.equal(fs.readFileSync(path.join(base,'installed'),'utf8'),'/S /currentuser --updated')
 assert.equal(fs.readFileSync(path.join(base,'restarted'),'utf8'),'https://example.org/')
 assert.equal(fs.readFileSync(log,'utf8').includes('update failed'),code!==0)
 await wait(1700)
}
test(0).then(()=>test(7)).then(()=>{fs.rmSync(temp,{recursive:true,force:true,maxRetries:4});console.log('Update handoff OK')}).catch(e=>{console.error(temp,e);process.exitCode=1})
