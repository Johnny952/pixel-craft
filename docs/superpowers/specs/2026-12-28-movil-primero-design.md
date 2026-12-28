# Punto a Punto, pensado primero para el celular

Fecha: 2026-12-28. Estado: aprobado por Johnny el 2026-12-28.

Lo marcado **(P)** es una propuesta de quien escribe este documento, no algo que
Johnny haya pedido o visto. Lo demás lo pidió Johnny o lo aprobó sobre los bocetos.

## Qué se quiere y por qué

"La idea es poder tejer en cualquier momento y un celular se lleva a todos lados."

Hoy la app está hecha para escritorio y en el celular se apila. En una pantalla de
390 px de ancho, el paso de tejer muestra la instrucción a unos 890 px del inicio y
el botón "Siguiente" a unos 980 px: hay que desplazarse para dar cada paso. La
página de diseño de tejidos mide unos 2.400 px.

Johnny quiere:

1. Un menú de entrada con el tipo de tejido: desde una imagen, punto por punto, o
   cargar algo guardado.
2. Diseñar por pasos; el último es avanzar por el tejido.
3. Todo lo necesario en pantalla, sin desplazarse, "en especial en la parte de
   avanzar en el tejido en sí".

## Metas

- Retomar el tejido con un toque desde que se abre la app.
- Dar todos los pasos de una vuelta con una mano, sin desplazar la página.
- Hacer en el celular todo lo que hoy se hace en escritorio, en los dos modos.
- Los datos guardados y los archivos exportados de hoy siguen abriendo.

## Lo que no entra

- Rehacer el escritorio: conserva sus paneles laterales y solo cambia lo que se
  nombra en "Escritorio".
- Cuentas, nube o sincronizar entre aparatos.
- Cambiar el cálculo del patrón, la mecánica de los puntos o el orden de lectura.
- Puntos, plantillas o funciones de tejido nuevas.
- Control por voz (`/prueba-voz` queda como está).

## Lo que lo haría un fracaso

- Que al tejer haya que desplazar la página, o que "Siguiente" cambie de lugar.
- Perder retoques o avance sin haberlo aceptado.
- Que algo de hoy ya no se pueda hacer en el celular.
- Que editar se sienta lento en el celular (ya era un límite del diseño de tejidos).

## Límites

- Todo en el navegador, con IndexedDB, y sin conexión después de la primera visita.
- El cálculo de imagen, puntos y orden vive en `src/lib/crochet` y se compila en su
  Web Worker; el dibujo y sus controles, en `src/components/crochet`.
- Los colores de la interfaz salen de `src/styles.css`; textos en español.
- No se tocan `supabase/migrations/`, `drizzle/` ni archivos generados.
- La rama publicada debe funcionar siempre, porque Lovable la sincroniza.

## Enfoques considerados

- **A. Dibujo siempre arriba y controles abajo, en pestañas cortas.** Se ve el
  efecto de cada cambio. A cambio, cada pestaña muestra pocos controles.
- **B. Una pantalla completa por pregunta, como un asistente.** Muy claro la primera
  vez; lento para corregir, porque el dibujo no está a la vista.
- **C. Dibujo a pantalla completa y controles en hojas que suben.** Da más espacio
  al dibujo; esconde los controles y cada cambio cuesta más toques.

Johnny eligió **A**, tomando de B la pantalla completa para elegir la foto o el tipo
de inicio.

## Reglas para todas las pantallas del celular

- La página no se desplaza: ocupa el alto visible (`100dvh`) y respeta la muesca y
  la barra inferior del teléfono.
- Debe caber en 360×640. **(P)** También en 360×560, que es lo que queda con las
  barras del navegador: ahí se achica el dibujo, nunca los botones.
- Las listas largas se desplazan dentro de su propia caja.
- **(P)** Todo lo que se toca mide al menos 44×44 px, separado del vecino. Texto de
  14 px o más; campos de 16 px, para que el iPhone no acerque la página al escribir.
- **(P)** Con el teclado abierto, el campo en uso queda visible; el dibujo puede
  taparse.
- **(P)** Vista de celular: ancho menor de 900 px, o alto menor de 500 px. Acostado,
  el dibujo va a la izquierda y los controles a la derecha, sin desplazar la página.
- **(P)** Si la persona agranda el texto del sistema y no cabe, se desplaza la caja
  de texto o de controles; los botones de avanzar siguen fijos.

Estructura: barra superior de 52 px (volver, nombre, deshacer, ⋯), fila de pasos,
dibujo en el espacio libre y controles abajo (unos 262 px en Vueltas). Tejer no
muestra la fila de pasos.

**(P)** "Deshacer" aparece donde hoy existe: en Retoques, donde también deshace los
cambios de paleta, y en todo el modo punto por punto. En Foto, Tamaño y puntada y los
ajustes de Colores no aparece; ahí cada control tiene "Restablecer".

**(P)** En ⋯ va lo que hoy está en la barra del proyecto: cambiar el nombre, exportar
el archivo, PDF, PNG, tema y ayuda. Cada modo muestra solo lo que ya ofrece hoy.
**(P)** El botón atrás del teléfono cierra primero la hoja abierta; si no hay, sale
de Tejer o Diseñar hacia el menú, guardando antes como hoy.

## 1. Menú

- Tarjeta grande **Seguir tejiendo**: dibujo, nombre y porcentaje.
- **Desde una imagen** — Convierte una foto en patrón.
- **Punto por punto** — Arma tu tejido vuelta a vuelta.
- **Mis guardados** — Abrir o importar un tejido.

Comportamiento **(P)**:

- "Seguir" muestra lo último modificado entre los dos modos y abre donde se quedó:
  en Tejer si ya hay avance, y si no, en el último paso de diseño visitado. Sin nada
  guardado, la tarjeta no aparece y su lugar lo toma el ejemplo de los tulipanes.
- "Mis guardados" junta los dos modos en una lista por fecha, con dibujo, tipo y
  porcentaje. Desde ahí se abre, exporta, borra (con confirmación) o importa. Al
  importar, el archivo decide el modo; ya no hace falta avisar "es de la otra sección".
- Empezar algo nuevo nunca borra lo guardado.
- El porcentaje y el dibujo pequeño se guardan junto al resumen de cada tejido. Lo
  guardado antes de este cambio muestra un dibujo genérico hasta que se abra.
- Los avisos de almacenamiento bloqueado o dato ilegible aparecen también aquí.

Direcciones **(P)**: `/` es el menú, `/imagen?paso=…` el modo imagen y
`/tejidos?paso=…` el modo punto por punto. Los enlaces viejos `/?phase=0|1|2` y
`/tejidos?etapa=0|1` llevan al paso equivalente.

## 2. Desde una imagen

Pasos: **Foto → Tamaño y puntada → Colores → Retoques → Tejer**. Se puede saltar a
cualquiera. **(P)** Los posteriores a Foto se apagan, diciendo por qué, solo si no hay
foto visible ni patrón. Con un patrón ya hecho, Colores, Retoques y Tejer siguen
abiertos aunque se borre la foto; lo único que no se puede es recalcular.

- **Foto.** Sin foto: pantalla completa para elegir una o tomarla con la cámara. Con
  foto: se mueve con un dedo y se escala con dos. Pestañas **(P)**: Encuadre (girar,
  voltear, rellenar, recorte), Capas (lista, orden, visibilidad, opacidad, borrar) y
  Ajuste fino (los deslizadores de hoy). **(P)** El recorte se hace arrastrando los
  bordes sobre la foto; los cuatro deslizadores quedan en Ajuste fino.
- **Tamaño y puntada.** Pestañas **(P)**: Tamaño (columnas, filas, medida final),
  Puntada (tipo y muestra de 10 cm) y Lectura (sentido y esquina).
- **Colores.** El dibujo ya es el patrón. Pestañas **(P)**: Cantidad (número de
  colores, automático o fijo, fondo), Paleta (cambiar, agregar, fusionar, borrar),
  Imagen (brillo, contraste y demás ajustes) y Avanzado (muestreo, reducción,
  dithering).
- **Retoques.** Fila de herramientas: mover, pincel, borrador, bote, cuentagotas y
  color activo; "Limpiar puntos sueltos" aparte. **(P)** Con una herramienta de
  pintar, un dedo pinta y dos dedos mueven y acercan; al apoyar el segundo dedo se
  cancela el trazo que empezaba.

### El patrón se calcula solo

"Compilar" deja de ser un paso. **(P)** en el detalle:

- Sin retoques ni avance, el patrón se recalcula al entrar en Colores, Retoques o
  Tejer si algo cambió, y en Colores poco después de cada ajuste. Mientras tanto se
  ve el patrón anterior con "Calculando…". Un cálculo viejo nunca reemplaza a uno
  más nuevo.
- **Con retoques, notas o avance no se recalcula solo.** Cuenta como retoque pintar
  puntos y también cambiar, renombrar, agregar, fusionar o borrar un hilo de la
  paleta. Eso último hoy no se registra: hay que guardarlo con el proyecto. Los
  proyectos anteriores que ya tienen patrón se tratan como retocados. Aparece
  "Cambiaste el número de colores. El patrón sigue como estaba", con el botón
  "Actualizar"; al tocarlo se dice qué se pierde y se pide confirmar. Se puede seguir tejiendo sin actualizar.
- Cambiar un color de la paleta o fusionar dos no recalcula, igual que hoy.
- Mover el número de colores saca una paleta nueva de la foto. Los demás ajustes
  conservan los hilos que hay, salvo que esté activada la paleta automática. Hoy, con
  la automática apagada, mover ese número no hace nada.
- Si el cálculo falla, se conserva el patrón anterior y se ofrece reintentar.
- El deshacer de los retoques sobrevive al cambiar de paso, no al cerrar la app. Se
  vacía al recalcular.

## 3. Punto por punto

Pasos: **Inicio → Vueltas → Color y medida → Tejer**.

- **Inicio.** Pantalla completa: círculo o rectángulo, punto y tamaño. **(P)** En un
  tejido ya empezado muestra cómo empezó y ofrece crear otro; no lo reinicia.
- **Vueltas.** Arriba el dibujo; tocar un punto lo elige. Debajo, "‹ Vuelta 6 de 11 ›"
  con el aviso de la vuelta ("Se ondula: sobra 14 %") y tres pestañas:
  - **Punto:** fila deslizable de puntos, "En: toda la vuelta ▾" (toda la vuelta,
    cada repetición, solo uno) y "Dejar plana".
  - **Motivo:** los puntos del motivo, agregar, mover y quitar.
  - **Repeticiones:** − número + y "Dejar plana".

  **(P)** Al tocar "Vuelta 6 de 11" se abre la lista de vueltas, con agregar,
  duplicar, eliminar y "Ajustar desde aquí hacia afuera".

  Cambiar una vuelta ya tejida hace retroceder el avance, lo avisa y se recupera con
  deshacer, como funciona hoy; no se agrega una confirmación a cada cambio.

- **Color y medida.** Color, ancho del punto y alto del punto, con la medida final.

## 4. Tejer

La misma pantalla en los dos modos.

- Arriba: volver, nombre, porcentaje y ⋯.
- El dibujo ocupa el espacio libre. **(P)** Sigue al paso actual; si la persona lo
  mueve, deja de seguirlo hasta el próximo "Siguiente" o "Centrar".
- Debajo, "Vuelta 2 de 11" y la instrucción en 25 px, con dos líneas reservadas.
- Fijos abajo: **Anterior** y un **Siguiente** ancho, de 72 px de alto.
- En ⋯: avanzar por, tiempo, ir a otra vuelta, nota, volver a cambiar el diseño,
  seguir tejiendo. **(P)** También marcas, hilo por color, orden de lectura (imagen),
  lista de avisos y reiniciar (con confirmación).

**(P)** Casos con mucho texto:

- La caja de la instrucción no cambia de alto. Si el texto no cabe, baja hasta
  18 px; si aún no cabe, se desplaza dentro de su caja, con una señal de que sigue.
- Lo de antes y después (cadenas de subida, cerrar, girar) se muestra en una línea
  más pequeña dentro de la misma caja.
- Una nota o un aviso en la vuelta ocupa una sola línea sobre la instrucción; al
  tocarla se lee completa.
- En modo imagen, la instrucción es la secuencia de colores de la fila o grupo, cada
  uno con su muestra, su nombre y su número: nunca solo el color.

**(P)** La pantalla sigue encendida mientras se teje. El avance se guarda como hoy.
Las flechas y la barra espaciadora siguen funcionando.

## Escritorio

Conserva los paneles laterales. Recibe el menú, los pasos nuevos y el cálculo
automático, para que haya un solo recorrido y no dos apps.

**(P)** Cada paso usa los mismos controles que en el celular, puestos en el panel
lateral y todos a la vista, sin pestañas. Así, la pantalla que hoy reúne ajustes,
pinceles y paleta se reparte entre Colores y Retoques; la paleta y el hilo por color
aparecen en las dos.

## Orden de entrega **(P)**

Cada entrega deja la app funcionando y se puede publicar sola:

1. **Base:** unir la estructura que hoy está repetida en `index.tsx` y `tejidos.tsx`
   (salir guardando, tema, importar, avisos) y las reglas comunes del celular.
2. **Tejer**, en los dos modos. Va primero porque es lo que más le importa a Johnny.
3. **Menú** y Mis guardados.
4. **Punto por punto:** Inicio, Vueltas, Color y medida.
5. **Desde una imagen:** los pasos, el cálculo automático y los gestos.

## Cómo se comprueba

- Pruebas de lo que decide: qué muestra "Seguir", cuándo se recalcula, qué se pierde
  y a dónde llevan los enlaces viejos.
- En navegador, a 360×560, 360×640, 390×844 y acostado, en cada paso: la página no se
  desplaza, lo tocable mide 44 px, y "Siguiente" no se mueve al recorrer un tejido
  entero con el texto más largo, una nota y un aviso.
- Un proyecto y un tejido guardados con la versión actual abren con su avance.
- Editar un tejido de 2.000 puntos tarda menos de 300 ms, el límite ya fijado.
- A mano, en un Android y un iPhone reales: pellizcar, pintar, cámara, teclado,
  instalar y usar sin conexión. Sin esa prueba no se da por terminado.

## Lo que decide quien construye

Nombres y división de componentes, cómo se guarda el dibujo pequeño, la espera
exacta antes de recalcular, animaciones, iconos, y las medidas menores que no fija
este documento. El [boceto aprobado](2026-12-28-movil-primero/recorrido.html) manda en la
disposición de Menú, Vueltas y Tejer.
