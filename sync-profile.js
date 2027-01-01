const crypto=require('node:crypto')
const {promisify}=require('node:util')
const scrypt=promisify(crypto.scrypt)
const settings=['links','mode','engine','timer','motion','light','style-game','style-anime']
function clean(input){
 if(!input||!Array.isArray(input.extensions)||input.extensions.length>500)throw Error('Invalid extensions')
 const extensions=input.extensions.map(({id,enabled})=>{
  if(!/^[a-p]{32}$/.test(id)||typeof enabled!=='boolean')throw Error('Invalid extension')
  return {id,enabled}
 })
 const preferences={}
 for(const key of settings){
  const value=input.preferences?.[key]
  if(typeof value!=='string')continue
  if(key==='links'){
   const links=JSON.parse(value)
   if(!Array.isArray(links)||!links.every(pair=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&typeof pair[1]==='string'&&['http:','https:'].includes(URL.parse(pair[1])?.protocol)))throw Error('Invalid links')
  }
  if(key==='mode'&&!['anime','game'].includes(value))continue
  if(key.startsWith('style-')){
   const style=JSON.parse(value)
   if(!style||Array.isArray(style)||typeof style!=='object')throw Error('Invalid style')
  }
  preferences[key]=value
 }
 const result={preferences,extensions}
 if(input.logins!==undefined){
  if(!Array.isArray(input.logins))throw Error('Invalid records')
  result.logins=input.logins.map(({origin,user,password})=>{
   const url=URL.parse(origin)
   if(url?.protocol!=='https:'||url.origin!==origin||typeof user!=='string'||typeof password!=='string'||!password)throw Error('Invalid record')
   return {origin,user,password}
  })
 }
 return result
}
async function derive(phrase,salt){
 if(typeof phrase!=='string'||phrase.length<12||phrase.length>512||Buffer.from(salt,'base64').length!==16)throw Error('Invalid key')
 return scrypt(phrase,Buffer.from(salt,'base64'),32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
}
function seal(profile,key,salt){
 const iv=crypto.randomBytes(12)
 const cipher=crypto.createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from('Tail profile v1'))
 const data=Buffer.concat([cipher.update(JSON.stringify(clean(profile))),cipher.final()])
 if(data.length>17000000)throw Error('Backup too large')
 return JSON.stringify({v:1,salt,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')})
}
function unseal(blob,key){
 const tag=Buffer.from(blob.tag,'base64'),iv=Buffer.from(blob.iv,'base64')
 if(blob.v!==1||tag.length!==16||iv.length!==12||blob.data.length>23000000)throw Error('Invalid backup')
 const cipher=crypto.createDecipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from('Tail profile v1'))
 cipher.setAuthTag(tag)
 return clean(JSON.parse(Buffer.concat([cipher.update(Buffer.from(blob.data,'base64')),cipher.final()]).toString()))
}
module.exports={clean,derive,seal,unseal}
