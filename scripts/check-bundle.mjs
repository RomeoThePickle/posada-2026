// Verifica que ningún secreto terminó en el bundle del cliente:  npm run check:bundle
// (correr después de `npm run build`, con las mismas variables del build).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

try {
  process.loadEnvFile('.env.local')
} catch {
  // Sin .env.local: se usan las variables del entorno.
}

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else files.push(path)
  }
}
walk('dist')

const needles = [
  ['el nombre SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
  ['el nombre ADMIN_PASSWORD', 'ADMIN_PASSWORD'],
  ['el rol service_role', 'service_role'],
]
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (serviceKey) {
  needles.push(['el valor de SUPABASE_SERVICE_ROLE_KEY', serviceKey])
  // También el payload del JWT por separado, por si se partiera el string.
  const payload = serviceKey.split('.')[1]
  if (payload) needles.push(['el payload del JWT de service_role', payload])
}
if (process.env.ADMIN_PASSWORD) needles.push(['el valor de ADMIN_PASSWORD', process.env.ADMIN_PASSWORD])

let leaks = 0
for (const file of files) {
  const content = readFileSync(file).toString('latin1')
  const utf8 = readFileSync(file, 'utf8')
  for (const [label, needle] of needles) {
    if (content.includes(needle) || utf8.includes(needle)) {
      leaks++
      console.log(`✗ ${file} contiene ${label}`)
    }
  }
}

const checked = needles.map(([label]) => label).join(', ')
console.log(`Revisados ${files.length} archivos de dist/ buscando: ${checked}.`)
if (!serviceKey) console.log('Aviso: SUPABASE_SERVICE_ROLE_KEY no está definida; solo se buscaron los nombres.')
console.log(leaks ? `${leaks} fuga(s) encontradas.` : '✓ Ningún secreto en el bundle.')
process.exit(leaks ? 1 : 0)
