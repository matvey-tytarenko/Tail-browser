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
let pending,last
async function latest(){
 for(const url of [endpoint,fallback]){
  try{
   const response=await fetch(url,{headers:{'User-Agent':'Tail-update-check'},signal:AbortSignal.timeout(8000),redirect:'error'})
   if(!response.ok)continue
   const data=await response.json()
   const value=url===endpoint?data.version:data.tag_name?.replace(/^v/,'')
   if(valid(value)&&!data.prerelease&&!data.draft)return value
  }catch{}
 }
}
async function check(){
 if(!pending)pending=latest().finally(()=>{pending=null})
 const version=await pending
 if(version&&newer(version,current))last=version
 return {current,available:last,failed:!version}
}
async function show(){
 if(last)await shell.openExternal(repo+'/releases/tag/v'+last)
}
module.exports={check,show,newer,available:()=>last}
