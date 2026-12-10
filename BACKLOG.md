# Backlog

Features anotadas para programar paso a paso (Gaston escribe el código, Claude guía y revisa).

## 1. Insulina dentro del formulario de comida

**Problema:** hoy la insulina se carga aparte, y el campo "A 1 h" del formulario de comida se puede confundir con la dosis.

**Idea:**
- Agregar al formulario de comida un bloque opcional "Insulina rápida" con unidades.
- Al guardar, crear también un registro `kind: 'insulin'` con la misma hora (o guardar `insulinUnits` dentro de la comida; decidir juntos).
- Aclarar las etiquetas de glucosa: "Glucosa a 1 h (mg/dL)" y "Glucosa a 2 h (mg/dL)".

**Archivos:** `index.html` (formulario `.f-meal`), `app.js` (submit del formulario, `itemHTML`, export CSV).

## 2. Tiempo de espera después de la insulina rápida, con alarma

**Problema:** después de la insulina rápida hay que esperar unos minutos antes de comer.

**Idea:**
- En Ajustes, un campo "Minutos de espera después de la insulina rápida" (el valor lo define Gaston con su médico; sin valor por defecto médico).
- Al guardar una insulina rápida, mostrar una cuenta regresiva en Inicio ("Podés comer a las 14:35").
- Al llegar a cero, sonar/vibrar y mostrar una notificación.

**A tener en cuenta:** una PWA con la pantalla apagada no puede garantizar la alarma exacta. Opciones a evaluar: notificación con Service Worker mientras la app está abierta o en segundo plano reciente, o mostrar el botón "Poner alarma en el reloj de Android" (intent) como respaldo.

**Archivos:** `index.html` (Ajustes e Inicio), `app.js` (`settings`, guardado de insulina, `renderPending`), `sw.js` (notificaciones).
