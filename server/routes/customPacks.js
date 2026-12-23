// Paquetes de profe: CRUD, preguntas, importar/exportar JSON y CSV, duplicar y ponerlos en la tienda. Lógica en
// services/customPacks.js, que comprueba en cada operación que quien crea o cambia algo sea profe. Leer, descargar y
// borrar los suyos lo puede hacer también un alumno que tuviera paquetes de antes.
// La validación fina de textos y preguntas la hace el servicio (services/custom/validate.js).
import express, { Router } from 'express';
import { v } from '../lib/validate.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 120 };       // altas/cambios de preguntas por usuario y minuto
const IMPORT_LIMIT = { windowMs: 600_000, max: 40 };      // importaciones por usuario cada 10 minutos
// Un paquete de 200 preguntas largas no cabe en los 100 kB del JSON normal: el archivo se puede enviar
// tal cual como texto (text/plain o text/csv) y las opciones en la query.
const RAW_FILE_LIMIT = '512kb';
const FORMATS = ['json', 'csv'];

export default function register(ctx) {
  const router = Router();
  const service = () => ctx.services.customPacks;
  router.use(ctx.auth.requireAuth);

  const packId = (req) => v.id(req.params.id, 'paquete', { field: 'id' });
  const questionId = (req) => v.id(req.params.questionId, 'pregunta', { field: 'questionId' });
  const limitWrites = (req, res, next) => { ctx.limiter.consume('custom-write', req.user.id, WRITE_LIMIT); next(); };
  const limitImports = (req, res, next) => { ctx.limiter.consume('custom-import', req.user.id, IMPORT_LIMIT); next(); };
  const rawFile = express.text({ type: ['text/plain', 'text/csv'], limit: RAW_FILE_LIMIT });

  /** Opciones de importación: del cuerpo JSON { format, data, ... } o, si el archivo viene como texto, de la query. */
  function importOptions(req) {
    const raw = typeof req.body === 'string';
    const source = raw ? req.query : v.object(req.body);
    const flag = (value, name) => v.boolean(value, name, { default: false, coerce: raw, field: name });
    return {
      format: v.oneOf(source.format, 'formato', FORMATS, { field: 'format' }),
      mode: v.oneOf(source.mode, 'modo', ['append', 'replace'], { default: 'append', field: 'mode' }),
      onlyValid: flag(source.onlyValid, 'onlyValid'),
      dryRun: flag(source.dryRun, 'dryRun'),
      data: raw ? req.body : source.data,
    };
  }

  router.get('/', (req, res) => {
    res.json({ packs: service().list(req.user.id), canEdit: req.user.isTeacher, ...service().options() });
  });

  router.post('/', limitWrites, (req, res) => {
    res.json({ pack: service().create(req.user.id, v.object(req.body)) });
  });

  // Crea un paquete nuevo a partir de un JSON exportado o de un CSV con nombre (va antes de '/:id' para que
  // no se confunda). Mismas opciones que /:id/import (salvo `mode`) más los datos del paquete.
  router.post('/import', limitImports, rawFile, (req, res) => {
    const raw = typeof req.body === 'string';
    const source = raw ? req.query : v.object(req.body);
    const flag = (value, name) => v.boolean(value, name, { default: false, coerce: raw, field: name });
    // En la URL los colores van separados por comas (?colors=%23112233,%23445566,%23778899).
    const colors = raw && typeof source.colors === 'string' ? source.colors.split(',') : source.colors;
    res.json(service().createFromExport(req.user.id, raw ? req.body : source.data, {
      format: v.oneOf(source.format, 'formato', FORMATS, { default: raw && req.is('text/csv') ? 'csv' : 'json', field: 'format' }),
      onlyValid: flag(source.onlyValid, 'onlyValid'),
      dryRun: flag(source.dryRun, 'dryRun'),
      meta: { name: source.name, description: source.description, emoji: source.emoji, colors, style: source.style },
    }));
  });

  router.get('/:id', (req, res) => {
    res.json({ pack: service().get(req.user.id, packId(req)) });
  });

  router.patch('/:id', limitWrites, (req, res) => {
    res.json({ pack: service().update(req.user.id, packId(req), v.object(req.body)) });
  });

  // Ponerlo en la tienda (o quitarlo) y su precio: { on, price }.
  router.put('/:id/store', limitWrites, (req, res) => {
    res.json({ pack: service().setStore(req.user.id, packId(req), v.object(req.body)) });
  });

  router.delete('/:id', (req, res) => {
    res.json(service().remove(req.user.id, packId(req)));
  });

  router.post('/:id/duplicate', limitWrites, (req, res) => {
    res.json({ pack: service().duplicate(req.user.id, packId(req)) });
  });

  router.post('/:id/questions', limitWrites, (req, res) => {
    res.json(service().addQuestion(req.user.id, packId(req), v.object(req.body)));
  });

  router.post('/:id/questions/reorder', limitWrites, (req, res) => {
    const order = v.array(v.object(req.body).order, 'orden', { max: service().LIMITS.maxQuestions, field: 'order', of: (id, name) => v.int(id, name, { min: 1, field: 'order' }) });
    res.json({ pack: service().reorder(req.user.id, packId(req), order) });
  });

  router.put('/:id/questions/:questionId', limitWrites, (req, res) => {
    res.json(service().updateQuestion(req.user.id, packId(req), questionId(req), v.object(req.body)));
  });

  router.delete('/:id/questions/:questionId', (req, res) => {
    res.json(service().removeQuestion(req.user.id, packId(req), questionId(req)));
  });

  router.post('/:id/import', limitImports, rawFile, (req, res) => {
    res.json(service().importQuestions(req.user.id, packId(req), importOptions(req)));
  });

  router.get('/:id/export', (req, res) => {
    const format = v.oneOf(req.query.format, 'formato', FORMATS, { default: 'json', field: 'format' });
    const file = service().exportPack(req.user.id, packId(req), format);
    // El cliente avisa al profe si alguna pregunta ha perdido su imagen o su sonido al descargar.
    res.set({ 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename="${file.filename}"`, 'X-Images-Lost': String(file.imagesLost), 'X-Sounds-Lost': String(file.soundsLost) }).send(file.body);
  });

  return { path: '/custom-packs', router };
}
