// Desktop OAuth with PKCE. The loopback server only accepts the matching state.
const http=require('node:http')
const crypto=require('node:crypto')
const {once}=require('node:events')
const scope='https://www.googleapis.com/auth/drive.appdata'
const files='https://www.googleapis.com/drive/v3/files'
const upload='https://www.googleapis.com/upload/drive/v3/files'
const name='tail-profile-v1.enc'
const random=()=>crypto.randomBytes(32).toString('base64url')
async function request(url,options={}){
 const res=await fetch(url,{...options,signal:AbortSignal.timeout(45000),redirect:'error'})
 if(!res.ok)throw Error('Google HTTP '+res.status)
 return res
}
async function token(client,params){
 const body=new URLSearchParams({client_id:client.client_id,client_secret:client.client_secret,...params})
 const response=await request('https://oauth2.googleapis.com/token',{method:'POST',body})
 const result=await response.json()
 if(!result.access_token||!result.scope?.split(' ').includes(scope))throw Error('Drive access denied')
 return result
}
async function authorize(client,open){
 const state=random(),verifier=random()
 const server=http.createServer()
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const host='127.0.0.1:'+server.address().port
 const redirect_uri='http://'+host+'/callback'
 const params=new URLSearchParams({client_id:client.client_id,redirect_uri,scope,state,response_type:'code',
  access_type:'offline',prompt:'consent select_account',code_challenge_method:'S256',
  code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')})
 let timer
 try{
  const code=await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Timeout')),180000)
   server.on('request',(req,res)=>{
    const u=URL.parse(req.url,redirect_uri)
    if(req.method!=='GET'||req.headers.host!==host||u?.pathname!=='/callback'||u.searchParams.get('state')!==state){
     res.writeHead(400).end();return
    }
    res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
    res.end('Вернись в Tail, чтобы проверить результат входа.')
    const code=u.searchParams.get('code')
    if(code)resolve(code)
    else reject(Error('Cancelled'))
   })
   open('https://accounts.google.com/o/oauth2/v2/auth?'+params).catch(reject)
  })
  return await token(client,{code,code_verifier:verifier,redirect_uri,grant_type:'authorization_code'})
 }finally{clearTimeout(timer);server.close();server.closeAllConnections()}
}
async function drive(client,refresh_token){
 const {access_token}=await token(client,{grant_type:'refresh_token',refresh_token})
 const headers={Authorization:'Bearer '+access_token}
 const params=new URLSearchParams({spaces:'appDataFolder',q:"name='"+name+"' and trashed=false",fields:'nextPageToken,files(id,version,size,modifiedTime)',pageSize:2})
 const listing=await (await request(files+'?'+params,{headers})).json()
 if(listing.nextPageToken||listing.files.length>1)throw Error('Multiple backups')
 const file=listing.files[0]
 if(file&&(!/^[a-zA-Z0-9_-]+$/.test(file.id)||Number(file.size)>24000000))throw Error('Invalid backup')
 return {
  revision:file?file.id+':'+file.version:'',
  async read(){
   const res=await request(files+'/'+file.id+'?alt=media',{headers})
   return res.json()
  },
  async write(data){
   const boundary=random()
   const meta=JSON.stringify({name,parents:['appDataFolder']})
   const body=file?data:['--'+boundary,'Content-Type: application/json; charset=UTF-8','',meta,'--'+boundary,'Content-Type: application/octet-stream','',data,'--'+boundary+'--',''].join('\r\n')
   const url=upload+(file?'/'+file.id+'?uploadType=media':'?uploadType=multipart')+'&fields=id,version'
   const res=await request(url,{method:file?'PATCH':'POST',body,headers:{...headers,'Content-Type':file?'application/octet-stream':'multipart/related; boundary='+boundary}})
   const updated=await res.json()
   return updated.id+':'+updated.version
  }
 }
}
module.exports={authorize,drive}
