import { fork } from 'node:child_process'
import { once } from 'node:events'
export default async function setup() {
  const server = fork('scripts/demo.mjs')
  const exited = once(server, 'exit')
  await Promise.race([
    once(server, 'message'),
    exited.then(() => {
      throw Error('Demo failed to start. Check port 5173.')
    }),
  ])
  return async () => {
    server.send('stop')
    await exited
  }
}
