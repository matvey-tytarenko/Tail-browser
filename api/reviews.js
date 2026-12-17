const {createHash,createHmac,sign,timingSafeEqual}=require('node:crypto')
const env=process.env
const oauth='https://oauth2.googleapis.com/token'
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
const digest=s=>createHash('sha256').update(s).digest()
let cached
async function access(account){
 const now=Math.floor(Date.now()/1000)
 if(cached?.until>now)return cached.value
 const data=encode({alg:'RS256',typ:'JWT'})+'.'+encode({
  iss:account.client_email,scope:'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
  aud:oauth,iat:now,exp:now+3600
 })
 const assertion=data+'.'+sign('RSA-SHA256',Buffer.from(data),account.private_key).toString('base64url')
 const r=await fetch(oauth,{method:'POST',signal:AbortSignal.timeout(4500),
  body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})})
 if(!r.ok)throw Error('Firebase authentication failed')
 const result=await r.json()
 if(!result.access_token)throw Error('Missing access token')
 cached={value:result.access_token,until:now+result.expires_in-120}
 return cached.value
}
const root='https://tail-661f2-default-rtdb.firebaseio.com/tailReviews'
async function database(query,id,body){
 const account=JSON.parse(env.TAIL_FIREBASE_JSON)
 if(account.project_id!=='tail-661f2')throw Error('Incorrect Firebase project')
 const url=root+(id?'/'+id:'')+'.json?'+new URLSearchParams(query)
 const headers={Authorization:'Bearer '+await access(account),'Content-Type':'application/json'}
 if(body)headers['if-match']='null_etag'
 return fetch(url,{headers,method:body?'PUT':'GET',signal:AbortSignal.timeout(5000),body:JSON.stringify(body)})
}
async function notify(rating,text,id){
 const r=await fetch('https://api.resend.com/emails',{
  method:'POST',signal:AbortSignal.timeout(4500),
  headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id},
  body:JSON.stringify({from:env.TAIL_REVIEW_FROM||'Tail <onboarding@resend.dev>',to:[env.TAIL_REVIEW_TO],
   subject:'Tail · Новый отзыв — '+rating+' из 5',
   text:'Оценка: '+rating+'/5\n\n'+(text||'Без комментария')+'\n\nhttps://tail-browser.vercel.app/admin.html'})
 })
 if(!r.ok)throw Error('Notification rejected')
}
module.exports=async function reviews(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const key=env.TAIL_ADMIN_KEY
 const enabled=!!(key?.length>=32&&env.TAIL_FIREBASE_JSON&&env.RESEND_API_KEY&&env.TAIL_REVIEW_TO)
 const fail=status=>res.status(status).json({ok:false})
 if(req.method==='GET'&&!req.query.list)return res.status(200).json({enabled})
 if(!enabled)return fail(503)
 try{
  if(req.method==='GET'){
   if(!timingSafeEqual(digest(req.headers.authorization||''),digest('Bearer '+key)))return fail(401)
   const query={orderBy:'"$key"',limitToLast:'41'}
   if(req.query.cursor){
    if(!/^r\d{10}_[a-f0-9]{64}$/.test(req.query.cursor))return fail(400)
    query.endAt=JSON.stringify(req.query.cursor)
   }
   const response=await database(query)
   if(!response.ok)return fail(502)
   const rows=Object.entries(await response.json()||{}).sort(([a],[b])=>b.localeCompare(a))
   const reviews=rows.slice(0,40).map(([,r])=>({rating:r.rating,date:r.date,text:r.text}))
   reviews.sort((a,b)=>b.date-a.date)
   return res.status(200).json({cursor:rows[40]?.[0]||'',reviews})
  }
  if(req.method!=='POST')return fail(405)
  if(req.headers.origin!=='https://tail-browser.vercel.app')return fail(403)
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415)
  const {rating,text}=req.body||{}
  if(!Number.isInteger(rating)||rating<1||rating>5||typeof text!=='string'||text.length>1500)return fail(400)
  const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress
  if(!ip)return fail(503)
  // Atomic create prevents duplicate mail and limits a network address to one review per 10-minute window.
  const bucket=String(Math.floor(Date.now()/600000)).padStart(10,'0')
  const id='r'+bucket+'_'+createHmac('sha256',key).update('review:'+bucket+':'+ip).digest('hex')
  const response=await database({},id,{date:Date.now(),rating,text:text.trim()})
  if(response.status===412)return fail(429)
  if(!response.ok)return fail(502)
  try{await notify(rating,text.trim(),id)}catch{console.error('Review saved. Check Resend delivery settings.')}
  return res.status(201).json({ok:true})
 }catch{return fail(503)}
}
