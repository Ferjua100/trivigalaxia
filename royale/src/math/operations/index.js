// Importa y registra todos los generadores de operaciones. Para añadir uno: crea el archivo y añádelo aquí.
import './multiplication.js';
import './addition.js';
import './subtraction.js';
import './division.js';
import './combined.js';
import './mental.js';
import './fractions.js';
import './decimals.js';
import './word_problem.js';
export { operationRegistry, getOperation, registerOperation, sameAnswer, parseAnswer, fmtNum } from './registry.js';
