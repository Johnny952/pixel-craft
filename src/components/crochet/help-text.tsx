import type { HelpPart } from "./HelpDialog";

export const IMAGE_HELP: HelpPart[] = [
  {
    label: "Foto y tamaño",
    body: (
      <>
        <p>
          <b>Foto.</b> Elige una foto o usa la cámara. Muévela con un dedo y agrándala con dos.
        </p>
        <p>
          <b>Tamaño y puntada.</b> Elige la puntada y cuántos puntos y filas tendrá la labor.
        </p>
      </>
    ),
  },
  {
    label: "Colores",
    body: (
      <>
        <p>
          <b>Colores.</b> Elige cuántos hilos usar. El patrón se actualiza solo.
        </p>
        <p>
          <b>Retoques.</b> Pinta con un dedo y mueve la vista con dos. Si algo no te gusta, deshaz.
        </p>
      </>
    ),
  },
  {
    label: "Tejer",
    body: (
      <>
        <p>
          <b>Avanza</b> por filas, columnas o grupos. En el ordenador sirven las flechas y la barra
          espaciadora.
        </p>
        <p>
          <b>Tiempo.</b> Con «Empezar» mides cuánto le dedicas.
        </p>
      </>
    ),
  },
  {
    label: "Guardar",
    body: (
      <>
        <p>
          <b>Mis guardados</b>, en el menú, abre cualquier trabajo. Todo se guarda en este
          dispositivo.
        </p>
        <p>
          <b>Llévatelo.</b> Exporta el archivo, o descarga el patrón en PDF o PNG.
        </p>
        <p>
          <b>Sin conexión.</b> Ábrela una vez con internet y añádela a tu pantalla de inicio.
        </p>
      </>
    ),
  },
];

export const FABRIC_HELP: HelpPart[] = [
  {
    label: "Empezar",
    body: (
      <>
        <p>
          <b>Empieza con una base.</b> Elige círculo o rectángulo, el punto y el tamaño.
        </p>
        <p>
          <b>Cambia lo que quieras.</b> Toca un punto del dibujo o elige una vuelta en la lista.
          Puedes cambiar toda la vuelta, cada repetición o un solo punto.
        </p>
      </>
    ),
  },
  {
    label: "Ajustar",
    body: (
      <>
        <p>
          <b>Mira los avisos.</b> Si a una vuelta le sobra o le falta ancho, te decimos cuánto. Es
          una estimación: puedes seguir sin corregirla.
        </p>
        <p>
          <b>Ajusta tu punto.</b> Si tus puntos salen más altos o más bajos de lo habitual, cambia
          «Alto de tu punto».
        </p>
      </>
    ),
  },
];
