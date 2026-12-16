const {app}=require('electron')
app.setPath('userData',process.env.TAIL_BENCH_PROFILE)
require('./main')
