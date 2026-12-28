# Diseño de tejidos con puntos reales: investigación y prueba

Fecha: 28 de diciembre de 2026. **Es una investigación, no un diseño aprobado.** No se ha programado nada en la app.

## Conclusión

Es posible. Se puede diseñar una pieza circular o rectangular eligiendo puntos, verla en 2D con aspecto de lana, avisar cuando dejaría de quedar plana y recorrerla punto por punto. Una prueba desechable ya lo hace.

Falta comprobar lo más importante: **que el aviso acierte con una pieza tejida de verdad**.

![Tapete de 11 vueltas dibujado por la prueba](img/prueba-tapete.png)

## Qué se busca

- Mantas de un solo color y tapetes antiguos, sin cuadrícula y con un dibujo realista.
- Empezar rápido: vueltas de un mismo punto desde el centro hacia afuera, y después cambiar los detalles.
- Aplicarlo también a piezas rectangulares.
- Avisar si un cambio rompe el plano.
- Al terminar, tejerlo paso a paso como en *Tejer*.
- Tener tutoriales de cada punto dentro de la plataforma.

## Por qué un punto puede romper el plano

Cada vuelta agranda el círculo según la **altura** del punto, y la vuelta tiene que llenarse con el **ancho** de los puntos. Para que quede plano:

> aumentos por vuelta = 2π × alto del punto ÷ ancho del punto

- **Sobran puntos:** el borde se ondula, como un volante.
- **Faltan puntos:** la pieza se abomba, como un cuenco.
- **En un rectángulo** no hay aumentos: cada fila debe pedir el mismo ancho que las demás.

Un cambio puede descuadrar toda la vuelta o solo una zona. Cinco puntos altos metidos en un único punto apenas cambian el total, pero se amontonan ahí. Por eso hacen falta dos cálculos: uno de la vuelta completa y otro de los puntos vecinos.

La fórmula está en [Kekkonen, arXiv 2508.10597](https://arxiv.org/abs/2508.10597). Los aumentos habituales (6, 8, 12 y 18) son reglas prácticas; para el medio alto, algunas fuentes dicen 9.

## Puntos considerados

El ancho se mide en puntos normales. "Ocupa" son los puntos de la vuelta anterior que usa.

| Punto | Otros nombres | Ancho | Ocupa | Aumentos por vuelta |
|---|---|---|---|---|
| Cadena | cadeneta | 1 | 1 | — |
| Punto raso | deslizado, enano | 1 | 1 | — |
| Punto bajo | medio punto | 1 | 1 | 6 |
| Punto medio alto | media vareta | 1 | 1 | 8 |
| Punto alto | vareta | 1 | 1 | 12 |
| Punto alto doble | — | 1 | 1 | 18 |
| Punto V | — | 3 | 3 | 12 |
| Abanico de 5 altos | — | 5 | 5 | 12 |
| Bajo con picot | — | 1 | 1 | 6 |
| Puff | — | 1,5 | 1 | 12 |
| Piña | popcorn | 1,7 | 1 | 12 |

- Los nombres cambian según el país: "medio punto" y "medio alto" son puntos distintos. La app debería mostrar los sinónimos.
- Los anchos del puff y de la piña son **estimaciones mías**, sin fuente. Los demás son una simplificación.
- La app usa hoy otras proporciones en `src/lib/crochet/stitches.ts`. Con su valor para el punto bajo (1,15) saldrían 7,2 aumentos en vez de 6, así que habría que ajustarlas para esta sección.

## Resultados de la prueba

| Caso | Resultado |
|---|---|
| Círculo de punto alto: 12, 24, 36… | Plano |
| Una vuelta de alto cambiada a 36 bajos, sin tocar el resto | Sobra un 20 % en esa vuelta, y 14, 11 y 9 % en las siguientes |
| Una vuelta sin aumentos | Falta un 33 % en esa vuelta |
| El doble de puntos en la última vuelta | Sobra un 100 % |
| Un abanico metido en un solo punto | La vuelta suma solo un 7 %, pero avisa de esa zona |
| El mismo abanico en lugar de 5 altos | Plano |
| Una piña cada 5 puntos | Sobra un 14 % |
| Tapete de 11 vueltas con abanicos, piñas, cadenas y picots | Plano, 4 % como máximo |
| Puntos un 20 % más altos, misma receta | Falta un 17 % en todas las vueltas |
| Manta con 8 abanicos donde caben 6 | Sobra un 33 % en esa fila |

![Aviso de ondulación y aviso de abombamiento](img/prueba-avisos.png)

También se probaron en Chrome, sin errores: elegir un punto tocándolo, cambiar toda la vuelta o un solo punto, *Dejar plana*, avanzar y retroceder por puntos, y el ancho de un móvil (simulado, 390 px).

Tiempo de dibujo en este ordenador: 97 ms el tapete (522 puntos), 132 ms con 1.836 puntos, 259 ms con 4.536 y 477 ms con 9.840. En piezas grandes habría que redibujar solo lo que cambia.

### Lo que la prueba no demuestra

- **Que una pieza real quede plana.** Las alturas se ajustaron para que los aumentos habituales dieran 0 %. Eso prueba que el cálculo es coherente, no que acierte con lana.
- **Cuándo avisar.** Los límites (8 % aviso suave, 15 % aviso fuerte) son provisionales. No encontré una fuente fiable, y el tejido real cede y se bloquea.
- **La forma real de la deformación.** La ondulación se muestra con sombras; los puntos no se mueven.
- **Los cambios locales se dibujan mal.** Con un abanico en un solo punto se inclina toda la vuelta, cuando debería notarse solo cerca. El aviso sí señala el sitio.
- **El efecto acumulado.** Si una vuelta queda abombada, las siguientes se calculan como si no lo estuviera.
- **Que los motivos encajen.** Solo se compara el ancho. No se comprueba que la cuenta de cada vuelta cuadre con los puntos de la anterior, y un tapete "plano" podría no poder tejerse así. La app necesita esa segunda comprobación.
- **Que se pueda tejer tal cual.** Faltan las cadenas de subida, el cierre de la vuelta, el inicio (anillo o cadena), girar la labor y enganchar en un arco de cadenas.
- No se probó en un móvil real.

## Tutoriales

40 vídeos en español. Comprobé que existen y a qué canal pertenecen. **No los he visto**: antes de publicarlos hay que revisar que enseñen bien el punto y qué nombre usan.

| Tema | Vídeos |
|---|---|
| Cadena (cadeneta) | [Lauyarniverse](https://www.youtube.com/watch?v=IUHgtRz8gAs) (clase 1, incluye el nudo inicial)<br>[Tejiendo con Noe](https://www.youtube.com/watch?v=OS_vGCLp1EY)<br>[Vivirtejiendo](https://www.youtube.com/watch?v=fIU4QI_TCps) (clase 1) |
| Punto raso | [maguilu_escueladetejido](https://www.youtube.com/watch?v=UoO99kHoFKQ)<br>[Katia Yarns & Fabrics](https://www.youtube.com/watch?v=9I3YvTvdXfo)<br>[Ahuyama Crochet](https://www.youtube.com/watch?v=FouHtuNG0NE) (clase 6) |
| Punto bajo | [Crochet con Lillo](https://www.youtube.com/watch?v=G5TpOxfi91U)<br>[Katia Yarns & Fabrics](https://www.youtube.com/watch?v=ahTgXmh0Sp4)<br>[Crochet con Sole](https://www.youtube.com/watch?v=e3Fmh4gVpA4) (lección 3) |
| Punto medio alto | [maguilu_escueladetejido](https://www.youtube.com/watch?v=PXt9obwiBwU)<br>[marcetejeycrea](https://www.youtube.com/watch?v=TwQzSA6xnEM)<br>[Moda a Crochet](https://www.youtube.com/watch?v=IPaJWZB1sBg) (lección 4) |
| Punto alto | [CREAR CON ALMA](https://www.youtube.com/watch?v=1O_IOGUXv5I) (clase 4)<br>[Tejidos por mi para vos](https://www.youtube.com/watch?v=cf0rHSfDEnU)<br>[Lou Crochet](https://www.youtube.com/watch?v=jx6q5ctC4cU) (alto, doble y triple) |
| Punto alto doble | [maguilu_escueladetejido](https://www.youtube.com/watch?v=3g2489K5z4E)<br>[Moda a Crochet](https://www.youtube.com/watch?v=IDiPUa5Bc9U) (lección 6)<br>[ENGANCHADOS AL GANCHILLO](https://www.youtube.com/watch?v=zhPJYr8js70) |
| Punto V | [Lanas y ovillos](https://www.youtube.com/watch?v=hBtvRdbHKD8) |
| Abanico | [AnnCrochet](https://www.youtube.com/watch?v=blFPX9lCFcY)<br>[Handwork diy](https://www.youtube.com/watch?v=xCCDBFxnGVY)<br>[Muchacha Ganchillo](https://www.youtube.com/watch?v=07XXO6u4McM) |
| Picot | [Mua Carmen](https://www.youtube.com/watch?v=VALowxuHzmE)<br>[melonchillo](https://www.youtube.com/watch?v=QtCf-PaX-3w)<br>[Crochet con Sole](https://www.youtube.com/watch?v=aqPpLTKju0g) (5 formas) |
| Puff, piña y bodoque | [Patronarte](https://www.youtube.com/watch?v=i4bFOwoBipU) (diferencias entre los tres)<br>[Gloriarte](https://www.youtube.com/watch?v=P5fPYma75xc)<br>[Duende de los Hilos](https://www.youtube.com/watch?v=5mqhS3EUN5w) (puff) |
| Red o malla | [Milagros Ena Castillo](https://www.youtube.com/watch?v=7a3I12wwlIM)<br>[Moda a Crochet](https://www.youtube.com/watch?v=9cny7UWasF4) (lección 8) |
| Anillo mágico | [Amigurumi Vanessa Arte](https://www.youtube.com/watch?v=Ao7Y_C1uIa0)<br>[BolaEstambre](https://www.youtube.com/watch?v=Kpy_7EU8tqs)<br>[Pimky Crochet](https://www.youtube.com/watch?v=0yHE3IeYU6c) |
| Aumentos y disminuciones | [Javi Hook](https://www.youtube.com/watch?v=j6LhEefqm_c)<br>[El Ganchillo de Pili](https://www.youtube.com/watch?v=59wsGxAvYYE)<br>[Ahuyama Crochet](https://www.youtube.com/watch?v=WokECl91PAI) (clase 7) |
| Círculo plano | [Duende de los Hilos](https://www.youtube.com/watch?v=34RGFXOkXPI) (evitar que quede poligonal)<br>[Francia Crochet](https://www.youtube.com/watch?v=t4I94WjF-bM) (3 trucos)<br>[Crochet Builder](https://www.youtube.com/watch?v=OPE3iGq4iEc) (punto alto)<br>[CorazónyBelleza Tereza](https://www.youtube.com/watch?v=xBuE2kFGy3Q) (punto alto) |

Cómo ofrecerlos en la app:

- Enlazar o insertar el reproductor de YouTube, sin descargar los vídeos. Falta probar cuáles permiten insertarse.
- Cargar el reproductor solo al pulsar. Así la app no contacta con YouTube sin que lo pidas y lo demás sigue funcionando sin conexión.
- Sin internet no hay vídeo. Convendría una ficha propia por punto, con dibujo y pasos escritos.
- Un vídeo puede desaparecer: conviene tener dos por punto y la lista en un solo archivo.

## Qué se aprovecha de la app

| Ya existe | Uso |
|---|---|
| Avanzar, retroceder y deshacer (`reading.ts`) | Parece servir: trabaja con listas de puntos, no con la cuadrícula |
| Guardado local, varios proyectos, exportar e importar | Sirve ampliando el formato, sin romper los proyectos actuales |
| Temporizador, pantalla encendida, muestra de 10 × 10 cm | Sirven; la muestra daría la proporción real de tus puntos |
| Notas por fila (`line-notes.ts`), sentido de la fila | Hay que adaptarlos: dependen de la cuadrícula |
| Dibujo del patrón, reglas, PDF y PNG | Hay que hacerlos nuevos |

## Formas de construirlo (sin decidir)

1. **Por vueltas y filas con motivos (recomendada).** Cada vuelta es un motivo que se repite, y se puede cambiar un punto suelto. Es lo que hace la prueba: rápido de usar y adecuado para mantas y tapetes. No cubre formas irregulares.
2. **Puntos totalmente libres.** Cada punto se engancha donde quieras y una simulación acomoda el tejido. Permite cualquier forma y deformaciones más reales, pero es bastante más complejo, más lento de usar y arriesgado en el móvil.
3. **Instrucciones escritas y vista 3D**, como [CrochetPARADE](https://www.crochetparade.org/). Es la más precisa para ver volumen, pero hay que escribir el patrón y se aleja de diseñar tocando. Su código es GPLv3, lo que condiciona reutilizarlo.

Recomiendo la 1, guardando desde el principio en qué punto se teje cada uno. Así se podría pasar a la 2 más adelante sin rehacer los proyectos.

## Antes de programar

1. Elegir una de las tres formas.
2. Tejer dos muestras: un círculo plano de 6 vueltas y otro con una vuelta alterada. Sirven para ajustar los límites del aviso.
3. Decidir qué puntos entran en la primera versión.
4. Revisar los vídeos elegidos.
5. Escribir y aprobar el diseño.
