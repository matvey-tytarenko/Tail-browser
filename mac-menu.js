const {Menu,BrowserWindow}=require('electron')
const handlers=new WeakMap()
const labels={private:'Новое окно инкогнито',fillLogin:'Заполнить пароль',foxSurprise:'Сюрприз',history:'История',downloads:'Загрузки',new:'Новая вкладка',close:'Закрыть вкладку',address:'Адресная строка',reload:'Обновить',next:'Следующая вкладка',back:'Назад',forward:'Вперёд'}
function register(win,keys,command){
 handlers.set(win,command)
 const install=()=>Menu.setApplicationMenu(Menu.buildFromTemplate([
  {role:'appMenu'},
  {label:'Браузер',submenu:Object.entries(keys).map(([key,shortcut])=>({
   label:labels[key]||key,
   accelerator:key==='history'?'Cmd+Y':key==='next'?shortcut:shortcut.replace('Ctrl','Cmd'),
   click:()=>handlers.get(BrowserWindow.getFocusedWindow())?.(key)
  }))},
  {role:'editMenu'},{role:'windowMenu'}
 ]))
 win.on('focus',install)
 install()
}
module.exports={register}
