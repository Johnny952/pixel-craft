import type { StitchId } from "./types";

/** `approved` solo pasa a true cuando alguien ha visto el video entero. */
export type Video = { id: string; title: string; channel: string; approved: boolean };
export type Lesson = { use: string; steps: string[]; videos: Video[] };

const video = (id: string, title: string, channel: string): Video => ({
  id,
  title,
  channel,
  approved: false,
});

// Puff, piña y bodoque comparten fila en la investigación (docs/diseno-de-tejidos.md).
const relief = (): Video[] => [
  video("i4bFOwoBipU", "Puff, piña y bodoque (diferencias entre los tres)", "Patronarte"),
  video("P5fPYma75xc", "Puff, piña y bodoque", "Gloriarte"),
];

/** La ficha de cada punto y sus videos. Esta es la única lista de videos de la app. */
export const LESSONS: Record<StitchId, Lesson> = {
  cadena: {
    use: "Es el comienzo de casi todo: forma la base, sube de una vuelta a la siguiente y deja huecos en los calados.",
    steps: [
      "Haz un nudo corredizo, mete el ganchillo en el lazo y ajústalo sin apretar.",
      "Echa hebra: pasa el hilo por encima del ganchillo, de atrás hacia delante.",
      "Saca la hebra a través de la lazada del ganchillo. Ya tienes 1 cadena.",
      "Repite hasta tener las que necesites, sin contar el nudo ni la lazada del ganchillo.",
    ],
    videos: [
      video("IUHgtRz8gAs", "Cadena (cadeneta) (clase 1, incluye el nudo inicial)", "Lauyarniverse"),
      video("OS_vGCLp1EY", "Cadena (cadeneta)", "Tejiendo con Noe"),
    ],
  },
  raso: {
    use: "Casi no da altura: sirve para cerrar una vuelta, unir piezas, rematar bordes o desplazarte sin crecer.",
    steps: [
      "Clava el ganchillo en el punto, pasando bajo las dos hebras de su cabeza.",
      "Echa hebra y sácala a través del punto.",
      "Sigue tirando y pásala también por la lazada del ganchillo, de una sola vez.",
    ],
    videos: [
      video("UoO99kHoFKQ", "Punto raso", "maguilu_escueladetejido"),
      video("9I3YvTvdXfo", "Punto raso", "Katia Yarns & Fabrics"),
    ],
  },
  bajo: {
    use: "Da un tejido tupido y firme: es el habitual en amigurumis, cestas y bordes.",
    steps: [
      "Clava el ganchillo en el punto.",
      "Echa hebra y sácala: quedan 2 lazadas en el ganchillo.",
      "Echa hebra y pásala por las 2 lazadas.",
      "Al empezar una vuelta con este punto, sube antes con 1 cadena.",
    ],
    videos: [
      video("G5TpOxfi91U", "Punto bajo", "Crochet con Lillo"),
      video("ahTgXmh0Sp4", "Punto bajo", "Katia Yarns & Fabrics"),
    ],
  },
  medio: {
    use: "Queda entre el bajo y el alto: abriga, no deja casi huecos y avanza con buen ritmo en gorros y prendas.",
    steps: [
      "Echa hebra antes de clavar.",
      "Clava el ganchillo en el punto.",
      "Echa hebra y sácala: quedan 3 lazadas en el ganchillo.",
      "Echa hebra y pásala por las 3 lazadas de una vez.",
      "Al empezar una vuelta con este punto, sube antes con 2 cadenas.",
    ],
    videos: [
      video("PXt9obwiBwU", "Punto medio alto", "maguilu_escueladetejido"),
      video("TwQzSA6xnEM", "Punto medio alto", "marcetejeycrea"),
    ],
  },
  alto: {
    use: "Crece rápido y queda suelto: es la base de mantas, chales, cuadrados y muchos calados.",
    steps: [
      "Echa hebra antes de clavar.",
      "Clava el ganchillo en el punto.",
      "Echa hebra y sácala: quedan 3 lazadas en el ganchillo.",
      "Echa hebra y pásala por las 2 primeras lazadas: quedan 2.",
      "Echa hebra y pásala por las 2 que quedan.",
      "Al empezar una vuelta con este punto, sube antes con 3 cadenas.",
    ],
    videos: [
      video("1O_IOGUXv5I", "Punto alto (clase 4)", "CREAR CON ALMA"),
      video("cf0rHSfDEnU", "Punto alto", "Tejidos por mi para vos"),
    ],
  },
  doble: {
    use: "Más alto y abierto que el alto: para calados, chales ligeros y las puntas largas de flores y estrellas.",
    steps: [
      "Echa hebra 2 veces antes de clavar.",
      "Clava el ganchillo en el punto.",
      "Echa hebra y sácala: quedan 4 lazadas en el ganchillo.",
      "Echa hebra y pásala por las 2 primeras lazadas: quedan 3.",
      "Echa hebra y pásala por las 2 siguientes: quedan 2.",
      "Echa hebra y pásala por las 2 últimas.",
      "Al empezar una vuelta con este punto, sube antes con 4 cadenas.",
    ],
    videos: [
      video("3g2489K5z4E", "Punto alto doble", "maguilu_escueladetejido"),
      video("IDiPUa5Bc9U", "Punto alto doble (lección 6)", "Moda a Crochet"),
    ],
  },
  v: {
    use: "Abre huecos en forma de V: da calados ligeros para chales y prendas, y aumenta puntos al usarlo.",
    steps: [
      "Teje 1 alto, después 1 cadena y después otro alto en el mismo sitio.",
      "La cadena del centro deja un hueco: en la vuelta siguiente puedes tejer dentro de él.",
      "Al empezar una vuelta con este punto, sube antes con 3 cadenas, que no cuentan como punto.",
    ],
    videos: [video("hBtvRdbHKD8", "Punto V", "Lanas y ovillos")],
  },
  abanico: {
    use: "Forma ondas en abanico: es típico de bordes, puntillas y calados.",
    steps: [
      "Teje 1 alto en el punto donde va el abanico.",
      "Sigue hasta tener 5 altos clavados en ese mismo punto.",
      "Acomoda los altos para que se abran en abanico, sin apretar la base.",
      "Al empezar una vuelta con este punto, sube antes con 3 cadenas, que no cuentan como punto.",
    ],
    videos: [
      video("blFPX9lCFcY", "Abanico", "AnnCrochet"),
      video("xCCDBFxnGVY", "Abanico", "Handwork diy"),
    ],
  },
  picot: {
    use: "Un piquito decorativo para rematar bordes y dar textura.",
    steps: [
      "Teje 1 bajo en el punto.",
      "Haz 3 cadenas.",
      "Clava en la cabeza de ese bajo y cierra con 1 punto raso: queda el piquito encima.",
      "Al empezar una vuelta con este punto, sube antes con 1 cadena.",
    ],
    videos: [
      video("VALowxuHzmE", "Picot", "Mua Carmen"),
      video("QtCf-PaX-3w", "Picot", "melonchillo"),
    ],
  },
  puff: {
    use: "Un bulto mullido y suave: da relieve a mantas, cojines y flores.",
    steps: [
      "Echa hebra, clava en el punto y saca una lazada larga, hasta la altura de un alto.",
      "Repite 4 veces más en el mismo punto, dejando todas las lazadas igual de largas.",
      "Echa hebra y pásala de una vez por todas las lazadas del ganchillo.",
      "Cierra con 1 cadena apretada, que no se cuenta como punto.",
      "Al empezar una vuelta con este punto, sube antes con 3 cadenas.",
    ],
    videos: relief(),
  },
  pina: {
    use: "Un relieve redondo y muy marcado que sobresale del tejido: para dibujar motivos con volumen.",
    steps: [
      "Teje 5 altos en el mismo punto.",
      "Saca el ganchillo del lazo sin deshacerlo.",
      "Clávalo de delante hacia atrás en la cabeza del primero de los 5 altos.",
      "Recoge el lazo suelto y pásalo a través de esa cabeza para juntar los altos.",
      "Si queda flojo, asegúralo con 1 cadena, que no se cuenta como punto.",
      "Al empezar una vuelta con este punto, sube antes con 3 cadenas.",
    ],
    videos: relief(),
  },
};
