// Fails if a Supabase secret or service-role key ended up in the built app.
// Usage: node scripts/check-bundle.mjs [dist]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] ?? 'dist'
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(js|html|css|json|map)$/.test(name)) files.push(p)
  }
}
walk(root)

const problems = []
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  if (/sb_secret_[A-Za-z0-9_-]{16,}/.test(text)) problems.push(`${file}: contains an sb_secret_ key`)
  for (const [jwt] of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'))
      if (payload.role === 'service_role') problems.push(`${file}: contains a service_role JWT`)
    } catch {
      // not a JWT we can read
    }
  }
}

if (problems.length) {
  console.error('Secret key found in the built app. Refusing to deploy:\n' + problems.join('\n'))
  process.exit(1)
}
console.log(`Checked ${files.length} files: no secret or service-role keys.`)
