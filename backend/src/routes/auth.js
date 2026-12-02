import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { pool } from '../db.js';
import { ah, httpError } from '../utils.js';
import { autenticar } from '../middleware/auth.js';

const router = Router();

// ---- Bloqueo por intentos fallidos ----
// Tras 3 intentos fallidos con el mismo correo desde la misma IP, el acceso se bloquea 15 minutos.
// Solo cuentan los intentos fallidos; un inicio de sesión correcto reinicia el contador.
const MAX_INTENTOS = Number(process.env.RATE_LIMIT_LOGIN || 3);
const VENTANA_MIN = 15;
const claveLogin = (req) => `${req.ip}|${String(req.body?.correo ?? '').trim().toLowerCase()}`;
const mensajeBloqueo = `Demasiados intentos fallidos. El acceso quedó bloqueado: espera ${VENTANA_MIN} minutos antes de volver a intentar.`;

const limitarLogin = rateLimit({
  windowMs: VENTANA_MIN * 60 * 1000,
  limit: MAX_INTENTOS,
  keyGenerator: claveLogin,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: mensajeBloqueo }
});
// Freno adicional por IP (contra quien prueba muchos correos distintos desde un mismo equipo)
const limitarLoginIP = rateLimit({
  windowMs: VENTANA_MIN * 60 * 1000,
  limit: MAX_INTENTOS * 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: mensajeBloqueo }
});

// Hash falso: se compara aunque el usuario no exista para que el tiempo de respuesta sea parecido
// y no se pueda saber qué correos están registrados.
const HASH_FALSO = bcrypt.hashSync('contrasena-falsa-para-igualar-tiempos', 10);

router.post('/login', limitarLoginIP, limitarLogin, ah(async (req, res) => {
  const { correo, password } = req.body || {};
  if (typeof correo !== 'string' || typeof password !== 'string' || !correo || !password) {
    throw httpError(400, 'Correo y contraseña son obligatorios');
  }
  const [rows] = await pool.query(
    'SELECT id, nombre, correo, password_hash, rol, area FROM usuarios WHERE correo = ? AND activo = 1', [correo.trim().toLowerCase()]);
  const u = rows[0];
  let ok = false;
  try { ok = await bcrypt.compare(password, u ? u.password_hash : HASH_FALSO) && !!u; } catch { ok = false; }
  if (!ok) {
    const quedan = req.rateLimit?.remaining;
    if (quedan === 0) throw httpError(401, `Credenciales inválidas. Agotaste tus ${MAX_INTENTOS} intentos: el acceso se bloquea ${VENTANA_MIN} minutos.`);
    if (Number.isInteger(quedan)) throw httpError(401, `Credenciales inválidas. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`} antes del bloqueo de ${VENTANA_MIN} minutos.`);
    throw httpError(401, 'Credenciales inválidas');
  }
  await limitarLogin.resetKey(claveLogin(req)); // acceso correcto: se reinicia el contador de este correo
  const user = { id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol, area: u.area };
  const token = jwt.sign({ id: u.id, nombre: u.nombre, rol: u.rol }, process.env.JWT_SECRET, { expiresIn: '8h', algorithm: 'HS256' });
  res.json({ token, user });
}));

router.get('/me', autenticar, ah(async (req, res) => {
  const [rows] = await pool.query('SELECT id, nombre, correo, rol, area FROM usuarios WHERE id = ? AND activo = 1', [req.user.id]);
  if (!rows[0]) throw httpError(401, 'Usuario no encontrado');
  res.json(rows[0]);
}));

export default router;
