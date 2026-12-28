# Diseño de tejidos: prueba de concepto

Estado: **aprobado**. Investigación previa: [`docs/diseno-de-tejidos.md`](../../diseno-de-tejidos.md).
Lo marcado con **(P)** es una propuesta de Claude, no algo que Johnny haya pedido o decidido.

## Qué se quiere y por qué

Hoy Punto a Punto parte de una foto y la convierte en una cuadrícula. No sirve para mantas de un solo color ni para los tapetes antiguos que se ponían sobre los muebles, donde el dibujo lo hacen los puntos y no el color.

Se quiere un apartado nuevo para diseñar esos tejidos rápido: crear vueltas completas del mismo punto desde el centro, cambiar después los detalles, ver en 2D y de forma realista cómo va quedando, y luego tejerlo paso a paso como en *Tejer*. Cada punto ocupa su propio espacio, así que cambiar uno puede romper el plano; la app debe avisarlo.

## Objetivos

1. Partir un tapete circular o una pieza rectangular y tener varias vueltas o filas en pocos toques.
2. Cambiar el punto de toda la vuelta, de cada repetición o de un solo sitio.
3. Ver el tejido con aspecto de hilo, no como símbolos ni cuadrícula.
4. Avisar dónde se ondula, dónde se ahueca y dónde las repeticiones no calzan, y ofrecer el arreglo.
5. Tejer el diseño por vuelta o fila, por grupo de puntos o punto a punto, sin perder el avance.
6. Aprender cada punto dentro de la plataforma, con ficha y videos.

## Fuera de esta prueba

- Formas irregulares, cuadrados tejidos en redondo, piezas unidas y tejido en 3D.
- Varios colores en un diseño.
- Elegir a mano en qué punto se clava cada uno: lo calcula la app.
- Orillas distintas del motivo en los rectángulos. Por eso, los calados cuyo borde necesita otros puntos quedarán aproximados.
- PDF o PNG del diseño, control por voz y crear puntos propios.

## Lo que la haría fracasar

- Decir «plano» con seguridad cuando no se ha probado con hilo: el aviso es una estimación y debe decirlo.
- Impedir un diseño porque no es plano: se avisa, nunca se bloquea.
- Dañar o esconder los proyectos de cuadrícula ya guardados.
- Que el dibujo se vea abstracto o que editar en el teléfono sea lento.

## Restricciones

- Todo ocurre en el navegador: IndexedDB para guardar y JSON para mover entre equipos. Los videos son lo único que necesita internet.
- Mecánica de puntos y orden de tejido en `src/lib/crochet`; canvas y controles en `src/components/crochet`. El color del hilo es dato del diseño; los de la interfaz salen de `src/styles.css`.
- Textos en español, de tú. Pruebas primero para el código de producto.
- El prototipo es desechable: sirve de referencia, no se copia.

## Formas de construirlo

| Opción | A favor | En contra |
|---|---|---|
| **1. Vueltas y filas con motivos que se repiten** | Rápida de usar, fácil de comprobar y de tejer por pasos | No cubre formas irregulares |
| 2. Puntos totalmente libres con simulación | Cubre cualquier forma | Lenta de usar; mucho más difícil de calcular y de explicar por pasos |
| 3. Instrucciones escritas y vista 3D | Muy expresiva | Hay que escribir código de puntos; no es diseñar mirando |

**Elegida por Johnny: la 1, como prueba de concepto.** Resuelve los tapetes y mantas que describió. Para no cerrar la 2, una única función convierte el diseño en la lista completa de puntos, cada uno con el punto en que se clava; dibujo, avisos y vista de tejer usan solo esa lista. **(P)**

## Dónde vive

Página propia, `/tejidos`, con dos etapas: **Diseñar** y **Tejer**. Se llega desde el encabezado y desde una tercera opción de la pantalla de bienvenida, «Diseñar un tejido». **(P)**

## El diseño como dato

- Nombre, forma (`círculo` o `rectángulo`), color del hilo, ancho de un punto bajo en cm (0,5 de inicio), ajuste «Alto de tu punto» (80–125 %) y lista de vueltas.
- Cada vuelta: un **motivo** (lista de 1 a 24 puntos), cuántas **repeticiones** y los **cambios sueltos** (posición → otro punto).
- Un rectángulo guarda además cuántas cadenas tiene la base.
- Límites: 60 vueltas y 10.000 puntos en total. **(P)**

Cambiar el motivo o las repeticiones de una vuelta borra sus cambios sueltos, porque las posiciones ya no significan lo mismo. Se avisa y se puede deshacer. **(P)**

### Puntos incluidos **(P)**

Ancho en puntos bajos. «Ocupa» es en cuántos puntos de la vuelta anterior se clava; «deja», cuántos ofrece a la siguiente.

| Punto | Ancho | Ocupa | Deja | Aumentos por vuelta | Cadenas para subir |
|---|---|---|---|---|---|
| Cadena | 1 | 0 | 1 | — | — |
| Punto raso | 1 | 1 | 1 | — | 0 |
| Punto bajo | 1 | 1 | 1 | 6 | 1 |
| Medio alto | 1 | 1 | 1 | 8 | 2 |
| Punto alto | 1 | 1 | 1 | 12 | 3 |
| Alto doble | 1 | 1 | 1 | 18 | 4 |
| Punto V (alto, cadena, alto) | 3 | 1 | 3 | 12 | 3 |
| Abanico de 5 altos | 5 | 1 | 5 | 12 | 3 |
| Bajo con picot | 1 | 1 | 1 | 6 | 1 |
| Puff | 1,5 | 1 | 1 | 12 | 3 |
| Piña | 1,7 | 1 | 1 | 12 | 3 |

El alto de cada punto, en anchos de punto bajo, es `aumentos ÷ 2π`; el de la cadena es 0,35 y el del raso 0,3, como en el prototipo. «Alto de tu punto» multiplica todos los altos. Un motivo necesita al menos un punto que se clave. Los nombres muestran sus sinónimos, porque cambian según el país.

### En qué punto se clava cada uno **(P)**

Las cadenas no se clavan. Los demás se reparten parejos: con `W` puntos que se clavan y `T` puntos que dejó la vuelta anterior, el número `k` va en `floor((k + 0,5) × T ÷ W)`, contando desde 0; así un abanico cae en el centro de su espacio y no en una orilla. Las posiciones siguen el orden en que se teje: en los rectángulos, donde la labor se gira, el lugar `b` de una fila corresponde al `T − 1 − b` de la anterior. El reparto se calcula con el motivo, sin los cambios sueltos: un punto cambiado hereda el lugar del que reemplaza, para que tocar uno no mueva a los demás. Si reemplaza a una cadena, va en el punto intermedio entre los de sus vecinos. `T` sí cuenta los cambios sueltos de la vuelta anterior. Si dos caen en el mismo, es un aumento; si se salta alguno, se dice cuántos. Si cae sobre una cadena, se teje «en el arco». La primera vuelta de un círculo va toda en el anillo; la primera fila, en la cadena base.

## Avisos

Ninguno bloquea. Todos los límites van juntos en un solo sitio para ajustarlos con muestras reales.

1. **Plano, en círculos.** Ancho de la vuelta contra la circunferencia que le toca: `2π ×` la suma de los altos desde el centro hasta esa vuelta, incluida. El alto de una vuelta es el del punto más alto de su motivo; un cambio suelto no la hace crecer. El agujero del centro solo se dibuja, no se cuenta. Hasta 8 % de diferencia, plano; de 8 a 15 %, leve; más de 15 %, fuerte. Si sobra se ondula; si falta se ahueca.
2. **Plano, en rectángulos.** Los mismos límites, contra el ancho de la cadena base.
3. **Por zona.** Alrededor de cada cambio suelto se compara el ancho de ese punto y sus 4 vecinos por lado, con los cambios y sin ellos, usando los mismos límites. Solo en vueltas de más de 8 puntos. Un alto cambiado por abanico pasa de 9 a 13: aviso fuerte. Sin cambios sueltos no se avisa por zona, porque un motivo con partes anchas y angostas es normal. **(P)**
4. **Repeticiones que no calzan.** Con `R` repeticiones y `T` puntos disponibles, hay aviso si `mcd(R, T) < min(4, R)`: los aumentos o saltos quedarían disparejos. No se aplica a la primera vuelta. **(P)**

La vuelta con aviso se marca en la lista con texto e icono, no solo color, y en el dibujo. Hay dos arreglos:

- **Dejar plana:** cambia solo las repeticiones de esa vuelta. Entre las cantidades que la dejan dentro del 8 %, elige la más plana de las que calzan; si ninguna calza, la más plana; si ninguna llega al 8 %, la más cercana. En los dos últimos casos el aviso se mantiene.
- **Ajustar desde aquí hacia afuera:** hace lo mismo con esa vuelta y las siguientes, en orden. **(P)**

Si el aviso viene de un cambio suelto, el arreglo que se ofrece es **Volver al punto original**, solo en ese sitio. «Ajustar desde aquí» no toca las vueltas que ya están sin avisos. Si un arreglo fuera a borrar cambios sueltos, primero dice cuántos y pide confirmar. **(P)**

Cambiar una vuelta nunca modifica otras por su cuenta; solo se recalculan sus avisos.

## Diseñar

```
┌ Tapete de la abuela ──────────── Diseñar | Tejer ┐
│                          │ Vuelta 6              │
│                          │ alto + 2 cadenas      │
│      (dibujo del         │ − 24 repeticiones +   │
│       tejido)            │ ⚠ Se ondula: sobra 11%│
│                          │ [Dejar plana]         │
│                          │ Cambiar en: Toda la   │
│                          │ vuelta/Cada rep./Uno  │
│  − zoom +   Ver todo     │ [Puntos…]             │
│                          │ 1 alto ×12       ✓    │
│  ≈ 32 cm de diámetro     │ …  [+ Agregar vuelta] │
└──────────────────────────────────────────────────┘
```

- **Empezar:** círculo o rectángulo, punto inicial y número de vueltas (6 altos de inicio); en rectángulos, además el ancho. La app crea vueltas planas del mismo punto. También hay un tapete de ejemplo, el de 11 vueltas descrito al final. **(P)**
- **Agregar vuelta** repite el motivo de la última con una cantidad que quede plana. Se puede duplicar o borrar cualquier vuelta.
- **Tocar un punto** en el dibujo lo selecciona, junto con su vuelta. Luego se elige el alcance y el punto nuevo. En el motivo se pueden agregar, quitar y mover puntos.
- Hay deshacer y rehacer. En el teléfono, el panel queda debajo del dibujo.
- El dibujo muestra hebras, sombra y volumen como el prototipo ([ejemplo](../../img/prueba-tapete.png)). La ondulación se indica con sombra; no se simula.
- Editar un diseño de 2.000 puntos debe verse en menos de 300 ms en este computador. Falta medir en un teléfono. **(P)**

## Tejer

- Avanza por **vuelta o fila**, por **grupo** (puntos seguidos iguales) o **punto a punto**. Lo hecho se ve normal, lo actual resaltado y lo pendiente tenue.
- Cada paso dice qué tejer y dónde: «2 altos en el siguiente punto», «salta 3; abanico en el siguiente», «alto en el arco». Si las cadenas de subir no reemplazan al primer punto, su paso dice dónde empieza la vuelta: «en el mismo punto del cierre» en los círculos y «en el primer punto» en las filas; si en un círculo hay que saltar, «salta 2 contando el del cierre; abanico en el siguiente».
- El comienzo, las cadenas para subir, el cierre con punto raso y girar la labor son pasos propios. No se dibujan ni cuentan en los avisos.
- En altos y altos dobles simples, las cadenas para subir reemplazan al primer punto; en los demás son adicionales. Decide el primer punto que se clava. Si el motivo empieza con cadenas, en los círculos la vuelta empieza a contarse desde ese primer punto y las cadenas se tejen al final; en las filas, esas cadenas se suman a las de subir. **(P)**
- Los círculos se tejen siempre por el derecho, en sentido antihorario. Las filas alternan dirección, y la primera va de derecha a izquierda. **(P)**
- Se reutilizan pantalla encendida, temporizador, notas por vuelta y teclas de *Tejer*.
- Si el diseño cambia, el avance vuelve al inicio de la primera vuelta modificada cuando esta ya estaba tejida, y un aviso lo dice; si no, se conserva. Al deshacer o rehacer, si no se tejió nada desde ese cambio, el avance vuelve a donde estaba. **(P)**

## Guardar

Los tejidos se guardan aparte de los proyectos de cuadrícula, con su propio formato, lista y versión, en la misma base de datos. Así, el formato actual no cambia y una versión anterior de la app los ignora en vez de apartarlos como dañados. **(P)**

Hay varios tejidos, autoguardado, rescate del último cambio al recargar, y exportar e importar JSON. Si se importa un archivo en el apartado equivocado, la app lo dice y ofrece abrirlo en el correcto. Un archivo dañado se rechaza sin tocar lo guardado.

`/tejidos` debe abrir y recargar sin internet después de la primera visita, igual que la página principal. Hoy el modo sin conexión solo cubre `/`, así que hay que ampliarlo.

## Aprender los puntos

Cada punto tiene una ficha con sinónimos, para qué sirve, pasos escritos y dibujo propio, disponible sin conexión. Debajo van hasta dos videos de YouTube de la investigación. El reproductor se carga solo al tocarlo, y siempre hay un enlace por si no se puede insertar. La lista de videos vive en un único archivo.

Nadie ha visto aún esos videos completos. Johnny debe revisarlos antes de publicar; un punto sin video aprobado muestra solo la ficha.

## Cómo sabremos que sirve

- El tapete de 11 vueltas de la investigación se puede crear desde la interfaz, sale plano dentro del 8 % y se puede tejer hasta el final. Probado con números: con estas reglas, las vueltas 6 y 7 avisan que sus repeticiones no calzan; es correcto que lo hagan.
- Cambiar un alto por un abanico en una vuelta plana señala esa zona, y deshacer quita el aviso.
- Diez vueltas de punto alto dan 12, 24, 36… hasta 120, y diez de punto bajo, 6, 12, 18… hasta 60, sin avisos.
- Una manta rectangular de un solo punto no tiene avisos.
- Los proyectos de cuadrícula existentes se abren igual que antes.
- **Con hilo:** Johnny teje un círculo plano de 6 vueltas y otro con una vuelta alterada. Si no coinciden con los avisos, se ajustan los límites. No hace falta para empezar, pero sí para dejar de llamarlo prueba.

### Receta del tapete de 11 vueltas

Repeticiones que da la regla de «Dejar plana», calculadas con números:

| Vuelta | Motivo | Repeticiones |
|---|---|---|
| 1 | alto | 12 |
| 2 | alto, cadena | 12 |
| 3 | alto | 36 |
| 4 | abanico | 9 |
| 5 | bajo | 54 |
| 6 | alto, 2 cadenas | 22 |
| 7 | piña, cadena, alto, cadena | 17 |
| 8 | bajo | 84 |
| 9 | punto V | 32 |
| 10 | abanico | 20 |
| 11 | bajo con picot, 2 bajos | 36 |

## Queda a criterio de quien lo construya

Nombres y división de archivos, forma interna de los tipos, técnica de dibujo y caché, uso de Web Worker, detalles visuales dentro del estilo actual y redacción exacta de textos y fichas.
