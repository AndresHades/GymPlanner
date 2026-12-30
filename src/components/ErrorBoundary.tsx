import { Component, type ReactNode } from 'react'

/** Si algo falla al pintar, explica qué hacer en lugar de dejar la pantalla en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="app">
        <div className="body empty" style={{ marginBlock: 'auto' }}>
          <h1>Algo ha fallado</h1>
          <p>Tus datos siguen guardados en el móvil. Vuelve a abrir la app para continuar.</p>
          <button className="btn primary big" onClick={() => { location.hash = '#/'; location.reload() }}>Volver a abrir</button>
        </div>
      </main>
    )
  }
}
