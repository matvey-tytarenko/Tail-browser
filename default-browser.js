const {app,shell}=require('electron')
const path=require('node:path')
const {promisify}=require('node:util')
const exec=promisify(require('node:child_process').execFile)
const reg=path.join(process.env.SystemRoot||'C:\\Windows','System32','reg.exe')
const root='HKCU\\Software\\'
const client='Software\\Clients\\StartMenuInternet\\Tail'
const prog='Tail.BrowserHTML'
function registration(executable,project){
 const base='"'+executable+'"'+(project?' "'+project+'"':'')
 const icon='"'+executable+'",0'
 const browser='HKCU\\'+client
 const cap=browser+'\\Capabilities'
 const cls=root+'Classes\\'+prog
 return [
  [cls,'','Tail HTML Document'],[cls,'URL Protocol',''],
  [cls+'\\DefaultIcon','',icon],[cls+'\\shell\\open\\command','',base+' -- "%1"'],
  [browser,'','Tail'],[browser+'\\DefaultIcon','',icon],
  [browser+'\\shell\\open\\command','',base],
  [cap,'ApplicationName','Tail'],[cap,'ApplicationIcon',icon],
  [cap,'ApplicationDescription','Tail Browser'],
  ...['http','https'].map(p=>[cap+'\\URLAssociations',p,prog]),
  ...['.htm','.html'].map(p=>[cap+'\\FileAssociations',p,prog]),
  [root+'RegisteredApplications','Tail',client+'\\Capabilities']
 ]
}
async function status(){
 if(process.platform==='darwin')return ['http','https'].every(p=>app.isDefaultProtocolClient(p))?'default':'other'
 if(process.platform==='linux'){
  try{
   const {stdout}=await exec('xdg-settings',['get','default-web-browser'],{timeout:5000})
   return stdout.trim()==='tail-browser-local.desktop'?'default':'other'
  }catch{return 'unknown'}
 }
 if(process.platform!=='win32')return 'unsupported'
 try{
  const handlers=await Promise.all(['http://example.org/','https://example.org/'].map(p=>app.getApplicationInfoForProtocol(p)))
  const same=handlers.every(h=>h.path&&path.resolve(h.path).toLowerCase()===process.execPath.toLowerCase())
  if(!same)return 'other'
  if(!app.isPackaged){
   const {stdout}=await exec(reg,['query',root+'Classes\\'+prog+'\\shell\\open\\command','/ve'],{windowsHide:true})
   if(!stdout.toLowerCase().includes(app.getAppPath().toLowerCase()))return 'unknown'
  }
  return 'default'
 }catch{return 'unknown'}
}
async function openSettings(){
 if(process.platform==='darwin')return app.setAsDefaultProtocolClient('http')?'opened':'error'
 if(process.platform==='linux'){
  try{
   const desktop=require('./linux-desktop').register()
   await exec('xdg-settings',['set','default-web-browser',desktop],{timeout:15000})
   return await status()
  }catch{return 'error'}
 }
 if(process.platform!=='win32')return 'unsupported'
 try{
  for(const [key,name,data] of registration(process.execPath,app.isPackaged?null:app.getAppPath())){
   await exec(reg,['add',key,...(name?['/v',name]:['/ve']),'/t','REG_SZ','/d',data,'/f'],{windowsHide:true})
  }
  await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Tail')
  return 'opened'
 }catch{return 'error'}
}
module.exports={openSettings,status,registration}
