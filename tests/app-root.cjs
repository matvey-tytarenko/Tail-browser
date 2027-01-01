const path=require('node:path')
const linux=process.platform==='linux'
const mac=process.platform==='darwin'
module.exports=mac&&process.argv.includes('--packed')
 ?path.resolve(process.env.OUT||'dist/macos',process.arch==='arm64'?'mac-arm64':'mac','Tail.app/Contents/Resources/app.asar')
 :process.argv.includes('--packed')
 ?path.resolve(process.env.OUT||(linux?'dist/linux':'dist/release125'),linux?'linux-unpacked':'win-unpacked','resources/app.asar')
 :path.resolve(__dirname,'..')
