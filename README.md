# GymPlanner

PWA para apuntar las series del gimnasio (peso, repeticiones y RIR) y medir la sobrecarga progresiva.
Sin servidor ni cuentas: los datos se guardan en el móvil (IndexedDB) y se copian a mano desde Opciones.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Abrirla en el ordenador |
| `npm run dev:movil` | Abrirla también desde el móvil, en la misma wifi (sin instalar ni modo sin conexión: exigen HTTPS) |
| `npm test` | Tests de la lógica y de la base de datos |
| `npm run build` | Versión para publicar, en `dist/` |
| `npm run icons` | Regenerar los iconos |

En desarrollo, al final de Opciones hay un botón que carga medio año de datos de ejemplo. No sale en la versión publicada.

## Dónde está cada cosa

- `src/domain/`: reglas sin interfaz. `rest.ts` (descansos), `progression.ts` (cuándo y cuánto subir) y `metrics.ts` (volumen, 1RM, récords). Las fuentes científicas están en los comentarios.
- `src/db/`: datos. Para cambiar el esquema, añadir una `version()` nueva en `db.ts`; nunca editar las anteriores. Un ejercicio nuevo del catálogo también necesita la suya para llegar a quien ya usa la app.
- `src/pages/` y `src/components/`: pantallas y piezas comunes.

## Al publicar

Los datos van ligados a la URL. Si cambia la dirección, hay que guardar una copia en la antigua y restaurarla en la nueva.
