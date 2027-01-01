// Zona de adultos › Cuentas › «Crear cuentas»: las de toda una clase de una vez (docs/CONTROL.md §1.5 bis, docs/API.md §17.2).
//
//   check()   lo que se enseña antes de crear: usuario y contraseña de cada uno, con sus avisos. No guarda nada.
//   create()  todas o ninguna. Repetir la misma petición (doble clic, conexión cortada) devuelve las que ya se crearon.
//
// Cada cuenta nace dentro de la clase, con su «nombre en clase» y la contraseña a la vista en Cuentas, como las de «Poner nueva».
// Ni nombres ni contraseñas van al registro.
import { randomBytes } from 'node:crypto';
import { DEFAULT_EQUIPPED } from '../../../shared/catalog.js';
import { ACCOUNT, GROUPS } from '../../../shared/constants.js';
import { proposePassword } from '../../../shared/passwords.js';
import { readNames, shortNames, usernameBase, usernameOptions } from '../../lib/classNames.js';
import { errors, isAppError } from '../../lib/errors.js';
import { normalizeUsername } from '../../lib/profanity.js';
import { assertTeacher } from '../groups/common.js';

const PASSWORD_MAX = 15;       // «luna-azul-47»: las que escribe un niño de 3.º, más cortas que las demás
const quoted = (text) => `«${text}»`;

/** @param {object} ctx @param {{ inTurn: (job: () => Promise<any>) => Promise<any>, parsePassword: (value: unknown) => string, adultRequired: (reason: string) => Error }} adults */
export function createNewAccounts(ctx, { inTurn, parsePassword, adultRequired }) {
  const users = () => ctx.services.users;
  const groups = () => ctx.services.groups;
  const visible = () => ctx.auth.visiblePasswords;

  /** El mensaje del error si `job` no lo admite. */
  function refusal(job) {
    try { job(); return null; } catch (err) { if (!isAppError(err)) throw err; return err.message; }
  }

  function newUsername(name, used) {
    const free = (base) => {
      for (const username of usernameOptions(base)) {
        if (used.has(normalizeUsername(username))) continue;
        const { available, reason } = users().usernameAvailability(username);
        if (available) return username;
        if (reason !== 'taken') return null;
      }
      return null;
    };
    return free(usernameBase(name)) ?? free('alumno');
  }

  /** Pone lo que falte y dice qué le pasa a cada una: 'error' no deja crearlas; 'warn' solo avisa. */
  function review(groupId, rows) {
    const inClass = new Set(groups().members(groupId).filter((m) => m.alias).map((m) => normalizeUsername(m.alias)));
    const short = shortNames(rows.map((row) => row.alias));
    const times = (key, of) => Map.groupBy(rows.filter((row) => row[key]), (row) => of(row[key]));
    const aliases = times('alias', normalizeUsername);
    const used = new Set(rows.filter((row) => row.username).map((row) => normalizeUsername(row.username)));
    const passwords = visible().all();
    for (const row of rows) if (row.password) passwords.add(row.password);
    for (const row of rows) {
      if (!row.username) { row.username = newUsername(row.alias, used); used.add(normalizeUsername(row.username)); }
      if (!row.password) { row.password = proposePassword(passwords, PASSWORD_MAX); passwords.add(row.password); }
    }
    const usernames = times('username', normalizeUsername), samePassword = times('password', String);
    return rows.map((row, i) => {
      const issues = [], add = (field, level, reason, message) => issues.push({ field, level, reason, message });
      const name = normalizeUsername(row.alias);
      const wrong = row.alias ? refusal(() => groups().parseAlias(row.alias)) : 'Falta el nombre.';
      if (wrong) add('alias', 'error', 'invalid', row.alias.length > GROUPS.aliasMax ? `Es demasiado largo: caben ${GROUPS.aliasMax} letras.` : wrong);
      else if (aliases.get(name).length > 1) add('alias', 'warn', 'repeated', `${quoted(row.alias)} está repetido. Si son dos personas, pon algo que las distinga.`);
      else if (inClass.has(name) || (short[i] && inClass.has(normalizeUsername(short[i])))) add('alias', 'warn', 'in_class', `Ya hay ${quoted(inClass.has(name) ? row.alias : short[i])} en la clase. Si es la misma persona, quita esta fila.`);
      if (short[i]) add('alias', 'warn', 'surname', 'Parece que lleva apellidos: mejor sin ellos.');
      const taken = users().usernameAvailability(row.username);
      if (!taken.available) add('username', 'error', taken.reason, taken.reason === 'taken' ? 'Ese usuario ya existe en el juego.' : taken.message);
      else if (usernames.get(normalizeUsername(row.username)).length > 1) add('username', 'error', 'repeated', 'Dos alumnos no pueden tener el mismo usuario.');
      const badPassword = refusal(() => parsePassword(row.password));
      if (badPassword) add('password', 'error', 'invalid', badPassword);
      else if (samePassword.get(row.password).length > 1) add('password', 'error', 'repeated', 'Otro alumno de la lista tiene la misma.');
      return { ...row, short: short[i], issues };
    });
  }

  function roomIn(group, n) {
    const room = GROUPS.maxMembers - group.memberCount;
    if (n > room) {
      throw errors.conflict(`Son ${n} nombres y en esta clase ${room === 1 ? 'solo cabe uno más' : room ? `caben ${room} más` : 'ya no cabe nadie más'} (${GROUPS.maxMembers} como mucho).`, { reason: 'group_full', max: GROUPS.maxMembers });
    }
  }

  /**
   * @param {{ id: number, isTeacher: boolean }} user
   * @param {{ groupId: number, text?: string, accounts?: Array<{ alias: string, username: string, password: string }> }} input `text`: la lista recién
   *   pegada; `accounts`: la misma, ya retocada (lo que venga vacío se propone)
   * @returns {{ accounts: Array<{ alias, username, password, short: string|null, issues: Array<{ field, level, reason, message }> }>, skipped: string[] }}
   *   `skipped`: nombres que ya están en la clase tal cual (se ha vuelto a pegar la lista entera)
   */
  function check(user, { groupId, text, accounts }) {
    assertTeacher(user);
    const group = groups().requireOwned(user.id, groupId);
    // Se cortó la conexión justo al crearlas y se vuelve a pulsar: no hay nada que corregir.
    if (accounts && alreadyCreated(groupId, accounts)) return { accounts: accounts.map((row) => ({ ...row, short: null, issues: [] })), skipped: [] };
    let rows = accounts, skipped = [];
    if (!rows) {
      const names = readNames(text), inClass = new Set(groups().members(groupId).map((m) => normalizeUsername(m.alias ?? '')));
      skipped = names.filter((name) => inClass.has(normalizeUsername(name)));
      rows = names.filter((name) => !inClass.has(normalizeUsername(name))).map((alias) => ({ alias, username: '', password: '' }));
      if (!rows.length) throw errors.validation(skipped.length ? 'Todos esos nombres ya están en la clase.' : 'No hay ningún nombre. Escribe o pega uno en cada línea.', { field: 'text' });
    }
    roomIn(group, rows.length);
    return { accounts: review(groupId, rows), skipped };
  }

  /** Las cuentas de una petición que ya se hizo entera, o null: mismos usuarios, en esta clase y con esas contraseñas. */
  function alreadyCreated(groupId, accounts) {
    const members = new Set(groups().memberIds(groupId));
    const found = accounts.map((row) => users().getByUsername(row.username));
    return found.every((account, i) => account && members.has(account.id) && visible().read(account.id) === accounts[i].password) ? found.map(({ id }) => id) : null;
  }

  /**
   * @param {{ id: number, isTeacher: boolean }} user
   * @param {{ groupId: number, grade?: number, accounts: Array<{ alias: string, username: string, password: string }> }} input `grade`: solo se usa si la clase no tiene curso
   * @param {{ alive?: () => boolean }} [from] alive: el de requireSession()
   * @returns {Promise<{ userIds: number[] }>} en el orden de la lista
   */
  async function create(user, { groupId, grade, accounts }, { alive = () => true } = {}) {
    /** Se mira antes de calcular nada y otra vez al guardar: mientras tanto ha podido cambiar cualquier cosa. */
    const ready = () => {
      assertTeacher(users().getById(user.id));
      const group = groups().requireOwned(user.id, groupId), userIds = alreadyCreated(groupId, accounts);
      if (userIds) return { userIds };
      if (!visible().available()) throw errors.conflict('Ahora mismo no se pueden guardar contraseñas para volver a verlas, así que no se ha creado ninguna cuenta. Avisa a quien gestiona el servidor.', { reason: 'no_password_key' });
      if (!(group.grade ?? grade)) throw errors.validation('Elige el curso.', { field: 'grade' });
      roomIn(group, accounts.length);
      if (review(groupId, accounts.map((row) => ({ ...row }))).some(({ issues }) => issues.some(({ level }) => level === 'error'))) {
        throw errors.validation('Hay algo que corregir en la lista. No se ha creado ninguna cuenta.', { field: 'accounts', reason: 'accounts' });
      }
      return { grade: group.grade ?? grade };
    };
    const before = ready();
    if (before.userIds) return before;
    const hashes = [];
    for (const { password } of accounts) {
      hashes.push(await inTurn(() => ctx.auth.passwords.hash(password)));
      if (!alive()) throw adultRequired('invalid');
    }
    // Nacen sin código de recuperación: nadie lo sabría. Si el alumno olvida la contraseña, está en Cuentas.
    const recoveryHash = await inTurn(() => ctx.auth.passwords.hash(randomBytes(32).toString('base64url')));
    if (!alive()) throw adultRequired('invalid');
    const done = ctx.tx(() => {
      const now = ready();
      if (now.userIds) return now;
      const userIds = accounts.map(({ username, password }, i) => {
        const { id } = users().create({ username, passwordHash: hashes[i], recoveryHash, grade: now.grade, avatar: DEFAULT_EQUIPPED.avatar });
        visible().save(id, password);
        return id;
      });
      groups().addNew(user.id, groupId, accounts.map(({ alias }, i) => ({ userId: userIds[i], alias })));
      return { userIds, isNew: true };
    });
    if (done.isNew) ctx.log.info(`Zona de adultos: ${done.userIds.length} ${done.userIds.length === 1 ? 'cuenta de alumno creada' : 'cuentas de alumno creadas'} desde la pestaña Cuentas.`);
    return { userIds: done.userIds };
  }

  return { check, create, LIMITS: { text: 10_000, accounts: GROUPS.maxMembers, username: 40, password: ACCOUNT.passwordMax + 1 } };
}
