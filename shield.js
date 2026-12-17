const {app}=require('electron')
const {FiltersEngine,Request}=require('@ghostery/adblocker')
const fs=require('node:fs'),path=require('node:path')
const file=()=>path.join(app.getPath('userData'),'shield.json')
const domains=new Set(['doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com','adnxs.com','adform.net','adsrvr.org','amazon-adsystem.com','taboola.com','outbrain.com','criteo.com','criteo.net','rubiconproject.com','pubmatic.com','adsystem.com','popads.net','popcash.net','propellerads.com','exoclick.com','mgid.com','ads.yahoo.com','an.yandex.ru','yandexadexchange.net','adriver.ru','adfox.ru','ads.betweendigital.com','ad.mail.ru','adserver.adtech.de'])
let enabled=true
const exceptions=new Set(),counts=new WeakMap()
function host(url){
 const u=URL.parse(url)
 return u&&['https:','http:'].includes(u.protocol)?u.hostname.replace(/\.$/,''):''
}
function blocked(domain,list=domains){
 while(domain.includes('.')){
  if(list.has(domain))return true
  domain=domain.slice(domain.indexOf('.')+1)
 }
 return false
}
let engine,ruleCount=0
const classes=[],ids=[],popupDomains=new Set()
function loadRules(){
 if(engine)return
 const text=['easylist.txt','ruadlist.txt'].map(name=>fs.readFileSync(path.join(__dirname,name),'utf8')).join('\n')
 for(const [,name] of text.matchAll(/^\|\|([a-z0-9.-]+)\^\$popup\r?$/gmi))popupDomains.add(name.toLowerCase())
 engine=FiltersEngine.parse(text,{loadExtendedSelectors:false})
 // Supply generic selector keys once so CSS also covers dynamically inserted ads.
 for(const [,prefix,name] of text.matchAll(/^##([.#])([\w-]+)/gm)){
  if(prefix==='.')classes.push(name)
  else ids.push(name)
 }
 const filters=engine.getFilters()
 ruleCount=filters.networkFilters.length+filters.cosmeticFilters.length
 for(const line of fs.readFileSync(path.join(__dirname,'adaway.txt'),'utf8').split('\n')){
  const name=line.match(/^(?:127\.0\.0\.1|0\.0\.0\.0)\s+([a-z0-9._-]+)\s*(?:#.*)?$/i)?.[1]
  if(name&&name.includes('.'))domains.add(name.toLowerCase())
 }
 try{
  const prefs=JSON.parse(fs.readFileSync(file(),'utf8'))
  enabled=prefs.enabled!==false
  for(const name of prefs.exceptions)exceptions.add(name)
 }catch{}
}
// Match only ad endpoints, never a document or a movie URL with an ad URL in its query.
function videoAd(url,type){
 const pathname=URL.parse(url)?.pathname||''
 if(['xhr','fetch','xmlhttprequest','media','other'].includes(type)&&
    /\/(?:vast|vmap)(?:[._-]\d+)?(?:\.(?:xml|php|json))?\/?$/i.test(pathname))return true
 return ['xhr','media','other'].includes(type)&&
  /\/(?:pre|mid|post)[_-]?roll(?:[._-]\d+)?\.(?:mp4|webm|m3u8|xml)$/i.test(pathname)
}
function shouldBlock(w,url,type,referrer,frameUrl){
 if(!enabled||!engine)return false
 const dest=host(url)
 if(!dest)return false
 const page=w&&!w.isDestroyed()?w.getURL():''
 const sourceUrl=host(page)?page:referrer||''
 const source=host(sourceUrl)
 if(!source||exceptions.has(source))return false
 const decision=engine.match(Request.fromRawDetails({url,sourceUrl:host(frameUrl)?frameUrl:sourceUrl,type}))
 if(decision.exception)return false
 if(!decision.match&&!videoAd(url,type)&&!(dest!==source&&blocked(dest)))return false
 if(w&&!w.isDestroyed())counts.set(w,(counts.get(w)||0)+1)
 return true
}
function setup(s){
 loadRules()
 s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,done)=>{
  const w=d.webContents
  if(d.resourceType==='mainFrame'){
   if(w)counts.delete(w)
   return done({})
  }
  let cancel=false
  try{cancel=shouldBlock(w,d.url,d.resourceType,d.referrer,d.frame?.url)}catch{}
  done({cancel})
 })
}
function popup(w,url){
 const source=host(w.getURL()),dest=host(url)
 if(!enabled||!source||source===dest||exceptions.has(source)||(!blocked(dest)&&!blocked(dest,popupDomains)))return false
 counts.set(w,(counts.get(w)||0)+1)
 return true
}
function cosmetic(w){
 if(!enabled||!engine||w.isDestroyed())return
 const url=w.getURL(),site=host(url)
 if(!site||exceptions.has(site))return
 const fallback='ins.adsbygoogle,[id^="div-gpt-ad-"],[data-ad-client^="ca-pub-"],iframe[src*="doubleclick.net/"],.ad-banner,.ad-slot,.advertisement,.adsbox,.ad-container{display:none!important}'
 let css=fallback
 try{
  const {hostname,domain}=Request.fromRawDetails({url,type:'mainFrame'})
  if(domain)css=engine.getCosmeticsFilters({
   url,hostname,domain,classes,ids,getBaseRules:true,getInjectionRules:false,getExtendedRules:false
  }).styles
 }catch{ /* Keep the basic selectors if a filter fails. */ }
 if(css)w.insertCSS(css,{cssOrigin:'user'}).catch(()=>{})
}
function settings(w,op,name){
 const site=w?host(w.getURL()):''
 if(op==='global'||(op==='site'&&site&&name===site)){
  if(op==='global')enabled=!enabled
  else if(exceptions.has(site))exceptions.delete(site)
  else exceptions.add(site)
  fs.writeFileSync(file(),JSON.stringify({enabled,exceptions:[...exceptions]}))
 }
 return {enabled,site,allowed:exceptions.has(site),count:counts.get(w)||0,rules:domains.size+ruleCount}
}
module.exports={setup,settings,cosmetic,popup}
