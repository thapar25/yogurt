// Windows: builds Yogurt from this checkout and puts it on this computer, with an icon on the desktop and in the Start
// menu. Run it again after a change and the same icons open the new build. Not signed, and it never updates itself.
//   node scripts/install-local.mjs <settings.json>
// settings.json: the YOGURT_ settings it starts with, such as {"YOGURT_USER_DATA": "...", "YOGURT_FLEX_MODEL": "..."}.
// YOGURT_USER_DATA is required: a profile of its own keeps it apart from an official Yogurt.
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const settings = process.argv[2]
const fail = (why) => { console.error(why); process.exit(1) }
if (process.platform !== 'win32') fail('This is for Windows.')
const profile = settings && JSON.parse(readFileSync(settings, 'utf8')).YOGURT_USER_DATA
if (!profile) fail('Give a settings file with YOGURT_USER_DATA in it.')
if (!existsSync(join(app, 'resources', 'bin', 'yogurt-audio.exe'))) fail('The helpers are not in resources/bin: run pnpm native first.')

const home = join(process.env.LOCALAPPDATA, 'Programs', 'Yogurt Local')
const next = `${home}.new`, old = `${home}.old`
/** the folder can't be moved while Yogurt runs from it */
const aside = () => {
  rmSync(old, { recursive: true, force: true })
  try { if (existsSync(home)) renameSync(home, old) } catch { fail('Yogurt is open. Quit it from the tray, then run this again.') }
}
// asked before the build, which takes a while
aside()
if (existsSync(old)) renameSync(old, home)

const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, args, { cwd: app, stdio: 'inherit', env: { ...process.env, ...env } })
  if (r.status !== 0) fail(`${args[0]} failed`)
}
const cli = (name, file) => join(dirname(require.resolve(`${name}/package.json`)), file)
run([cli('electron-vite', 'bin/electron-vite.js'), 'build'])
// no publish setting: the build has no address to look for updates at
run([cli('electron-builder', 'cli.js'), '--win', 'dir', '--publish', 'never', '-c.publish=null', '-c.extraMetadata.yogurtPreview=true'], { CSC_IDENTITY_AUTO_DISCOVERY: 'false' })

const built = join(app, 'dist', 'win-unpacked')
rmSync(next, { recursive: true, force: true })
cpSync(built, next, { recursive: true })
copyFileSync(settings, join(next, 'resources', 'local.json'))
// swapped only once the new one is complete
aside()
renameSync(next, home)
rmSync(old, { recursive: true, force: true })

// the icon picked in Settings, which Yogurt itself can only give its windows
let choice
try { choice = JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).appIcon } catch { /* a new profile */ }
const png = join(home, 'resources', 'app-icons', `${choice}.png`)
// Electron writes the icons: they need the app's id, or Windows shows no notifications from it
const dir = mkdtempSync(join(tmpdir(), 'yogurt-icons-'))
writeFileSync(join(dir, 'icons.cjs'), `
const { app, nativeImage, shell } = require('electron'), { join } = require('node:path'), { existsSync, writeFileSync } = require('node:fs')
app.whenReady().then(() => {
  const target = ${JSON.stringify(join(home, 'Yogurt.exe'))}
  const png = ${JSON.stringify(png)}
  let icon = target
  if (existsSync(png)) {
    // an .ico file: a header, a line for each size, then each size as a PNG
    const sizes = [16, 24, 32, 48, 64, 128, 256]
    const images = sizes.map((s) => nativeImage.createFromPath(png).resize({ width: s, height: s, quality: 'best' }).toPNG())
    const head = Buffer.alloc(6 + 16 * sizes.length)
    head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4)
    let from = head.length
    sizes.forEach((s, i) => {
      const o = 6 + 16 * i
      head[o] = head[o + 1] = s % 256
      head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(images[i].length, o + 8); head.writeUInt32LE(from, o + 12)
      from += images[i].length
    })
    icon = join(${JSON.stringify(home)}, ${JSON.stringify(`${choice}.ico`)})
    writeFileSync(icon, Buffer.concat([head, ...images]))
  }
  const at = [app.getPath('desktop'), join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')]
  const ok = at.map((d) => shell.writeShortcutLink(join(d, 'Yogurt.lnk'), 'create', { target, cwd: ${JSON.stringify(home)}, icon, iconIndex: 0, appUserModelId: 'so.yogurt.app', description: 'Yogurt, built from source' }))
  app.exit(ok.every(Boolean) ? 0 : 1)
})`)
const icons = spawnSync(require('electron'), [join(dir, 'icons.cjs')], { stdio: 'inherit' })
rmSync(dir, { recursive: true, force: true })
if (icons.status !== 0) fail('The icons could not be written.')
console.log(`Installed in ${home}`)
