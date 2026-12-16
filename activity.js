const {ipcRenderer}=require('electron')
function edited(event){
 if(!event.isTrusted)return
 ipcRenderer.send('edited')
 for(const type of ['input','change','paste'])window.removeEventListener(type,edited,true)
}
for(const type of ['input','change','paste'])window.addEventListener(type,edited,true)
