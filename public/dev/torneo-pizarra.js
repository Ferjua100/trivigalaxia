// Qué enseña /dev/torneo-pizarra.html: con ?n=, ?paso= o ?panel, un torneo entero (torneo-guion.js); si no, las escenas sueltas (torneo-muestra.js).
const q = new URLSearchParams(location.search);
await import(['n', 'paso', 'panel'].some((key) => q.has(key)) ? './torneo-guion.js' : './torneo-muestra.js');
