import { useState } from 'react';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { nivel } from '../roles.js';
import { Err, fecha, TituloTabla, Paginacion, usePaginacion, Leyenda } from '../components/ui.jsx';

const AREAS = ['Demanda', 'Almacenes', 'Transporte', 'Comercio Exterior', 'Desarrollo'];
const PRIORIDAD = { alta: 'ALTA', media: 'MEDIA', baja: 'BAJA' };
const NOMENCLATURA = [
  { nombre: 'ROJO · PRIORIDAD ALTA', color: 'alta', texto: 'atender de inmediato: afecta la operación, la seguridad o un embarque en curso.' },
  { nombre: 'AMARILLO · PRIORIDAD MEDIA', color: 'media', texto: 'atender en el turno: puede retrasar un embarque o saturar un nodo.' },
  { nombre: 'VERDE · PRIORIDAD BAJA', color: 'baja', texto: 'programar: no afecta la operación por ahora.' }
];

export default function Incidencias({ user }) {
  const [filtro, setFiltro] = useState('');
  const lista = useFetch(`/incidencias${filtro ? `?estado=${filtro}` : ''}`, 10000);
  const nodos = useFetch('/nodos');
  const VACIO = { titulo: '', descripcion: '', prioridad: 'media', nodo_id: '', area: user.area || '' };
  const [form, setForm] = useState(VACIO);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const pag = usePaginacion(lista.data || [], 5);

  async function crear(e) {
    e.preventDefault(); setError('');
    try {
      await api('/incidencias', { method: 'POST', body: { ...form, nodo_id: form.nodo_id || undefined } });
      setForm(VACIO); lista.reload();
    } catch (err) { setError(err.message); }
  }

  async function actualizar(id, cambios) {
    setError('');
    try { await api(`/incidencias/${id}`, { method: 'PUT', body: cambios }); lista.reload(); }
    catch (err) { setError(err.message); }
  }

  return (
    <section>
      <TituloTabla>Gestión de riesgos e incidencias</TituloTabla>
      <Leyenda titulo="NOMENCLATURA DE PRIORIDAD" items={NOMENCLATURA} />
      <p className="regla-area" role="note">
        Cada incidencia pertenece a un área y <b>solo esa área puede atenderla o resolverla</b>
        {user.area ? <> (tu área: <b>{user.area}</b>)</> : null}. Administrador y product owner supervisan todas las áreas.
      </p>
      <div className="tools">
        <label>Estado
          <select value={filtro} onChange={(e) => { setFiltro(e.target.value); pag.setPagina(1); }}>
            <option value="">Todas</option><option value="abierta">Abiertas</option>
            <option value="en_atencion">En atención</option><option value="resuelta">Resueltas</option>
          </select>
        </label>
      </div>
      <Err msg={error || lista.error} />
      {pag.visibles.map((i) => (
        <div key={i.id} className={`alert ${i.prioridad} ${i.estado === 'resuelta' ? 'hecha' : ''}`}>
          <div className="alert-cab">
            <span className={`prio ${i.prioridad}`}>{PRIORIDAD[i.prioridad]}</span>
            <span className="chip-area">Área: {i.area}</span>
            <b className="alert-titulo">{i.titulo}</b>
          </div>
          {i.descripcion && <div>{i.descripcion}</div>}
          <small className="mute">
            {i.estado.replace('_', ' ')} · {i.nodo || i.embarque || 'General'} ·
            Reportó {i.reportada_por || '—'} · Asignada a {i.asignada_a || '—'} · {fecha(i.creada_en)}
          </small>
          {i.estado !== 'resuelta' && (i.puede_gestionar ? (
            <div className="acciones">
              {i.estado === 'abierta' && (
                <button className="btn small" onClick={() => actualizar(i.id, nivel(user.rol) >= 3 ? { estado: 'en_atencion', asignada_a: user.id } : { estado: 'en_atencion' })}>Atender</button>
              )}
              <button className="btn small ok" onClick={() => actualizar(i.id, { estado: 'resuelta' })}>Resolver</button>
            </div>
          ) : (
            <small className="sin-permiso">Solo el área de {i.area} puede atender o resolver esta incidencia.</small>
          ))}
        </div>
      ))}
      {lista.data?.length === 0 && <p className="mute">No hay incidencias.</p>}
      <Paginacion p={pag} opciones={[5, 10, 20]} etiqueta="incidencias" />

      {nivel(user.rol) >= 2 && (
        <form className="form" onSubmit={crear}>
          <h2>Registrar incidencia</h2>
          <div className="grid">
            <label>Título<input value={form.titulo} onChange={set('titulo')} required maxLength={150} /></label>
            <label>Prioridad
              <select value={form.prioridad} onChange={set('prioridad')}>
                <option value="baja">Baja (verde)</option><option value="media">Media (amarillo)</option><option value="alta">Alta (rojo)</option>
              </select>
            </label>
            <label>Área responsable
              <select value={form.area} onChange={set('area')} required>
                <option value="">Selecciona…</option>{AREAS.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            <label>Nodo (opcional)
              <select value={form.nodo_id} onChange={set('nodo_id')}>
                <option value="">General</option>
                {(nodos.data || []).map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
              </select>
            </label>
          </div>
          <label>Descripción<textarea rows="2" value={form.descripcion} onChange={set('descripcion')} /></label>
          <button className="btn">Registrar</button>
        </form>
      )}
    </section>
  );
}
