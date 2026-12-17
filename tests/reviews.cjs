const assert=require('node:assert/strict')
const {generateKeyPairSync}=require('node:crypto')
const handler=require('../api/reviews')
const key='t'.repeat(48)
async function request(method,query={},body={},headers={}){
 const response={setHeader(){},status(code){this.code=code;return this},json(value){this.value=value}}
 await handler({method,query,body,headers:{'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1',origin:'https://tail-browser.vercel.app',...headers}},response)
 return response
}
async function run(){
 delete process.env.TAIL_ADMIN_KEY
 assert.equal((await request('GET')).value.enabled,false)
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 Object.assign(process.env,{TAIL_FIREBASE_JSON:JSON.stringify({project_id:'tail-661f2',client_email:'test@example.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})}),TAIL_ADMIN_KEY:key,RESEND_API_KEY:'fake',TAIL_REVIEW_TO:'test@example.com'})
 const docs=new Map()
 let emails=0
 global.fetch=async (url,options)=>{
  if(url.startsWith('https://oauth2.'))return Response.json({access_token:'fake',expires_in:3600})
  if(url.startsWith('https://api.resend.com/')){
   emails++
   return Response.json({},{status:emails===1?200:500})
  }
  assert(url.startsWith('https://tail-661f2-default-rtdb.firebaseio.com/tailReviews'))
  if(options.method==='GET')return Response.json(Object.fromEntries(docs))
  assert.equal(options.headers['if-match'],'null_etag')
  const id=new URL(url).pathname.split('/').pop().split('.')[0]
  if(docs.has(id))return Response.json({},{status:412})
  docs.set(id,JSON.parse(options.body))
  return Response.json({})
 }
 assert.equal((await request('GET',{list:'1'})).code,401)
 assert.equal((await request('POST',{},{rating:6,text:''})).code,400)
 const review={rating:4,text:'<script>fake</script>'}
 assert.equal((await request('POST',{},review,{origin:'https://example.com'})).code,403)
 assert.equal((await request('POST',{},review)).code,201)
 assert.equal((await request('POST',{},review)).code,429)
 assert.equal(emails,1)
 assert.equal((await request('POST',{},review,{'x-vercel-forwarded-for':'192.0.2.2'})).code,201)
 const list=await request('GET',{list:1},{},{authorization:'Bearer '+key})
 assert.equal(list.value.reviews.length,2)
 assert.equal(list.value.reviews[0].text,review.text)
 console.log('API checks passed, including simulated mail failure')
}
run().catch(e=>{console.error(e);process.exitCode=1})
