import { Router } from 'express';
import { pool } from '../db.js';
import { ah, httpError, uuid, texto, opcion, nuevoId, PRIORIDADES, ESTADOS_INCIDENCIA, AREAS } from '../utils.js';
import { minNivel, nivelDe } from '../middleware/auth.js';

const router = Router();

// Administrador y product owner supervisan todas las áreas; los demás solo la suya.
const supervisa = (rol) => rol === 'administrador' || rol === 'product_owner';

async function datosUsuario(id) {
  const [[u]] = await pool.query('SELECT id, rol, area FROM usuarios WHERE id = ? AND activo = 1', [id]);
  if (!u) throw httpError(401, 'Usuario no encontrado');
  return u;
}

router.get('/', ah(async (req, res) => {
  const { estado } = req.query;
  let where = '', params = [];
  if (estado) { where = 'WHERE i.estado = ?'; params = [opcion(estado, ESTADOS_INCIDENCIA, 'estado')]; }
  const yo = await datosUsuario(req.user.id);
  const [rows] = await pool.query(
    `SELECT i.id, i.titulo, i.descripcion, i.prioridad, i.estado, i.area, i.creada_en, i.resuelta_en,
            n.nombre AS nodo, e.folio AS embarque, ur.nombre AS reportada_por, ua.nombre AS asignada_a, i.asignada_a AS asignada_a_id
       FROM incidencias i
       LEFT JOIN nodos n ON n.id = i.nodo_id
       LEFT JOIN embarques e ON e.id = i.embarque_id
       LEFT JOIN usuarios ur ON ur.id = i.reportada_por
       LEFT JOIN usuarios ua ON ua.id = i.asignada_a
       ${where}
       ORDER BY (i.estado = 'resuelta'), FIELD(i.prioridad, 'alta', 'media', 'baja'), i.creada_en DESC`, params);
  // La interfaz usa este campo para habilitar o no los botones; la regla real se aplica en el PUT.
  res.json(rows.map((r) => ({ ...r, puede_gestionar: nivelDe(yo.rol) >= 2 && (supervisa(yo.rol) || yo.area === r.area) })));
}));

router.post('/', minNivel(2), ah(async (req, res) => {
  const b = req.body || {};
  const yo = await datosUsuario(req.user.id);
  const area = b.area || yo.area;
  if (!area) throw httpError(400, 'Indica el área responsable de la incidencia');
  opcion(area, AREAS, 'area');
  const nodo = b.nodo_id ? uuid(b.nodo_id, 'nodo_id') : null;
  const embarque = b.embarque_id ? uuid(b.embarque_id, 'embarque_id') : null;
  if (nodo) {
    const [[n]] = await pool.query('SELECT COUNT(*) AS n FROM nodos WHERE id = ?', [nodo]);
    if (!n.n) throw httpError(400, 'El nodo indicado no existe');
  }
  if (embarque) {
    const [[n]] = await pool.query('SELECT COUNT(*) AS n FROM embarques WHERE id = ?', [embarque]);
    if (!n.n) throw httpError(400, 'El embarque indicado no existe');
  }
  const id = nuevoId();
  await pool.query(
    `INSERT INTO incidencias (id, titulo, descripcion, prioridad, area, nodo_id, embarque_id, reportada_por) VALUES (?,?,?,?,?,?,?,?)`,
    [id, texto(b.titulo, 'titulo', 150), texto(b.descripcion, 'descripcion', 2000, false),
     opcion(b.prioridad || 'media', PRIORIDADES, 'prioridad'), area, nodo, embarque, req.user.id]);
  res.status(201).json({ id });
}));

// Atender o resolver: solo el área responsable (o quien supervisa todas las áreas).
// Cambiar prioridad o asignar: además se requiere ser coordinador o superior.
router.put('/:id', minNivel(2), ah(async (req, res) => {
  const id = uuid(req.params.id, 'id');
  const b = req.body || {};
  const yo = await datosUsuario(req.user.id);
  const [[inc]] = await pool.query('SELECT id, area FROM incidencias WHERE id = ?', [id]);
  if (!inc) throw httpError(404, 'Incidencia no encontrada');
  if (!supervisa(yo.rol) && yo.area !== inc.area) {
    throw httpError(403, `Esta incidencia corresponde al área de ${inc.area}. Tu área es ${yo.area || 'ninguna'}: solo puedes gestionar incidencias de tu área.`);
  }
  if ((b.prioridad !== undefined || b.asignada_a !== undefined) && nivelDe(yo.rol) < 3) {
    throw httpError(403, 'Solo un coordinador o superior puede cambiar la prioridad o asignar la incidencia');
  }
  const sets = [], params = [];
  if (b.estado !== undefined) {
    opcion(b.estado, ESTADOS_INCIDENCIA, 'estado');
    sets.push('estado = ?'); params.push(b.estado);
    sets.push(b.estado === 'resuelta' ? 'resuelta_en = NOW()' : 'resuelta_en = NULL');
  }
  if (b.prioridad !== undefined) { sets.push('prioridad = ?'); params.push(opcion(b.prioridad, PRIORIDADES, 'prioridad')); }
  if (b.asignada_a !== undefined) {
    if (b.asignada_a !== null) {
      const a = uuid(b.asignada_a, 'asignada_a');
      const [[u]] = await pool.query('SELECT rol, area FROM usuarios WHERE id = ? AND activo = 1', [a]);
      if (!u) throw httpError(400, 'El usuario asignado no existe o está inactivo');
      if (!supervisa(u.rol) && u.area !== inc.area) throw httpError(400, `El usuario asignado debe ser del área de ${inc.area}`);
      sets.push('asignada_a = ?'); params.push(a);
    } else { sets.push('asignada_a = NULL'); }
  }
  if (!sets.length) throw httpError(400, 'No hay campos para actualizar');
  await pool.query(`UPDATE incidencias SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  res.json({ ok: true });
}));

export default router;
