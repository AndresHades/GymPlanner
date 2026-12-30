import { ExternalLink, FileText } from 'lucide-react'
import type { ReactNode } from 'react'

/** Artículos en los que se basan las notas de la app. */
const SOURCES = {
  acsm2009: { cite: 'ACSM, 2009', about: 'Guía para progresar en el entrenamiento de fuerza', url: 'https://doi.org/10.1249/MSS.0b013e3181915670' },
  acsm2026: { cite: 'ACSM, 2026', about: 'Guía actual de entrenamiento de fuerza', url: 'https://doi.org/10.1249/mss.0000000000003897' },
  acsmWeb: { cite: 'ACSM, 2026', about: 'Resumen de la guía en su web', url: 'https://acsm.org/resistance-training-guidelines-update-2026/' },
  plotkin: { cite: 'Plotkin, 2022', about: 'Subir peso o subir repeticiones', url: 'https://doi.org/10.7717/peerj.14142' },
  singer: { cite: 'Singer, 2024', about: 'Descanso entre series para ganar músculo', url: 'https://doi.org/10.3389/fspor.2024.1429789' },
  salles: { cite: 'De Salles, 2009', about: 'Descanso entre series para ganar fuerza', url: 'https://doi.org/10.2165/11315230-000000000-00000' },
  pelland: { cite: 'Pelland, 2024', about: 'Series semanales, directas e indirectas', url: 'https://doi.org/10.51224/SRXIV.460' },
  refalo: { cite: 'Refalo, 2025', about: 'Diferencias entre hombres y mujeres', url: 'https://doi.org/10.7717/peerj.19042' },
  radaelli: { cite: 'Radaelli, 2025', about: 'Volumen de entrenamiento en mayores', url: 'https://pubmed.ncbi.nlm.nih.gov/39405023/' },
} as const

/** Desplegable informativo, con icono de artículo y enlaces a sus fuentes. */
export function ScienceNote({ title, sources, children }: { title: string; sources: (keyof typeof SOURCES)[]; children: ReactNode }) {
  return (
    <details className="more">
      <summary><FileText className="paper" size={19} aria-hidden="true" />{title}</summary>
      <div className="stack small">
        {children}
        <div>
          <b>Fuentes (en inglés)</b>
          <ul className="sources">
            {sources.map((k) => (
              <li key={k}>
                <a href={SOURCES[k].url} target="_blank" rel="noreferrer">
                  <span className="grow"><b>{SOURCES[k].cite}</b><span>{SOURCES[k].about}</span></span>
                  <ExternalLink size={17} aria-label="Se abre en el navegador" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  )
}
