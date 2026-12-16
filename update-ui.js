const checkButton=$('checkUpdates')
const badge=$('updateBadge')
const autoCheck=$('autoUpdates')
let nextCheck
async function checkVersion(){
 checkButton.disabled=true
 $('versionInfo').textContent='Проверяю обновления…'
 try{
  const {current,available,failed}=await tail.updates('check')
  badge.hidden=!available
  $('openRelease').hidden=!available
  if(available)badge.textContent='↑ Доступно обновление '+available
  $('versionInfo').textContent='Tail '+current+' · '+(available?'Доступна версия '+available:failed?'Не удалось проверить обновления':'Установлена актуальная версия')
 }catch{$('versionInfo').textContent='Не удалось проверить обновления'}
 finally{checkButton.disabled=false;scheduleCheck(4*60*60*1000)}
}
function scheduleCheck(ms){
 clearTimeout(nextCheck)
 if(autoCheck.checked)nextCheck=setTimeout(checkVersion,ms)
}
autoCheck.checked=db.autoUpdates!=='off'
autoCheck.onchange=()=>{
 db.autoUpdates=autoCheck.checked?'on':'off'
 scheduleCheck(1000)
}
checkButton.onclick=checkVersion
badge.onclick=$('openRelease').onclick=()=>tail.updates('open')
scheduleCheck(6000)
