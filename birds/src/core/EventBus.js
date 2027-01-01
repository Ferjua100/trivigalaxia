// Emisor global de eventos (singleton) para comunicar módulos sin acoplarlos.
// Eventos documentados en docs/SPEC.md: answer, level:complete, level:fail, enemy:killed,
// block:destroyed, boss:defeated, coins:changed, xp:changed, achievement:unlocked,
// bird:unlocked, settings:changed.

const EventBus = new Phaser.Events.EventEmitter();

export default EventBus;
export { EventBus };
