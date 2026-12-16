const {app}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const file=()=>path.join(app.getPath('userData'),'shield.json')
const domains=new Set(['doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com','adnxs.com','adform.net','adsrvr.org','amazon-adsystem.com','taboola.com','outbrain.com','criteo.com','criteo.net','rubiconproject.com','pubmatic.com','adsystem.com','popads.net','popcash.net','propellerads.com','exoclick.com','mgid.com','ads.yahoo.com','an.yandex.ru','yandexadexchange.net','adriver.ru','adfox.ru','ads.betweendigital.com','ad.mail.ru','adserver.adtech.de'])
let enabled=true
const exceptions=new Set(),counts=new WeakMap()
function host(url){
 const u=URL.parse(url)
 return u&&['https:','http:'].includes(u.protocol)?u.hostname.replace(/\.$/,''):''
}
function blocked(domain){
 while(domain.includes('.')){
  if(domains.has(domain))return true
  domain=domain.slice(domain.indexOf('.')+1)
 }
 return false
}
function setup(s){
 for(const line of fs.readFileSync(path.join(__dirname,'adaway.txt'),'utf8').split('\n')){
  const name=line.match(/^127\.0\.0\.1\s+([a-z0-9._-]+)\s*$/i)?.[1]
  if(name&&name.includes('.'))domains.add(name.toLowerCase())
 }
 try{
  const prefs=JSON.parse(fs.readFileSync(file(),'utf8'))
  enabled=prefs.enabled!==false
  for(const name of prefs.exceptions)exceptions.add(name)
 }catch{}
 s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,done)=>{
  const w=d.webContents
  if(!w||w.isDestroyed())return done({})
  if(d.resourceType==='mainFrame'){counts.delete(w);return done({})}
  if(!enabled)return done({})
  const source=host(w.getURL()||d.referrer)
  if(!source||exceptions.has(source))return done({})
  const dest=host(d.url)
  if(source!==dest&&blocked(dest)){
   counts.set(w,(counts.get(w)||0)+1)
   return done({cancel:true})
  }
  done({})
 })
}
function cosmetic(w){
 const site=host(w.getURL())
 if(enabled&&site&&!exceptions.has(site)){
  w.insertCSS('ins.adsbygoogle,[id^="div-gpt-ad-"],[data-ad-client^="ca-pub-"],iframe[src*="doubleclick.net/"],.ad-banner,.ad-slot,.advertisement,.adsbox{display:none!important}').catch(()=>{})
 }
}
function settings(w,op,name){
 const site=w?host(w.getURL()):''
 if(op==='global'||(op==='site'&&site&&name===site)){
  if(op==='global')enabled=!enabled
  else if(exceptions.has(site))exceptions.delete(site)
  else exceptions.add(site)
  fs.writeFileSync(file(),JSON.stringify({enabled,exceptions:[...exceptions]}))
 }
 return {enabled,site,allowed:exceptions.has(site),count:counts.get(w)||0,rules:domains.size}
}
module.exports={setup,settings,cosmetic}
