const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('tail',{
 tools:(...args)=>ipcRenderer.invoke('tools',...args),
 translating:fn=>ipcRenderer.on('translating',(_,p)=>fn(p)),
 drawer:fn=>ipcRenderer.on('drawer',(_,state)=>fn(state)),
 extensions:(op,id)=>ipcRenderer.invoke('extensions',op,id),
 progress:fn=>ipcRenderer.on('progress',(_,p)=>fn(p)),
 updates:action=>ipcRenderer.invoke('updates',action),
 permissions:change=>ipcRenderer.invoke('permissions',change),
 browserDefault:action=>ipcRenderer.invoke('default-browser',action),
 menu:fn=>ipcRenderer.on('menu',(_,section)=>fn(section)),
 records:(section,action,id)=>ipcRenderer.invoke('records',section,action,id),
 sites:(op,data)=>ipcRenderer.invoke('sites',op,data),
 maximized:fn=>ipcRenderer.on('maximized',(_,flag)=>fn(flag)),
 send:(...args)=>ipcRenderer.send('action',...args),
 state:fn=>ipcRenderer.on('state',(_,tabs)=>fn(tabs)),
 address:fn=>ipcRenderer.on('address',fn)
})
