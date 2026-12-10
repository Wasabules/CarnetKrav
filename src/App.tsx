import { lazy, Suspense, useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import Accueil from './pages/Accueil'
import APropos from './pages/APropos'
import Federations from './pages/Federations'
import GradePage from './pages/Grade'
import Glossaire from './pages/Glossaire'
import ProgressionPage from './pages/Progression'
import Recherche from './pages/Recherche'
import ReferentielPage from './pages/Referentiel'
import TechniquePage from './pages/Technique'
import Techniques from './pages/Techniques'

// atelier de réglage des animations : page cachée, chargée à la demande (3D)
const Atelier = lazy(() => import('./pages/Atelier'))

const NAV = [
  { to: '/', label: 'Accueil', icon: '⌂', end: true },
  { to: '/federations', label: 'Cursus', icon: '▤' },
  { to: '/techniques', label: 'Techniques', icon: '✋' },
  { to: '/recherche', label: 'Recherche', icon: '⌕' },
  { to: '/progression', label: 'Progrès', icon: '✓' },
]

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        el.scrollIntoView({ block: 'center' })
        el.classList.add('flash')
        setTimeout(() => el.classList.remove('flash'), 1600)
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export default function App() {
  return (
    <div className="app">
      <ScrollManager />
      <header className="topbar">
        <Link to="/" className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
          <span>Carnet Krav</span>
        </Link>
        <nav className="nav-desktop" aria-label="Navigation principale">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to="/glossaire">Glossaire</NavLink>
        </nav>
        <nav className="nav-extra" aria-label="Liens secondaires">
          <NavLink to="/glossaire" className="only-mobile">
            Glossaire
          </NavLink>
          <NavLink to="/a-propos">À propos</NavLink>
        </nav>
      </header>

      <main className="content">
        <Routes>
          <Route path="/" element={<Accueil />} />
          <Route path="/federations" element={<Federations />} />
          <Route path="/federations/:refId" element={<ReferentielPage />} />
          <Route path="/federations/:refId/:gradeId" element={<GradePage />} />
          <Route path="/techniques" element={<Techniques />} />
          <Route path="/techniques/:id" element={<TechniquePage />} />
          <Route path="/recherche" element={<Recherche />} />
          <Route path="/glossaire" element={<Glossaire />} />
          <Route path="/progression" element={<ProgressionPage />} />
          <Route path="/a-propos" element={<APropos />} />
          <Route
            path="/atelier"
            element={
              <Suspense fallback={<div className="viewer-loading">Chargement de l’atelier…</div>}>
                <Atelier />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              <section>
                <h1>Page introuvable</h1>
                <p>
                  <Link to="/">Retour à l’accueil</Link>
                </p>
              </section>
            }
          />
        </Routes>
      </main>

      <footer className="footer">
        Carnet personnel, non officiel, sans lien avec les fédérations citées. Ne délivre aucun grade. Contenus pédagogiques à faire
        valider par un instructeur diplômé. <Link to="/a-propos">Sources et mentions</Link>
      </footer>

      <nav className="tabbar" aria-label="Navigation">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <span className="ico" aria-hidden="true">
              {n.icon}
            </span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
