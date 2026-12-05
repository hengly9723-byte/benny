import { cleanupExpired, openDatabase } from './db.js'
import { createServerApp } from './app.js'

const db = openDatabase()
cleanupExpired(db)

const ONE_HOUR_MS = 60 * 60 * 1000
setInterval(() => cleanupExpired(db), ONE_HOUR_MS).unref()

const app = createServerApp({ db })
const port = Number(process.env.PORT) || 3001

app.listen(port, () => {
  console.log(`Benny auth server listening on http://localhost:${port}`)
})
