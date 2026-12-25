// «8,50 €», «20 %» o «13,4 s» no se parten entre dos líneas: la cifra se queda con su signo. Solo para pintar; lo que se compara o se lee en voz alta es el texto de siempre.
export const juntas = (text) => String(text ?? '').replace(/(\d) (?=(?:[€%]|h|min|s|km|m|cm|kg|g|l|cl|ml)(?![\p{L}\d]))/gu, '$1\u00a0');
