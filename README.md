# Glucosa (PWA)

App personal para registrar comidas (descripción y foto), glucosa (previa, actual, a 1 h y a 2 h) e insulina rápida y lenta. Todo se guarda solo en el celular (IndexedDB). No hay servidor ni cuentas.

## Qué incluye (versión 0.1.0)

- **Inicio:** botones para Comida, Insulina y Medición; tarjeta de pendientes que pide la glucosa a 1 h y 2 h; resumen y gráfico del día.
- **Comida:** descripción, tipo, foto (se comprime), glucosa previa (propone la última medición de las 3 h anteriores), actual, 1 h y 2 h, carbohidratos estimados y factores (ejercicio, caminé después, dormí mal, estrés, enfermo, comí tarde).
- **Hora:** se toma del celular; con "Cargar con otra fecha/hora" se carga tarde.
- **Historial:** por día, con gráfico; tocá un registro para editarlo o borrarlo.
- **Análisis:** promedio y tiempo en rango, promedio diario, ranking de comidas que más y menos subieron, comparación por factores.
- **Ajustes:** rango objetivo (por defecto 70–180 mg/dL), exportar CSV para el médico, copia de seguridad completa con fotos y restauración.

## Cómo instalarla en Android

Necesita servirse por HTTPS (cualquier hosting estático sirve: GitHub Pages, Netlify, Cloudflare Pages). Después:

1. Abrir la dirección en Chrome del celular.
2. Menú ⋮ → "Instalar app" o "Agregar a la pantalla principal".
3. Funciona sin conexión después de la primera carga.

## Probarla en la computadora

```
cd glucosa-app
python3 -m http.server 8000
```

Abrir http://localhost:8000.

## Limitaciones conocidas

- Los recordatorios de 1 h y 2 h aparecen dentro de la app; todavía no hay notificaciones del sistema.
- Si se borran los datos de Chrome o se desinstala la app, se pierden los registros. Hacer copia de seguridad seguido.
- La integración con FreeStyle Libre 2 queda para una etapa posterior.

## Al actualizar archivos

Subir el número de `CACHE` en `sw.js` para que el celular baje la versión nueva.
