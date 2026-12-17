const {ipcRenderer}=require('electron')
function edited(event){
 if(!event.isTrusted)return
 ipcRenderer.send('edited')
 for(const type of ['input','change','paste'])window.removeEventListener(type,edited,true)
}
for(const type of ['input','change','paste'])window.addEventListener(type,edited,true)

if(process.isMainFrame)ipcRenderer.on('fill-login',(_,entry)=>{
 const sameSite=()=>location.protocol==='https:'&&location.origin===entry.origin
 const usable=input=>input&&!input.disabled&&!input.readOnly&&input.checkVisibility({opacityProperty:true,visibilityProperty:true})&&input.getClientRects().length
 if(!sameSite())return
 const passwords=[...document.querySelectorAll('input[type=password]')].filter(input=>usable(input)&&!input.autocomplete.includes('new-password'))
 const field=passwords.includes(document.activeElement)?document.activeElement:passwords.length===1?passwords[0]:null
 if(!field)return
 const safe=()=>sameSite()&&field.isConnected&&field.type==='password'&&usable(field)&&
  (!field.form||new URL(field.form.action,location.href).origin===entry.origin)
 if(!safe())return
 const inputs=[...(field.form||document).querySelectorAll('input')].filter(input=>
  ['email','text','tel'].includes(input.type)&&usable(input)&&(input.compareDocumentPosition(field)&Node.DOCUMENT_POSITION_FOLLOWING))
 const user=inputs.find(i=>i.autocomplete.includes('username'))||inputs.at(-1)
 function set(input,value){
  input.value=value
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
 }
 if(user&&entry.user)set(user,entry.user)
 if(safe())set(field,entry.password)
})
