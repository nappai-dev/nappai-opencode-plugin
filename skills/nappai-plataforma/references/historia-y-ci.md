# Historia de cambios y comprobaciones (integración continua)

Cada flujo guarda **todos sus cambios** en su repositorio git: cada guardado (del editor, tuyo,
de la voz o de un push hecho fuera de NappAI) es un **commit** en la rama git de su línea. La
línea es el flujo principal (rama `main`) o una rama del flujo (`nappai/branch/<nombre>`, ver
[fusiones.md](fusiones.md)). Las **versiones** son etiquetas sobre esos commits. La persona lo
ve en el historial del flujo, pestaña **Cambios**, y deshace con Ctrl+Z / Ctrl+Y (eso es suyo:
tú no lo usas).

Encima van las **comprobaciones**: validación del flujo y sus **casos de prueba**. Corren
solas al crear una versión, al abrir o mover una propuesta de fusión y antes de desplegar.

Las tres puertas son de `nappai_platform` y hablan con la plataforma con la credencial de la
persona, así que se aplican sus permisos: leer es ver versiones; revertir, volver a un punto y
cambiar los casos es editar esa línea. **Un principal protegido sólo cambia por una rama**
(`protected_flow`).

Si la historia está apagada en esa instalación, `changes` lo dice (`git_history: false`): usa
las versiones (`kind='versions'`).

## La historia: `kind='changes'`

`flow_id` = el principal o una rama: cada línea tiene su historia.

1. `action='list'` → los cambios, del más nuevo al más viejo (`limit`, 20 por defecto). Cada
   uno trae `seq` (su número en la línea), `kind` (`edit`, `undo`, `revert`, `restore`,
   `merge`, `import`, `tests`, `initial`), `via` (`user`, `assistant`, `git`, `system`),
   `message` (qué cambió: «Agente · System Prompt», «+ Consulta MySQL»…), `author`, `created`,
   `status` del commit y `versions` (las etiquetas de versión que tiene). Más: `has_more` y
   `next` (`data={'before': <seq>}`). Un push desde fuera con un `flow.json` que no es un flujo
   llega como `kind='import'`, `status='invalid'` y su `error` (el porqué): el flujo de NappAI
   no cambia; dilo con esas palabras y que lo arregle con otro push. Encima de un push que sí
   vale, NappAI añade un commit «Código generado desde flow.json» (no es un cambio del flujo).
2. `action='get'`, `id=<seq>` (o el `id` del cambio) → `did`: lo que hizo ESE cambio, nodo a
   nodo y campo a campo (altas, bajas, campos cambiados, aristas), comparado con el punto
   anterior. Los secretos salen tapados (`<secreto 1a2b3c4d>`): sabrás que cambió, no su valor.

«¿Quién cambió el prompt?», «¿qué se tocó ayer?» → `list` y, del que interese, `get`.

## Revertir un cambio

«Deshaz lo que hizo X», «quita ese cambio pero deja lo demás»: `action='revert'`, `id=<seq>`.
Deshace **sólo ese cambio** con un cambio nuevo encima; lo que vino después se queda.

1. Llama con `authorized=false`. Pueden pasar dos cosas:
   - Que choque con cambios posteriores en los mismos campos: vuelve
     `reason='unresolved_conflicts'` con `conflicts` (cada uno con `key`, el nodo, el campo,
     `current` = lo que tiene ahora y `reverted` = lo que tendría) y `pending`. **Pregúntale**
     qué quiere en cada uno y vuelve a llamar con
     `data={'resolutions': [{'key': …, 'choice': 'current' | 'revert'}]}` (una por cada `key`
     de `pending`).
   - Que no choque (o ya estén decididos): vuelve el **plan** (`permission_required`).
2. Enséñale el plan (qué cambio se revierte, el resumen y cómo quedan los conflictos) y, con su
   sí, repite **la misma llamada** con `authorized=true`.
3. El lienzo se recarga solo. **No está desplegado**: desplegar es aparte.

## Volver a un punto

«Déjalo como estaba el lunes», «vuelve a antes de que tocara el agente»: `action='restore'`,
`id=<seq>`. Devuelve el flujo **entero** a como estaba tras ese cambio, con un cambio nuevo (no
se pierde nada de la historia: también se puede revertir).

- `authorized=false` trae `would_change`: lo que cambiaría respecto a ahora. Si es idéntico,
  `nothing_to_change`. Enséñaselo y, con su sí, `authorized=true`.
- Si sólo quiere quitar UN cambio y conservar lo posterior, es `revert`, no `restore`.

## Las comprobaciones: `kind='checks'`

Una comprobación es de un **sujeto**: una versión (`version`), una propuesta de fusión
(`proposal`, sobre el resultado de la fusión) o el borrador guardado (`draft`). Tiene dos partes:

- **Validación** (sin modelo): componentes que no existen, nodos mal formados, conexiones a
  puntos que no existen, campos obligatorios vacíos, credenciales que faltan o no existen, ciclos.
  Cada aviso trae `severity` (`error` | `warning`), el nodo, el campo y `message`.
- **Casos de prueba** (`kind='ci_tests'`): el flujo se ejecuta una vez por caso y se compara su
  salida. Si la validación encuentra algo que impide ejecutar (una credencial que falta, un
  componente que no existe, un ciclo), los casos no se ejecutan y lo dicen.

`status`: `queued` | `running` | `passed` | `failed` | `error`.

- `action='list'`, `scope='version'|'proposal'|'draft'`, `data={'subject_id': …}` → la última
  de ese sujeto. `action='get'`, `id=<check id>` → una concreta. Con `wait` (hasta 50 s) espera
  a que termine.
- `action='run'` las lanza (por defecto sobre el borrador). **Ejecuta el flujo** con cada caso
  (un modelo, un correo o un servicio externo del flujo se llaman de verdad), así que **pide
  permiso** (`authorized=false` primero). Después espera hasta `wait` segundos (40 por
  defecto); si no ha terminado, vuelve a leerla con `get`.
- Cuéntale el resultado así: si pasan, una frase; si fallan, qué errores de validación y qué
  casos (con sus `failures`). Arreglar el flujo, sólo si te lo pide.
- Si la protección del flujo exige comprobaciones (`RequireChecks`), una propuesta no se fusiona
  ni una versión se despliega sin una que haya pasado: lo verás como bloqueo
  (`checks_pending`, `checks_failed`, `checks_required`). Lánzalas, espera y dile cómo quedan.

## Comprobar y desplegar

«Despliégala si pasan las pruebas», o un despliegue que vuelve con `checks_required` o
`checks_failed`: `nappai_platform(kind='versions', action='deploy', flow_id, id=<versión>,
data={'run_checks': true, 'wait': 30})`. Con permiso, como todo despliegue (`authorized=false`
primero: la vista previa lo dice).
- Si el flujo pide comprobaciones, se lanzan y **la versión se despliega SOLA cuando pasan**; si
  fallan, no se despliega. Con `wait` (hasta 50 s) esperas el resultado: `deployed`,
  `checks_status` (`passed`, `failed`, `error` o aún en marcha) y `check_id`.
- Si aún no han terminado, dilo así («se despliega sola cuando pasen») y, si quiere saber cómo van,
  `kind='checks'`, `action='get'`, `id=<check_id>`.
- Si el flujo no pide comprobaciones, se despliega como siempre.
- Si la protección dice otra cosa (sólo versiones de fusión, un rol mayor para desplegar), el
  despliegue vuelve con el motivo (`sin_permiso` y su frase): díselo tal cual, sin rodeos.

## Los casos de prueba: `kind='ci_tests'`

Viven en el repositorio de la línea (`tests.json`) y **los escribe quien publica**. No son los
de `kind='tests'` (la suite con la que tú pruebas mientras construyes).

```json
{ "cases": [ { "name": "Saluda en español", "input": "Ana|es",
               "tweaks": {},
               "expect": [ { "type": "contains", "value": "Hola" } ] } ] }
```

- `input` va a la entrada de chat (o de texto) del flujo. Si el flujo tiene varias entradas de
  texto y cada una necesita un valor distinto, deja `input` vacío y usa `tweaks`
  (`{"<id del nodo>": {"input_value": "…"}}`, con los ids de `nappai_flow_inspect`).
- `expect`: `contains`, `not_contains` (no distinguen mayúsculas ni cuentan espacios de sobra),
  `equals` (sin contar espacios de sobra) y `regex`. El caso pasa si se cumplen todas.
- `action='get'` → los casos que hay. `action='update'` con `data={'cases': [...]}`
  **reemplaza la lista entera** (lee primero y manda todos, también los que no cambian). Pide
  permiso: la vista previa dice qué casos se añaden, cambian o se quitan. Se guarda como un
  cambio del flujo (`kind='tests'` en la historia).
- Proponlos al crear una versión importante o al preparar una propuesta: dos o tres casos que
  digan lo esencial («saluda en el idioma pedido», «no inventa precios»). Pocos y claros. No
  pongas casos que dependan de algo que cambia cada vez (la hora, un dato vivo) con `equals`.
