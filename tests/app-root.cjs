const path=require('node:path')
const linux=process.platform==='linux'
module.exports=process.argv.includes('--packed')
 ?path.resolve(process.env.OUT||(linux?'dist/linux':'dist/release125'),linux?'linux-unpacked':'win-unpacked','resources/app.asar')
 :path.resolve(__dirname,'..')
