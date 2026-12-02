import { useEffect, useState } from 'react';
export const ESTADO = {
  en_ruta: 'En ruta', en_patio: 'En patio', en_aduana: 'En aduana', retrasado: 'Retrasado', entregado: 'Entregado'
};
export const Tag = ({ estado }) => <span className={`tag st-${estado}`}>{ESTADO[estado] || estado}</span>;
export const fecha = (d) => (d ? new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const Err = ({ msg }) => (msg ? <p className="err" role="alert">{msg}</p> : null);

// Título de tabla: negritas y fuente grande (ver .tabla-titulo en styles.css)
export const TituloTabla = ({ children }) => <h2 className="tabla-titulo">{children}</h2>;

// ---- Paginación del lado del cliente: el usuario elige cuántos registros ver por página ----
export function usePaginacion(items, porDefecto = 10) {
  const [porPagina, setPorPagina] = useState(porDefecto);
  const [pagina, setPagina] = useState(1);
  const total = items.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  useEffect(() => { if (pagina > paginas) setPagina(paginas); }, [pagina, paginas]);
  const inicio = (pagina - 1) * porPagina;
  return {
    visibles: items.slice(inicio, inicio + porPagina),
    pagina, paginas, total, porPagina, inicio, setPagina,
    setPorPagina: (n) => { setPorPagina(Number(n)); setPagina(1); }
  };
}

export function Paginacion({ p, opciones = [5, 10, 25, 50], etiqueta = 'registros' }) {
  if (!p.total) return null;
  const desde = p.inicio + 1, hasta = Math.min(p.inicio + p.porPagina, p.total);
  return (
    <nav className="paginacion" aria-label="Paginación">
      <label>Mostrar
        <select value={p.porPagina} onChange={(e) => p.setPorPagina(e.target.value)} aria-label="Registros por página">
          {opciones.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        por página
      </label>
      <span className="pag-info">{desde}–{hasta} de {p.total} {etiqueta}</span>
      <span className="pag-botones">
        <button type="button" className="btn small" onClick={() => p.setPagina(1)} disabled={p.pagina <= 1} aria-label="Primera página">«</button>
        <button type="button" className="btn small" onClick={() => p.setPagina(p.pagina - 1)} disabled={p.pagina <= 1}>‹ Anterior</button>
        <b className="pag-actual">Página {p.pagina} de {p.paginas}</b>
        <button type="button" className="btn small" onClick={() => p.setPagina(p.pagina + 1)} disabled={p.pagina >= p.paginas}>Siguiente ›</button>
        <button type="button" className="btn small" onClick={() => p.setPagina(p.paginas)} disabled={p.pagina >= p.paginas} aria-label="Última página">»</button>
      </span>
    </nav>
  );
}

// Nomenclatura de colores (letra en negritas y de mayor tamaño)
export function Leyenda({ titulo, items }) {
  return (
    <div className="leyenda" role="group" aria-label={titulo}>
      <h3>{titulo}</h3>
      <ul>
        {items.map((i) => (
          <li key={i.nombre}>
            <span className={`punto ${i.color}`} aria-hidden="true" />
            <span><b>{i.nombre}</b> — {i.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
