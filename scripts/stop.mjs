import {connect} from 'node:net'
import {controlPipe} from '../src/config.mjs'
const socket=connect(controlPipe,()=>socket.write('shutdown'))
socket.setTimeout(30000,()=>socket.destroy(new Error('Timeout waiting for shutdown')))
socket.on('data',data=>{
  if (data.toString()==='stopped') console.log('Stopped. Database locks released.')
  else { console.error('Shutdown could not be confirmed.'); process.exitCode=1 }
})
socket.on('error',error=>{
  console.error('Jaryan control pipe unavailable. Is the local server running?',error.code??error.message)
  process.exitCode=1
})
