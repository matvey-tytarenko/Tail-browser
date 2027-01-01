const {shell}=require('electron')
const current=require('./package.json').version
const repo='https://github.com/matvey-tytarenko/Tail-browser'
const endpoint='https://tail-browser.vercel.app/api/latest'
const fallback='https://api.github.com/repos/matvey-tytarenko/Tail-browser/releases/latest'
const valid=v=>typeof v==='string'&&/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v)
function newer(a,b){
 if(!valid(a)||!valid(b))return false
 const left=a.split('.').map(Number),right=b.split('.').map(Number)
 for(let i=0;i<3;i++)if(left[i]!==right[i])return left[i]>right[i]
 return false
}
const linux=process.platform==='linux'&&process.arch==='x64'
let pending,last,lastTag
async function latest(){
 const sources=linux?[endpoint+'?platform=linux',fallback.replace('/latest','?per_page=100')]:[endpoint,fallback]
 for(const url of sources){
  try{
   const response=await fetch(url,{headers:{'User-Agent':'Tail-update-check'},signal:AbortSignal.timeout(8000),redirect:'error'})
   if(!response.ok)continue
   const data=await response.json()
   if(linux&&Array.isArray(data)){
    const release=require('./linux-release')(data)
    if(release)return release
    continue
   }
   const version=url===sources[0]?data.version:data.tag_name?.replace(/^v/,'')
   if(!valid(version)||data.prerelease||data.draft)continue
   const tag=linux?data.tag:'v'+version
   if(tag==='v'+version||tag==='linux-'+version)return {version,tag}
  }catch{}
 }
}
async function check(){
 if(!pending)pending=latest().finally(()=>{pending=null})
 const release=await pending
 if(release){
  last=newer(release.version,current)?release.version:undefined
  lastTag=release.tag
 }
 return {current,available:last,failed:!release}
}
async function show(){
 if(last)await shell.openExternal(repo+'/releases/tag/'+lastTag)
}
module.exports={check,show,newer,available:()=>last}
