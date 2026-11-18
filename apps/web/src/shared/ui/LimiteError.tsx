import { Component, ReactNode } from 'react';
import { Boton } from './ui';

/** Evita la pantalla en blanco si una página falla al cargar (p. ej. un chunk viejo tras un despliegue). */
export class LimiteError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <main id="contenido-principal" className="pantalla">
        <section className="tarjeta" role="alert">
          <h1>Algo salió mal</h1>
          <p className="subtitulo">No pudimos mostrar esta pantalla. Recarga la página para intentarlo de nuevo.</p>
          <Boton onClick={() => window.location.reload()}>Recargar</Boton>
        </section>
      </main>
    );
  }
}
