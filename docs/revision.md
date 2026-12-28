# Revisión de Punto a Punto

Fecha: 28 de diciembre de 2026. Las referencias `archivo:línea` corresponden al commit `1fbd2f0`.

Está corregido el orden de filas y columnas y lo que podía hacer perder el proyecto o el progreso (los dos apartados siguientes). El patrón ya se puede exportar a PDF y a PNG, y la app calcula el tamaño en cm y la lana aproximada. También están corregidos todos los errores de la tabla *Errores comprobados*. **El resto de lo que se lista aquí sigue pendiente.**

## Orden de filas y columnas (cambio hecho)

**Qué pasaba.** La numeración sigue la esquina de inicio, que por defecto es abajo a la derecha: la fila 1 era la de abajo y la columna 1 la de la derecha. Es habitual en gráficos de crochet, pero solo se podía cambiar en *Diseñar → Esquina de inicio* y nada lo indicaba al tejer.

**Qué hay ahora.** En *Tejer* hay dos selectores:

| Selector | Opciones |
|---|---|
| Orden de las filas | De abajo hacia arriba (por defecto) / De arriba hacia abajo |
| Orden de las columnas | De derecha a izquierda (por defecto) / De izquierda a derecha |

- Usan el mismo ajuste que *Esquina de inicio* (`settings.start`): cambiar uno cambia el otro, y los proyectos guardados siguen siendo válidos.
- Al avanzar por fila, el orden de las columnas decide por qué lado empieza la fila 1. Al avanzar por columna, el orden de las filas decide por qué extremo empieza la columna 1. En zigzag, las siguientes se alternan.
- **Con el trabajo empezado**, se conserva la cantidad de puntos hechos, pero contada desde el nuevo inicio, así que se marcan otras celdas. Volver al orden anterior lo restaura. Conviene elegirlo antes de empezar.

## Protección del proyecto y del progreso (cambio hecho)

| Situación | Ahora |
|---|---|
| Fusionar o quitar colores | La paleta y el patrón quedan siempre válidos, y el destino elegido no cambia al fusionar varias veces |
| Guardar un proyecto que después no se podría abrir | Se valida antes de guardar; si falla, indica "No se pudo guardar" y se conserva el último guardado válido |
| Nombres de más de 200 caracteres, imágenes no admitidas o más de 100 capas | Se limitan o se rechazan al añadirlos, con un aviso que nombra el archivo |
| Proyecto guardado ilegible | Se aparta sin sobrescribirlo y se ofrece *Descargar copia* o *Descartar* |
| El navegador no permite abrir el almacenamiento | Indica "Sin guardar" y pide exportar |
| Recompilar | Conserva el progreso si el tamaño no cambia; si se van a perder progreso o puntos retocados, pregunta antes |
| Retocar puntos mientras se compila | Se conserva el retoque y se descarta esa compilación, con aviso |
| "Ir a fila" | Solo se mueve al confirmar un número (Intro o salir del campo) |
| Importar | Añade el archivo como otro proyecto; el actual se conserva |
| Pestaña antigua sin cambios | Ya no sobrescribe al ocultarse lo que guardó otra pestaña |
| Primera visita, sin proyectos guardados | Pregunta con qué empezar: *Subir mi foto* (también arrastrándola) o *Probar con el ejemplo*. Hasta elegir no se guarda nada; el ejemplo se guarda como un proyecto más. *Nuevo*, *Mis proyectos* e *Importar* siguen disponibles |
| Subir una foto sobre la demo sin tocar | La foto sustituye a la demo y la primera compilación toma los colores de la foto. Si la demo tiene progreso, puntos o colores cambiados, u otras capas, la foto se añade y no se toca nada |
| Renombrar o recolorear un hilo | Se conserva el historial de deshacer; quitar, fusionar o añadir hilos lo borra |
| Espacio en Tejer con un botón enfocado | Pulsa ese botón. Sin ningún control enfocado, avanza el tejido. Las flechas funcionan en ambos casos |
| "Anterior" por fila, columna o diagonal | Deshace exactamente el último avance (hasta 50 seguidos). Sin avances que deshacer, vuelve al inicio de la línea o a la línea previa |
| Flecha de dirección en Tejer | Sigue el sentido real de la línea en el patrón; con un solo punto muestra "•" |
| Brillo, contraste y saturación | Solo cambian la foto; el color de fondo elegido se mantiene |
| Columnas, Filas y muestra de 10 cm | Se pueden vaciar para escribir otro número. Al salir, un campo vacío recupera el valor anterior y uno fuera de límites se ajusta |
| Paleta automática | No repite colores: si la imagen tiene menos colores distintos que los pedidos, o varios hilos salen idénticos, la paleta queda más corta |
| Cambiar puntada, tamaño o calibre después de compilar | *Compilar* y *Tejer* avisan de qué cambió. El aviso desaparece al volver a compilar o al recuperar el ajuste anterior |

**Límites que siguen:**
- El aviso de patrón desactualizado no cubre cambios en la foto, las capas, los colores ni los filtros. En patrones compilados antes de este cambio solo se detecta por el tamaño: pasar, por ejemplo, de punto bajo a punto alto no avisa hasta que se vuelvan a compilar.
- La posterización sí afecta al color de fondo.
- Una demo cuyos puntos se retocaron a mano con una versión anterior a `0a7ac33` no lleva la marca de edición: si no tiene progreso ni otros cambios, subir una foto la sustituye.
- Si se edita el mismo proyecto en dos pestañas, gana la última que guarda.
- La copia de un proyecto ilegible conserva los datos, pero puede que no se pueda importar sin repararla.
- Los patrones retocados antes de este cambio no tienen la marca de retoque, así que recompilarlos no avisa de esa pérdida.
- Si se recompila con el mismo tamaño, se conserva la posición, pero los colores ya tejidos pueden cambiar.

## Patrón en PDF (cambio hecho)

*Patrón en PDF*, junto a *Exportar proyecto*, descarga el patrón compilado en A4, sin enviar nada a ningún servidor:

- **Portada:** imagen, puntada, tamaño, cómo leerlo e hilos con su símbolo, cantidad de puntos y metros aproximados.
- **Gráfico:** un símbolo y un color por punto, numeración y una línea gruesa cada 10. Si no cabe en una hoja se reparte en varias, y la portada indica cuál es cada una.
- **Instrucciones escritas:** por filas, columnas o diagonales, con el mismo orden y sentido que en *Tejer*.

Límites del PDF:
- Los nombres solo admiten caracteres latinos: los emojis y otros alfabetos se omiten.
- Usa el patrón tal como se compiló; los ajustes cambiados después no aparecen hasta volver a compilar.
- Un patrón muy grande ocupa muchas hojas y bloquea la página un momento: con 800 × 800 puntos fueron 687 hojas y unos 2 segundos.
- No incluye el progreso.

## Patrón en PNG (cambio hecho)

*Patrón en PNG*, junto a *Patrón en PDF*, descarga el gráfico entero en una sola imagen, para compartirlo o verlo en el móvil. Lleva el nombre, la puntada, el tamaño, la numeración, una línea gruesa cada 10 puntos y los hilos con su símbolo, cantidad de puntos y metros aproximados. Se genera en el navegador, sin enviar nada a ningún servidor.

Límites del PNG:
- La imagen no pasa de 16,7 millones de píxeles, para que también la puedan generar los móviles. Cuanto mayor es el patrón, más pequeño sale cada punto.
- En los patrones muy grandes (con punto bajo, a partir de unos 330 × 330 puntos) no caben los símbolos: se ven solo los colores y la imagen remite al PDF.
- No incluye las instrucciones escritas ni el progreso.
- Como el PDF, usa el patrón tal como se compiló.

## Varios proyectos (cambio hecho)

- "Mis proyectos" lista lo guardado en el navegador (nombre, medida y fecha del último cambio) y permite abrir o eliminar.
- "Nuevo" e "Importar" añaden un proyecto; ya no reemplazan el actual.
- Antes de cambiar se guarda lo pendiente. Si no se puede, la app pregunta antes de perder esos cambios.
- Al recargar se abre el último proyecto abierto. El proyecto guardado por la versión anterior pasa a la lista sin hacer nada.
- Eliminar pide confirmación y es definitivo. El proyecto abierto no se puede eliminar: hay que abrir otro antes.
- El ejemplo aparece en la lista desde que se elige en la pantalla inicial.
- Cada proyecto se guarda bajo su propia clave, así que dos pestañas con proyectos distintos no se pisan.

Código: `src/lib/crochet/storage.ts`, `src/hooks/use-project.ts` y `src/components/crochet/ProjectsDialog.tsx`.

## Tamaño y lana (cambio hecho)

- *Diseñar* muestra cuánto medirá la pieza en cm y deja cambiar los puntos, bloques o mallas que entran en 10 cm.
- *Compilar* muestra los metros y ovillos de cada color, con un 10 % de margen. Se pueden cambiar los metros por ovillo y los metros que gasta una muestra de 10 × 10 cm.
- El PDF y el PNG llevan el tamaño y los metros por color.
- Estos valores se guardan con el proyecto y no obligan a recompilar. Los proyectos anteriores usan los valores típicos.

Valores típicos, con lana media y aguja de unos 4-5 mm:

| Puntada | En 10 cm | Hilo en 10 × 10 cm |
| --- | --- | --- |
| Punto bajo | 17 puntos | 10,5 m |
| Medio punto alto | 16 puntos | 10,5 m |
| Punto alto | 16 puntos | 11 m |
| C2C | 6 bloques | 12,5 m |
| Filet | 6 mallas | 5 m |
| Mosaico | 17 puntos | 24 m |
| Calibre personalizado | el del usuario | 10,5 m para 17 puntos |

Son cálculos propios a partir del hilo por punto medido por [Megan Booth](https://tomrocksmaths.com/wp-content/uploads/2026/06/how-to-never-lose-a-game-of-yarn-chicken-megan-booth.pdf) y de muestras habituales; no son medidas de esta app. Otras pruebas publicadas ([Nicki's Homemade Crafts](https://www.nickishomemadecrafts.com/basic-crochet-stitch-yarn-eater/), [Loopara](https://loopara.com/blogs/guide/what-crochet-stitch-uses-the-least-yarn)) encuentran que las puntadas altas gastan menos por superficie, así que en ellas la estimación puede quedar alta.

Límites:
- El gasto cambia con la lana, la aguja y la tensión. Para afinar, medir una muestra propia.
- El alto sale de la proporción fija de cada puntada. Si la muestra tiene otra (sobre todo en mosaico), usar *Calibre personalizado*.
- Filet cuenta mallas abiertas; las rellenas gastan más (unos 9 m en 10 × 10 cm).
- No cuenta bordes ni remates más allá del margen.
- Los 125 m por ovillo son solo un punto de partida: hay que mirar la etiqueta.

Código: `src/lib/crochet/yarn.ts` y `src/components/crochet/YarnPanel.tsx`.

## Concepto

**A favor:** seguimiento punto por punto con zigzag y esquina de inicio, proceso en el dispositivo y compilación en un worker.

**Carencias:** filet y mosaico solo duplican la resolución (no aplican la técnica real).

## Errores comprobados

*Navegador*: reproducido en la app. *Script*: reproducido llamando al código.

| Gravedad | Error | Dónde | Prueba | Estado |
|---|---|---|---|---|
| Crítica | Fusionar colores dos veces, si el destino era el último color, deja celdas inválidas. Indica "Guardado", pero al recargar aparece la demo sin aviso y se sobrescribe el proyecto | `PalettePanel.tsx:11,32`, `project-schema.ts:19`, `storage.ts:31`, `use-project.ts:16-31` | Navegador | Corregido |
| Crítica | Se guardan proyectos que luego se rechazan al cargar: nombre de más de 200 caracteres, capa GIF o más de 100 capas. Comprobado el rechazo, no la pérdida final | `index.tsx:33`, `PalettePanel.tsx:27`, `Composer.tsx:148` | Script | Corregido |
| Alta | Recompilar pone el progreso a 0 | `compilation-result.ts:16` | Navegador | Corregido |
| Alta | Borrar el campo "Ir a fila" salta al inicio y pierde la posición | `Tracker.tsx:40` | Navegador | Corregido |
| Alta | Una foto subida sobre la demo se compila con los 6 colores de los tulipanes y queda encima de la capa de demo | paleta automática desactivada en la demo | Navegador | Corregido |
| Alta | Si se suben una imagen dañada y otra buena, la buena se omite sin mensaje | `Composer.tsx:114-128` | Navegador | Corregido |
| Media | Renombrar un color borra el historial de deshacer | `Compiler.tsx:28` | Navegador | Corregido |
| Media | Espacio con otro botón enfocado avanza el patrón en vez de pulsar el botón | `Tracker.tsx:19` | Navegador | Corregido |
| Media | "Anterior" a mitad de fila salta a la fila previa (10 columnas: de 25 a 10, no a 20) | `reading.ts:56-61` | Script | Corregido |
| Media | La flecha de dirección es incorrecta en la mitad de las diagonales | `Tracker.tsx:28` | Script | Corregido |
| Media | El brillo altera también el color de fondo | `pipeline.ts:227-231` | Script | Corregido |
| Baja | Borrar "Columnas" fuerza el valor 1 | `SetupPanel.tsx:8` | Navegador | Corregido |
| Baja | La paleta automática repite hilos del mismo color cuando uno ocupa gran parte de la imagen | `pipeline.ts:180-184` | Navegador | Corregido |

Filtros con poco efecto, medidos con **una sola imagen sintética** (celdas que cambian): nitidez 200, 2,3 %; suavizado 10, 0,4 %; posterizado 1, 0,0 %; posterizado 4, 21,2 %.

## Riesgos deducidos del código (sin reproducir)

**Pérdida de trabajo**
- Corregidos: pestaña antigua que sobrescribe al ocultarse, guardado fallido sin aviso, importar sin confirmar y recompilar descartando retoques.
- Dos pestañas editadas a la vez se sobrescriben entre sí.
- Cambiar modo, lectura o esquina cambia qué celdas representa el progreso. En *Tejer* ahora se avisa al cambiar el orden; en los demás casos, no.

**Diseño y compilación**
- Corregido: cambiar la puntada tras compilar no avisaba de que el patrón quedó desactualizado.
- La opacidad al 50 % se ve cerca del 82 % en el editor (`Composer.tsx:50-55`).
- Cambiar columnas o filas no reescala las capas, y "Rellenar cuadrícula" ignora la rotación.
- La rasterización se limita a 1400 px (`render.ts:50`).
- Una capa dañada, aunque esté oculta, hace fallar la compilación.
- La proporción de `sc` (1,15) no coincide con la muestra por defecto (0,9).
- Puede haber ids de paleta duplicados (`compilation-result.ts:13`).

**Edición y uso**
- Deshacer va celda por celda, con 60 pasos, y se pierde al cambiar de fase o de tema.
- El cuentagotas empieza a pintar si se arrastra (`Compiler.tsx:58`), y no se puede desplazar la vista mientras se pinta.
- Se redibuja todo en cada paso: puede ser lento a 400×400 (sin medir). Filet a 400×400 pide un canvas de 8000×8000, quizá por encima del límite de iOS.
- En *Diseñar* falta zoom con dos dedos y tratar `pointercancel`.

**Detalles**
- Plural "diagonals"; el nombre del archivo exportado pierde los acentos (`storage.ts:41`).
- Páginas 404 y de error en inglés, `twitter:site` apunta a @Lovable y Google Fonts se carga de un tercero (se guarda para usarla sin conexión).

## Pantalla encendida (cambio hecho)

En *Tejer*, la pantalla no se apaga sola mientras queden puntos por hacer. Se activa sin tocar nada y *Tu sesión de tejido* lo indica cuando está funcionando. Se suelta al salir de *Tejer*, al terminar el tejido o al cambiar de pestaña o de app, y se recupera al volver.

Requiere HTTPS (o localhost) y un navegador que lo permita. Si el sistema lo niega, por ejemplo con poca batería, no aparece el aviso y todo lo demás funciona igual.

## Números, notas y marcas (cambio hecho)

**Números.** *Compilar* y *Tejer* muestran los números de fila y columna en los bordes del patrón. Siguen la esquina de inicio elegida y se quedan a la vista al ampliar o mover. Si no caben todos, se muestran salteados, pero en *Tejer* siempre aparece el de la fila o columna actual.

**Notas y marcas.** En *Tejer*, por fila, columna o diagonal, se puede escribir una nota de hasta 500 caracteres o marcar la línea actual. La nota se ve junto a la secuencia al llegar a esa línea, y una lista permite saltar a las que tienen nota o marca. Las filas y columnas anotadas llevan un punto junto al número.

- Quedan unidas al lugar del patrón: cambiar el orden cambia su número, no la línea. Las diagonales guardan sus notas por separado en cada sentido.
- Se conservan al reiniciar el progreso, al exportar e importar el proyecto y al recompilar con el mismo tamaño. Si cambia el tamaño, se borran y se avisa.

**Límites:** las diagonales no tienen número destacado ni punto en los bordes, solo la lista. El PDF y el PNG no incluyen las notas.

## Uso sin conexión (cambio hecho)

Tras abrirla una vez con internet, la app funciona sin conexión: diseñar, compilar, tejer y exportar a PDF y PNG. Un aviso indica cuándo está lista. También se puede instalar desde el menú del navegador ("Instalar app" o "Añadir a pantalla de inicio").

- **Versiones nuevas:** se descargan en segundo plano y se aplican al cerrar todas las pestañas de la app y volver a abrirla. Nunca cambian la app a mitad de una sesión, y los proyectos no se tocan.
- **Cómo funciona:** el build genera `sw.js` con la lista de archivos (`src/lib/offline`). Solo se activa en producción y fuera de marcos, así que no actúa en desarrollo ni en la vista previa de Lovable.

**Límites:** requiere HTTPS (o localhost). La tipografía se guarda a partir de la segunda visita con internet; hasta entonces, sin conexión se ve la del sistema. Si el navegador borra los datos del sitio, se pierden la copia sin conexión y los proyectos: conviene exportarlos.

**Probado** en Chrome de escritorio con el servidor apagado. Falta probarlo en un móvil real.

## Puntos sueltos (cambio hecho)

En *Compilar*, con el patrón ya hecho, "Limpiar puntos sueltos" recolorea los grupos pequeños del mismo color (de 1 a 6 puntos, según "Tamaño máximo") con el color que más los rodea. En caso de empate, con el más parecido.

- Los puntos que se tocan en diagonal cuentan como unidos, para no romper contornos finos. Por eso no quita un tramado en damero.
- Las celdas vacías ni se rellenan ni se usan como color.
- Se puede deshacer y no toca el progreso del tejido. Recompilar descarta la limpieza, con el mismo aviso que los retoques a mano.
- No distingue un detalle hecho a propósito, como un ojo de un solo punto: también lo cambia.

## Tiempo de tejido (cambio hecho)

En *Tejer*, "Empezar" y "Pausar" miden el tiempo dedicado a cada proyecto. Empieza siempre en pausa.

- Se guarda con el proyecto: se conserva al recargar, al recompilar y al exportar o importar en JSON. Los proyectos anteriores empiezan en cero.
- Se detiene al terminar el tejido y sigue si se deshace el final. "Reiniciar progreso" no lo borra; para eso está "Poner a cero".
- No cuenta con la app oculta (otra pestaña, otra app o la pantalla apagada) ni con el equipo suspendido. Al volver, sigue solo.
- El tiempo dedicado al ejemplo no pasa al proyecto propio cuando la primera foto lo sustituye.

**Límites:** si se olvida pausar con la app a la vista, sigue contando. Salir de *Tejer*, recargar o cambiar entre tema claro y oscuro lo pausa. Al cambiar de proyecto sin pausar se pueden perder hasta 30 segundos.

## Avance que se perdía al recargar (corregido)

Los cambios se guardan 0,6 segundos después de hacerlos, y el navegador no espera a que termine un guardado iniciado al cerrar. Por eso se perdía lo último hecho justo antes de recargar o cerrar. Ahora, al salir, lo pendiente se anota además en `localStorage`, que sí termina a tiempo, y se incorpora al proyecto al volver a abrirlo. Solo se anotan las partes que cambiaron, no las imágenes si siguen igual. Incluye los segundos del temporizador.

**Límites:** no cubre un cierre forzado (batería agotada, app terminada por el sistema estando a la vista). Tampoco un cambio demasiado grande para `localStorage` (unos 5 MB), como añadir una foto y recargar al instante, ni el primer cambio de un proyecto que aún no se había guardado nunca.

**Probado** en Chrome de escritorio con la versión compilada: avanzar y, a los 0,1 y 1,5 segundos, recargar (de dos formas) o volver a entrar en la página. En los seis casos se conservaron el avance y el tiempo. No se ha probado en un móvil real.

## Manos libres (en prueba, sin incluir en *Tejer*)

Avanzar o retroceder en *Tejer* con la voz, sin soltar el tejido. Es más útil por fila, columna o diagonal; por puntos solo compensa con saltos grandes.

**Cómo funcionaría**
- Un interruptor "Manos libres" en *Tejer*, apagado por defecto. Al encenderlo se pide permiso y se abre el micrófono; al apagarlo o salir de *Tejer* se cierra. Mientras escucha, se ve un indicador claro. Al recargar no se reabre solo.
- La primera vez se pide repetir varias veces cada comando, "siguiente" y "anterior" (unas 5 como punto de partida). También se graba algo de ruido ambiente para ajustar la sensibilidad.
- Si las muestras de un comando no se parecen entre sí, o los dos comandos suenan parecido, se pide repetir o elegir otro sonido.
- Cada orden reconocida responde con un sonido distinto, seguido de una pausa breve para no avanzar dos veces. En caso de duda, no hace nada.
- Se puede volver a grabar, probar sin mover el progreso y borrar las muestras.

**Se compara el sonido, no el idioma.** No se transcribe nada: se mide cuánto se parece lo que se oye a las muestras. Sirve cualquier palabra, idioma o sonido repetible. A cambio, las muestras dependen de la voz, el micrófono y la distancia: otra persona, u otro micrófono, puede necesitar grabar las suyas.

**Privacidad.** El audio se procesa en el dispositivo y no se guarda lo que se escucha. Las muestras se quedan en el navegador y no se incluyen en el JSON exportado, porque son la voz de una persona.

**Por qué no el dictado del navegador.** En Chrome el audio va por defecto a un servidor, y el soporte es desigual: Android no tenía reconocimiento local a principios de 2026 y en iPhone hay fallos reportados.

**Riesgos**
- Falsos avances por la tele o una conversación. Es el riesgo principal y no se ha medido con una voz real.
- Consumo de batería con el micrófono abierto.
- El móvil puede cortar el micrófono con la pantalla apagada o la app en segundo plano.
- Requiere HTTPS (o localhost).

**Prueba de voz.** La página `/prueba-voz` no está enlazada desde la app y no toca el proyecto. Pide 5 muestras de cada comando y mide dos cosas, en silencio y con la tele: 20 comandos en orden aleatorio, y los avances por error mientras nadie da órdenes. No guarda ni envía audio. "Copiar resultados" copia solo números: cuánto se pareció cada sonido a los comandos. Necesita conexión para abrirse.

El reconocimiento está en `src/lib/voice`: corta el sonido en palabras y las compara con las muestras (MFCC y DTW). Con voces sintéticas, que varían menos que una persona, acertó en silencio, pero con la tele de fondo no reconoció muchos comandos. No los confundió, ni avanzó solo con unos minutos de habla continua. Eso no demuestra que funcione con una voz real; los límites se ajustarán con los resultados de la prueba.

**Para darlo por bueno**, medir en un móvil real, en silencio y con la tele puesta, los comandos acertados y los falsos avances por hora. Si falla demasiado: modelo de voz local, más pesado, o mando o pedal Bluetooth que envíe flechas o espacio, teclas que la app ya atiende (sin probar con uno).

## Propuestas, en orden recomendado

1. **Proteger el trabajo.** Hecho en su mayor parte. Faltan copias automáticas y avisar entre pestañas.
2. **Patrón y biblioteca.** Exportar a PDF y a PNG y varios proyectos, hecho. Tamaño en cm y estimación de lana, hecho. Elegir entre foto propia y ejemplo al empezar, hecho.
3. **Tejer con comodidad.** En este orden:
   1. Pantalla siempre encendida mientras se teje, hecho (ver "Pantalla encendida"). Es necesaria para el modo manos libres.
   2. Deshacer exacto del último avance, hecho. "Anterior" vuelve al punto donde estabas, aunque fuera a mitad de línea, también tras recargar. Saltar a otra línea, reiniciar o cambiar el modo, el salto o el orden empieza de cero: a partir de ahí solo se deshacen los avances nuevos.
   3. Manos libres con comandos grabados (ver "Manos libres"). Depende de los dos puntos anteriores.
   4. Números de fila y columna, y notas y marcas por fila, hecho (ver "Números, notas y marcas").
   5. Uso sin conexión e instalable en el móvil, hecho (ver "Uso sin conexión").
   6. Limpieza de puntos sueltos, hecho (ver "Puntos sueltos").
   7. Temporizador, hecho (ver "Tiempo de tejido").
4. **Técnicas y diseño.** (Diseño libre con puntos reales: ver la [investigación](diseno-de-tejidos.md).) C2C, mosaico, filet y tapestry reales; paletas de marcas de lana; simetría, repeticiones, texto y formas editables.

## Alcance de la revisión

Sobre `1fbd2f0` pasaban los 24 tests, la comprobación de tipos y el build. El lint fallaba: 619 errores y 8 avisos, casi todos de formato (sin prettier: 1 error y 8 avisos). No se probó en el navegador: móvil, dos pestañas ni importar/exportar.
