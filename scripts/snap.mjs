// Captures d'écran de contrôle (pages et poses 3D) avec Chrome headless.
// Usage : npm run build && npx vite preview --port 4173 &  puis  npm run snap [url] [scénario]
// Les images sont écrites dans snaps/ (ignoré par git).
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] ?? 'http://localhost:4173/'
const ONLY = process.argv[3]
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome'

const SHOTS = [
  { name: 'accueil-mobile', path: '#/', mobile: true },
  { name: 'frise-fekm', path: '#/federations/fekm-adulte-2026' },
  { name: 'frise-ffk-mobile', path: '#/federations/ffk-2026-2027', mobile: true },
  { name: 'grade-jaune', path: '#/federations/fekm-adulte-2026/jaune', full: true },
  { name: 'recherche', path: '#/recherche?q=uppercut' },
  { name: 'progression', path: '#/progression', full: true },
  { name: 'garde-passive-face', path: '#/techniques/garde?t=0.4&cam=face', wait: 2500 },
  { name: 'garde-semi-face', path: '#/techniques/garde?t=2&cam=face', wait: 2500 },
  { name: 'garde-semi-profil', path: '#/techniques/garde?t=2&cam=profil', wait: 2500 },
  { name: 'garde-face', path: '#/techniques/garde?t=3.2&cam=face', wait: 2500 },
  { name: 'garde-poitrine-profil', path: '#/techniques/garde?t=3.2&cam=profil&h=0', wait: 2500 },
  { name: 'garde-epaules-profil', path: '#/techniques/garde?t=3.2&cam=profil&h=0.5', wait: 2500 },
  { name: 'garde-visage-profil', path: '#/techniques/garde?t=3.2&cam=profil&h=1', wait: 2500 },
  { name: 'jab-depart-passive', path: '#/techniques/direct-avant?t=0.1&depart=passive', wait: 2500 },
  { name: 'jab-passive-trajet', path: '#/techniques/direct-avant?t=0.78&depart=passive&cam=profil', wait: 2500 },
  { name: 'jab-depart-semi', path: '#/techniques/direct-avant?t=0.1&depart=semi-passive', wait: 2500 },
  { name: 'uppercut-depart-passive', path: '#/techniques/uppercut?t=1.06&depart=passive&cam=profil', wait: 2500 },
  { name: 'jab-impact-profil', path: '#/techniques/direct-avant?t=0.45&cam=profil', wait: 2500 },
  { name: 'jab-impact-34', path: '#/techniques/direct-avant?t=0.45', wait: 2500 },
  { name: 'jab-impact-dessus', path: '#/techniques/direct-avant?t=0.45&cam=dessus', wait: 2500 },
  { name: 'cross-impact-profil', path: '#/techniques/direct-arriere?t=0.57&cam=profil', wait: 2500 },
  { name: 'cross-impact-34', path: '#/techniques/direct-arriere?t=0.57', wait: 2500 },
  { name: 'cross-impact-dessus', path: '#/techniques/direct-arriere?t=0.57&cam=dessus', wait: 2500 },
  { name: 'cross-garde-dessus', path: '#/techniques/direct-arriere?t=0.25&cam=dessus', wait: 2500 },
  { name: 'cross-chaine-dessus', path: '#/techniques/direct-arriere?t=0.5&cam=dessus', wait: 2500 },
  { name: 'crochet-arc-34', path: '#/techniques/crochet?t=0.46', wait: 2500 },
  { name: 'crochet-impact-34', path: '#/techniques/crochet?t=0.52', wait: 2500 },
  { name: 'crochet-impact-face', path: '#/techniques/crochet?t=0.52&cam=face', wait: 2500 },
  { name: 'crochet-pinte-proche', path: '#/techniques/crochet?t=0.52&cam=gros-plan', wait: 2500 },
  { name: 'crochet-montre-proche', path: '#/techniques/crochet?t=0.52&cam=gros-plan&poing=horizontal', wait: 2500 },
  { name: 'crochet-gaucher-proche', path: '#/techniques/crochet?t=0.52&cam=gros-plan&miroir=1', wait: 2500 },
  { name: 'jab-proche', path: '#/techniques/direct-avant?t=0.45&cam=gros-plan', wait: 2500 },
  { name: 'cross-proche', path: '#/techniques/direct-arriere?t=0.57&cam=gros-plan', wait: 2500 },
  { name: 'uppercut-proche', path: '#/techniques/uppercut?t=0.82&cam=gros-plan', wait: 2500 },
  { name: 'crochet-montre-34', path: '#/techniques/crochet?t=0.52&poing=horizontal', wait: 2500 },
  { name: 'crochet-impact-dessus', path: '#/techniques/crochet?t=0.52&cam=dessus', wait: 2500 },
  { name: 'uppercut-charge-profil', path: '#/techniques/uppercut?t=0.62&cam=profil', wait: 2500 },
  { name: 'uppercut-impact-profil', path: '#/techniques/uppercut?t=0.82&cam=profil', wait: 2500 },
  { name: 'uppercut-impact-34', path: '#/techniques/uppercut?t=0.82', wait: 2500 },
  { name: 'jab-gaucher', path: '#/techniques/direct-avant?t=0.45&miroir=1', wait: 2500 },
  { name: 'jab-eclair-34', path: '#/techniques/direct-avant?t=0.45', wait: 2500 },
  { name: 'crochet-eclair-dessus', path: '#/techniques/crochet?t=0.54&cam=dessus', wait: 2500 },
  { name: 'enchainement-points', path: '#/techniques/enchainement-directs?t=1.15', wait: 2500 },
  { name: 'atelier-crochet', path: '#/atelier?clip=crochet&cle=3&eff=handL', wait: 3000, full: true, page: true },
  { name: 'baton-arme-34', path: '#/techniques/defense-baton-circulaire?t=0.76', wait: 2500 },
  { name: 'baton-blocage-34', path: '#/techniques/defense-baton-circulaire?t=1.12', wait: 2500 },
  { name: 'baton-blocage-face', path: '#/techniques/defense-baton-circulaire?t=1.12&cam=face', wait: 2500 },
  { name: 'baton-blocage-dessus', path: '#/techniques/defense-baton-circulaire?t=1.12&cam=dessus', wait: 2500 },
  { name: 'baton-blocage-proche', path: '#/techniques/defense-baton-circulaire?t=1.12&cam=gros-plan', wait: 2500 },
  { name: 'baton-prise-34', path: '#/techniques/defense-baton-circulaire?t=1.5', wait: 2500 },
  { name: 'baton-riposte-profil', path: '#/techniques/defense-baton-circulaire?t=2&cam=profil', wait: 2500 },
  { name: 'baton-riposte-34', path: '#/techniques/defense-baton-circulaire?t=2', wait: 2500 },
  { name: 'haut-arme-34', path: '#/techniques/defense-baton-haut?t=0.72', wait: 2500 },
  { name: 'haut-entree-34', path: '#/techniques/defense-baton-haut?t=1.14', wait: 2500 },
  { name: 'haut-entree-profil', path: '#/techniques/defense-baton-haut?t=1.14&cam=profil', wait: 2500 },
  { name: 'haut-entree-face', path: '#/techniques/defense-baton-haut?t=1.14&cam=face', wait: 2500 },
  { name: 'haut-glisse-34', path: '#/techniques/defense-baton-haut?t=1.3', wait: 2500 },
  { name: 'haut-serre-34', path: '#/techniques/defense-baton-haut?t=1.9', wait: 2500 },
  { name: 'haut-serre-dessus', path: '#/techniques/defense-baton-haut?t=1.9&cam=dessus', wait: 2500 },
  { name: 'haut-genou-profil', path: '#/techniques/defense-baton-haut?t=2.45&cam=profil', wait: 2500 },
  { name: 'haut-poing-34', path: '#/techniques/defense-baton-haut?t=3.2', wait: 2500 },
  { name: 'haut-desarme-34', path: '#/techniques/defense-baton-haut?t=4.78', wait: 2500 },
  { name: 'haut-sortie-34', path: '#/techniques/defense-baton-haut?t=5.9', wait: 2500 },
  { name: 'haut-entree-direct', path: '#/techniques/defense-baton-haut?t=1.14&entree=poing', wait: 2500 },
  { name: 'jab-coiffe-34', path: '#/techniques/direct-avant?t=0.45&protection=coiffe', wait: 2500 },
  { name: 'jab-avance-profil', path: '#/techniques/direct-avant?t=0.6&deplacement=avance&cam=profil', wait: 2500 },
  { name: 'low-kick-impact-34', path: '#/techniques/low-kick?t=1.07', wait: 2500 },
  { name: 'low-kick-impact-dessus', path: '#/techniques/low-kick?t=1.07&cam=dessus', wait: 2500 },
  { name: 'deplacements-avant', path: '#/techniques/deplacements?t=0.82&cam=profil', wait: 2500 },
  { name: 'technique-mobile', path: '#/techniques/direct-arriere?t=0.57', mobile: true, full: true, wait: 2500 },
]

mkdirSync('snaps', { recursive: true })
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const errors = []
for (const s of SHOTS.filter((x) => !ONLY || x.name.includes(ONLY))) {
  const ctx = await browser.newContext(
    s.mobile
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 900 } },
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`${s.name}: ${m.text()}`))
  await page.goto(BASE + s.path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(s.wait ?? 600)
  const target = s.wait && !s.mobile && !s.page ? page.locator('.viewer') : page
  await target.screenshot({ path: `snaps/${s.name}.png`, fullPage: s.full && target === page })
  console.log('✓', s.name)
  await ctx.close()
}
await browser.close()
if (errors.length) {
  console.log('\nErreurs relevées dans la page :')
  for (const e of errors) console.log(' -', e)
  process.exitCode = 1
}
