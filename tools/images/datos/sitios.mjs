// Dónde está cada sitio de los mapas de puntos (docs/MAPAS.md §4), [longitud, latitud] en grados, con la misma clave que su zona o su punto en maps/claves.mjs.
// Capitales: Natural Earth, dominio público. Cumbres, cabos, parques, volcanes y pasos: coordenadas geográficas (datos de hecho), redondeadas a centésimas.
// `aro` es el radio del aro que cabe con el mapa a 640 de ancho sin pisar al de al lado; `tests/unit/mapas-dibujos.test.js` lo comprueba ya dibujado.
export const SITIOS = {
  // ───────── El mundo ─────────
  'america-capitales': {
    ottawa: [-75.70, 45.42], washington: [-77.01, 38.90], 'ciudad-de-mexico': [-99.13, 19.44], 'la-habana': [-82.37, 23.13], 'santo-domingo': [-69.90, 18.47], kingston: [-76.77, 17.98], 'ciudad-de-guatemala': [-90.53, 14.62], 'san-jose': [-84.09, 9.94], 'ciudad-de-panama': [-79.53, 8.97],
    caracas: [-66.92, 10.50], bogota: [-74.09, 4.60], georgetown: [-58.17, 6.80], quito: [-78.50, -0.21], lima: [-77.05, -12.05], brasilia: [-47.92, -15.78], sucre: [-65.26, -19.04], asuncion: [-57.64, -25.29], 'santiago-de-chile': [-70.67, -33.45], 'buenos-aires': [-58.40, -34.60],
  },
  'asia-capitales': {
    ankara: [32.86, 39.93], bagdad: [44.39, 33.34], teheran: [51.42, 35.67], riad: [46.77, 24.64], mascate: [58.41, 23.61], kabul: [69.18, 34.52], islamabad: [73.17, 33.70], 'nueva-delhi': [77.20, 28.60], katmandu: [85.31, 27.72], daca: [90.41, 23.72], bangkok: [100.52, 13.75], hanoi: [105.85, 21.03],
    'nom-pen': [104.91, 11.55], 'kuala-lumpur': [101.70, 3.17], manila: [120.98, 14.60], pekin: [116.39, 39.93], seul: [127.00, 37.57], tokio: [139.75, 35.69], 'ulan-bator': [106.91, 47.92], astana: [71.43, 51.18], taskent: [69.30, 41.31],
  },
  'africa-capitales': {
    rabat: [-6.84, 34.03], argel: [3.05, 36.76], tunez: [10.18, 36.80], tripoli: [13.18, 32.89], 'el-cairo': [31.25, 30.05], jartum: [32.53, 15.59], 'adis-abeba': [38.70, 9.03], mogadiscio: [45.36, 2.07], nairobi: [36.82, -1.28], kampala: [32.58, 0.32], kinsasa: [15.31, -4.33], luanda: [13.23, -8.84],
    abuya: [7.49, 9.05], acra: [-0.22, 5.55], bamako: [-8.00, 12.65], dakar: [-17.47, 14.72], nuakchot: [-15.98, 18.09], lusaka: [28.28, -15.41], maputo: [32.59, -25.96], pretoria: [28.23, -25.71], windhoek: [17.08, -22.57], antananarivo: [47.52, -18.91],
  },
  'europa-capitales': {
    lisboa: [-9.15, 38.72], madrid: [-3.70, 40.42], paris: [2.35, 48.86], londres: [-0.12, 51.50], dublin: [-6.26, 53.34], bruselas: [4.33, 50.84], amsterdam: [4.91, 52.35], berna: [7.45, 46.95], roma: [12.48, 41.90], berlin: [13.40, 52.52], viena: [16.37, 48.20], praga: [14.42, 50.08], varsovia: [21.01, 52.23],
    budapest: [19.08, 47.50], copenhague: [12.56, 55.68], oslo: [10.75, 59.91], estocolmo: [18.07, 59.33], helsinki: [24.94, 60.17], riga: [24.10, 56.95], vilna: [25.28, 54.68], atenas: [23.73, 37.98], bucarest: [26.10, 44.44], sofia: [23.32, 42.70], zagreb: [15.98, 45.80], kiev: [30.52, 50.45], reikiavik: [-21.93, 64.15],
  },
  'mundo-montanas': { everest: [86.93, 27.99], aconcagua: [-70.01, -32.65], kilimanjaro: [37.35, -3.07], 'mont-blanc': [6.86, 45.83], denali: [-151.01, 63.07], elbrus: [42.44, 43.35], 'monte-cook': [170.14, -43.60] },
  'mundo-estrechos': {
    'estrecho-de-gibraltar': [-5.60, 35.95], 'canal-de-panama': [-79.75, 9.12], 'canal-de-suez': [32.45, 30.60], 'estrecho-de-magallanes': [-70.50, -53.40], 'canal-de-la-mancha': [-1.20, 50.10], 'estrecho-de-malaca': [100.60, 3.00], 'estrecho-del-bosforo': [29.07, 41.12], 'estrecho-de-bab-el-mandeb': [43.35, 12.58],
    'estrecho-de-ormuz': [56.50, 26.55], 'canal-de-mozambique': [41.50, -17.50], 'estrecho-de-cook': [174.50, -41.20], 'estrecho-de-torres': [142.20, -10.10], 'estrecho-de-dinamarca': [-27.00, 66.50], 'cabo-de-buena-esperanza': [18.47, -34.36],
  },
  'mundo-islas': { // un sitio de dentro, para encontrar su costa en el atlas; las tres últimas van con aro
    groenlandia: [-40.00, 72.00], 'isla-de-baffin': [-71.00, 69.00], terranova: [-56.00, 48.70], islandia: [-18.60, 65.00], 'gran-bretana': [-1.90, 52.50], irlanda: [-7.80, 53.20], cuba: [-78.50, 21.70], 'la-espanola': [-71.00, 18.90], madagascar: [46.70, -19.50], 'sri-lanka': [80.70, 7.70], sumatra: [102.00, -0.50],
    java: [110.00, -7.30], borneo: [114.00, 0.50], celebes: [120.20, -2.00], 'nueva-guinea': [141.00, -5.00], honshu: [138.50, 36.20], luzon: [121.20, 16.50], tasmania: [146.60, -42.00], 'isla-norte': [175.80, -38.80], 'isla-sur': [170.50, -43.90],
    'islas-galapagos': [-90.90, -0.60], 'isla-de-pascua': [-109.35, -27.12], 'islas-hawai': [-156.40, 20.40],
  },
  'mundo-husos': { 'los-angeles': [-118.24, 34.05], chicago: [-87.65, 41.85], 'nueva-york': [-74.01, 40.71], 'rio-de-janeiro': [-43.20, -22.91], londres: [-0.12, 51.50], roma: [12.48, 41.90], 'el-cairo': [31.25, 30.05], pekin: [116.39, 39.93], tokio: [139.75, 35.69], sidney: [151.21, -33.87] },
  'polo-norte': { 'polo-norte': [0, 90], 'estrecho-de-bering': [-168.90, 65.90], 'islas-svalbard': [17.00, 78.70] },
  'polo-sur': { 'polo-sur': [0, -90], 'monte-erebus': [167.15, -77.53], 'macizo-vinson': [-85.62, -78.53], 'bases-espanolas': [-60.50, -62.80], 'base-vostok': [106.84, -78.46] },
  // ───────── Europa, España y temáticos ─────────
  'islas-britanicas': { londres: [-0.12, 51.50], edimburgo: [-3.19, 55.95], cardiff: [-3.18, 51.48], belfast: [-5.93, 54.60], dublin: [-6.26, 53.34], 'lago-ness': [-4.45, 57.30], stonehenge: [-1.83, 51.18] },
  'europa-montanas': { 'mont-blanc': [6.86, 45.83], elbrus: [42.44, 43.35], olimpo: [22.35, 40.09], 'ben-nevis': [-5.00, 56.80], aneto: [0.66, 42.63], galdhopiggen: [8.31, 61.64] },
  'espana-parques': {
    'picos-de-europa': [-4.85, 43.19], 'ordesa-y-monte-perdido': [0.03, 42.65], aiguestortes: [0.95, 42.58], 'islas-atlanticas': [-8.90, 42.38], monfrague: [-6.02, 39.82], cabaneros: [-4.49, 39.40], 'tablas-de-daimiel': [-3.70, 39.14], 'sierra-de-guadarrama': [-3.95, 40.82], donana: [-6.45, 37.00], 'sierra-nevada': [-3.28, 37.07],
    'sierra-de-las-nieves': [-5.00, 36.69], 'archipielago-de-cabrera': [2.94, 39.15], teide: [-16.64, 28.27], garajonay: [-17.25, 28.12], 'caldera-de-taburiente': [-17.87, 28.72], timanfaya: [-13.78, 29.00],
  },
  'espana-cabos': {
    'cabo-de-creus': [3.32, 42.32], 'delta-del-ebro': [0.80, 40.70], 'golfo-de-valencia': [0.10, 39.50], 'cabo-de-la-nao': [0.23, 38.73], 'cabo-de-palos': [-0.69, 37.63], 'cabo-de-gata': [-2.19, 36.72], 'punta-de-tarifa': [-5.61, 36.00], 'golfo-de-cadiz': [-6.90, 36.75], 'rias-baixas': [-8.85, 42.38],
    'cabo-de-finisterre': [-9.27, 42.88], 'punta-de-estaca-de-bares': [-7.69, 43.79], 'cabo-de-penas': [-5.85, 43.66], 'cabo-machichaco': [-2.75, 43.46], 'golfo-de-vizcaya': [-3.90, 44.05], 'cabo-de-formentor': [3.21, 39.96],
  },
  'espana-picos': {
    teide: [-16.64, 28.27], mulhacen: [-3.31, 37.05], aneto: [0.66, 42.63], 'monte-perdido': [0.03, 42.68], 'torre-cerredo': [-4.85, 43.20], almanzor: [-5.30, 40.25], penalara: [-3.96, 40.85], moncayo: [-1.84, 41.79], 'pico-de-san-lorenzo': [-2.97, 42.24], javalambre: [-1.03, 40.10],
    'pena-trevinca': [-6.80, 42.24], 'puig-major': [2.80, 39.81], 'pico-de-las-nieves': [-15.57, 27.96], 'roque-de-los-muchachos': [-17.88, 28.75],
  },
  'camino-de-santiago': {
    roncesvalles: [-1.32, 43.01], pamplona: [-1.64, 42.82], estella: [-2.03, 42.67], logrono: [-2.45, 42.47], 'santo-domingo-de-la-calzada': [-2.95, 42.44], burgos: [-3.70, 42.34], fromista: [-4.41, 42.27], sahagun: [-5.03, 42.37], leon: [-5.57, 42.60], astorga: [-6.06, 42.46], ponferrada: [-6.60, 42.55], 'o-cebreiro': [-7.04, 42.71],
    sarria: [-7.41, 42.78], 'santiago-de-compostela': [-8.54, 42.88], finisterre: [-9.26, 42.91],
  },
  'mundo-volcanes': {
    teide: [-16.64, 28.27], etna: [15.00, 37.75], hekla: [-19.67, 63.99], fuji: [138.73, 35.36], krakatoa: [105.42, -6.10], pinatubo: [120.35, 15.14], kilimanjaro: [37.35, -3.07], cotopaxi: [-78.44, -0.68], popocatepetl: [-98.62, 19.02], 'monte-santa-helena': [-122.19, 46.20], 'mauna-loa': [-155.60, 19.48],
    villarrica: [-71.93, -39.42], erebus: [167.15, -77.53], ruapehu: [175.57, -39.28], kliuchevskoi: [160.64, 56.06],
  },
  'vuelta-al-mundo': {
    'sanlucar-de-barrameda': [-6.35, 36.78], 'islas-canarias': [-16.00, 28.20], 'bahia-de-rio-de-janeiro': [-43.15, -22.90], 'rio-de-la-plata': [-56.50, -35.30], 'estrecho-de-magallanes': [-70.50, -53.40], 'isla-de-guam': [144.80, 13.45], 'islas-filipinas': [123.95, 10.30], 'islas-molucas': [127.40, 0.70],
    'isla-de-timor': [125.30, -9.00], 'cabo-de-buena-esperanza': [18.47, -34.36], 'islas-de-cabo-verde': [-23.60, 15.10],
  },
  'animales-del-mundo': {
    canguro: [133.00, -25.00], panda: [104.00, 31.00], tigre: [79.00, 22.50], leon: [35.00, -3.00], gorila: [15.00, 0.50], dromedario: [10.00, 25.50], camello: [104.00, 45.00], orangutan: [114.00, 0.50], reno: [24.00, 68.50], 'oso-polar': [-90.00, 75.00], alce: [-110.00, 58.00], bisonte: [-101.00, 42.00], 'tortuga-gigante': [-90.90, -0.60],
    llama: [-71.00, -15.00], perezoso: [-58.00, -3.50], pinguino: [20.00, -72.00],
  },
};
/** Ruta de la primera vuelta al mundo (1519-1522), en orden. Entre dos sitios, lo justo para no pisar tierra. Al pasar de −169 a 191 se corta por el borde del mapa. */
export const RUTA_VUELTA = [[-6.35, 36.78], [-16, 28.2], [-20, 15], [-22, 5], [-34, -8], [-39, -20], [-43.15, -22.9], [-50, -30], [-55.5, -35.6], [-62, -42.5], [-66.5, -49.6], [-68.3, -52.4], [-70.5, -53.4], [-75, -52.6], [-77, -45], [-85, -32], [-110, -20], [-140, -13], [-169, 2], [-190, 10], [-215.2, 13.45], [-228, 11.5], [-236.05, 10.3], [-239, 7],
  [-245, 5.2], [-240, 5], [-235, 4], [-232.6, 0.7], [-232, -5], [-234.7, -9], [-250, -15], [-280, -31], [-305, -38], [-330, -38], [-341.53, -35.5], [-350, -25], [-366, -10], [-377, 3], [-381, 12], [-383.6, 15.1], [-385, 25], [-380, 36], [-370, 37], [-366.35, 36.78]];
