import { ORGANISATIONS, REFERENTIELS } from '../data'

export default function APropos() {
  return (
    <>
      <h1>À propos</h1>
      <section className="card">
        <h2>Ce qu’est le Carnet Krav</h2>
        <p>
          Un carnet personnel pour suivre son apprentissage du Krav Maga : programmes des fédérations, techniques expliquées et montrées en
          3D, glossaire et suivi de progression. Il fonctionne hors ligne une fois ouvert, et peut s’installer sur l’écran d’accueil du
          téléphone (menu du navigateur → « Ajouter à l’écran d’accueil »).
        </p>
        <p>
          <strong>Ce n’est pas une application officielle.</strong> Elle n’a aucun lien avec les fédérations citées, ne délivre aucun grade,
          et une case « maîtrisé » ne vaut pas validation. Votre professeur et les textes officiels font foi.
        </p>
      </section>

      <section className="card">
        <h2>Sources</h2>
        <p className="muted">
          Les exigences sont reformulées à partir des documents publics ci-dessous, sans en reprendre le texte. Les noms des fédérations sont
          cités uniquement pour indiquer quel programme est suivi.
        </p>
        <ul>
          {REFERENTIELS.map((r) =>
            r.version.sources.map((s) => (
              <li key={s.url}>
                {ORGANISATIONS[r.org].sigle} —{' '}
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.titre}
                </a>{' '}
                <span className="muted small">({r.version.dateMaj})</span>
              </li>
            )),
          )}
        </ul>
      </section>

      <section className="card">
        <h2>Sécurité et cadre légal</h2>
        <ul>
          <li>Pratiquez sous la supervision d’un enseignant diplômé, avec les protections adaptées.</li>
          <li>
            La self-défense s’inscrit dans le cadre de la légitime défense (article 122-5 du Code pénal) : une riposte immédiate, nécessaire
            et proportionnée à une atteinte injustifiée.
          </li>
          <li>Les démonstrations 3D sont des aides visuelles simplifiées, pas un enseignement complet.</li>
        </ul>
      </section>

      <section className="card">
        <h2>Données</h2>
        <p>
          Aucune donnée ne quitte votre appareil : la progression est enregistrée dans le stockage local du navigateur. Pas de compte, pas de
          traceur, pas de publicité.
        </p>
      </section>
    </>
  )
}
