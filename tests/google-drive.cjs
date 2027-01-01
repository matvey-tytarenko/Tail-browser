const assert=require('node:assert/strict')
const crypto=require('node:crypto')
const {authorize,drive}=require('../google-drive')
const client={client_id:'test.apps.googleusercontent.com',client_secret:'fixture'}
const httpFetch=global.fetch
const scope='https://www.googleapis.com/auth/drive.appdata'
let challenge,version=0,data
global.fetch=async (url,options)=>{
 const request=new URL(url)
 if(request.hostname==='oauth2.googleapis.com'){
  const params=options.body
  if(params.get('grant_type')==='authorization_code'){
   assert.equal(params.get('code'),'test-code')
   assert.equal(crypto.createHash('sha256').update(params.get('code_verifier')).digest('base64url'),challenge)
  }
  return Response.json({scope,access_token:'access',refresh_token:'refresh'})
 }
 assert.equal(request.hostname,'www.googleapis.com')
 assert.equal(options.headers.Authorization,'Bearer access')
 if(request.pathname.includes('/upload/')){
  if(!version){
   assert.equal(options.method,'POST')
   assert(options.body.includes('"parents":["appDataFolder"]'))
   data=options.body.split('\r\n')[7]
  }else{
   assert.equal(options.method,'PATCH')
   data=options.body
  }
  return Response.json({id:'id',version:String(++version)})
 }
 if(request.searchParams.get('alt')==='media')return new Response(data)
 assert.equal(request.searchParams.get('spaces'),'appDataFolder')
 return Response.json({files:version?[{id:'id',version:String(version),size:data.length}]:[]})
}
async function test(){
 const result=await authorize(client,async url=>{
  const u=new URL(url)
  assert.equal(u.origin,'https://accounts.google.com')
  assert.equal(u.searchParams.get('scope'),scope)
  challenge=u.searchParams.get('code_challenge')
  const target=new URL(u.searchParams.get('redirect_uri'))
  assert.equal(target.hostname,'127.0.0.1')
  target.searchParams.set('code','test-code')
  assert.equal((await httpFetch(target)).status,400)
  target.searchParams.set('state',u.searchParams.get('state'))
  assert.equal((await httpFetch(target)).status,200)
 })
 const remote=()=>drive(client,result.refresh_token)
 assert.equal((await remote()).revision,'')
 assert.equal(await (await remote()).write('{"v":1}'),'id:1')
 assert.deepEqual(await (await remote()).read(),{v:1})
 assert.equal(await (await remote()).write('{"v":2}'),'id:2')
 assert.deepEqual(await (await remote()).read(),{v:2})
 console.log('Mock OAuth, loopback state, PKCE, Drive create, read and update OK')
}
test().catch(error=>{console.error(error);process.exitCode=1})
