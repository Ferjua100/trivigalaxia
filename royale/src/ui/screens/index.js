// Registro de pantallas. Para añadir una pantalla: crea el módulo y regístralo aquí.
import home from './home.js';
import play from './play.js';
import battle from './battle.js';
import results from './results.js';
import cards from './cards.js';
import decks from './decks.js';
import towerTroops from './towerTroops.js';
import arenas from './arenas.js';
import arenaRace from './arenaRace.js';
import shop from './shop.js';
import chests from './chests.js';
import chestOpen from './chestOpen.js';
import missions from './missions.js';
import achievements from './achievements.js';
import profile from './profile.js';
import customize from './customize.js';
import training from './training.js';
import mathChallenge from './mathChallenge.js';
import mathStats from './mathStats.js';
import daily from './daily.js';
import settings from './settings.js';
import teacher from './teacher.js';
import trophyRoad from './trophyRoad.js';
import competitive from './competitive.js';
import touchdown from './touchdown.js';
import touchdownBattle from './touchdownBattle.js';
import touchdownResults from './touchdownResults.js';
import online from './online.js';
import onlineBattle from './onlineBattle.js';
import clan from './clan.js';
import clanWarDecks from './clanWarDecks.js';
import onlineRoad from './onlineRoad.js';
import events from './events.js';
import draft from './draft.js';
import onlineLeague from './onlineLeague.js';
import duoBattle from './duoBattle.js';
import duoRoad from './duoRoad.js';

export const screens = new Map([
  home, play, battle, results, cards, decks, towerTroops, arenas, arenaRace, shop, chests, chestOpen,
  missions, achievements, profile, customize, training, mathChallenge, mathStats, daily, settings, teacher, trophyRoad, competitive,
  touchdown, touchdownBattle, touchdownResults, online, onlineBattle, clan, clanWarDecks, onlineRoad, events, draft, onlineLeague, duoBattle, duoRoad,
].map((s) => [s.id, s]));
