// Qué enseña /dev/torneo.html: con ?ver=, las escenas y las piezas sueltas (torneo-muestra.js); si no, las pantallas de quien juega y un torneo entero.
await import(new URLSearchParams(location.search).has('ver') ? './torneo-muestra.js' : './torneo-sala.js');
