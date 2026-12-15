# Ramas y propuestas de fusión

Una **rama** es una copia vinculada de un flujo, nacida de una de sus versiones, para cambiarlo
sin tocar el **principal**. Una **propuesta de fusión** (`#n`, numerada por principal) lleva lo
de la rama al principal. Es lo mismo que una rama y un pull request de GitHub, pero sobre el
lienzo: la persona lo ve en el historial de versiones del flujo, pestañas **Ramas** y
**Propuestas**.

- La rama es otro flujo de la misma cuenta, con su `flow_id`. Se abre en `/flow/<flow_id>`, se
  edita con `nappai_flow_apply` y tiene su playground.
- En una rama no se despliega, no se programa ni se comparte. Eso se hace en el principal,
  después de fusionar.
- La fusión la calcula y la escribe la plataforma. Tú lees el resultado, resuelves los
  conflictos y, con permiso, pides que fusione.

## Leer una propuesta

1. `nappai_platform(kind='merge_proposals', action='list', flow_id=<principal>)` lista las
   abiertas. Con `scope='all'`, todas.
2. `action='get'`, con `id=<n>`, trae la propuesta. Su `merge` tiene:
   - `changes.ours`: lo que cambió en el **principal** desde que nació la rama.
   - `changes.theirs`: lo que cambió la **rama**.
   - `auto_merged`: lo que se combinó solo, sin choque.
   - `conflicts`: lo que chocó. Cada uno trae `key`, `fingerprint`, `kind`, el nodo y el campo,
     los tres lados (`base`, `ours`, `theirs`), las `options` y, en textos largos, `hunks` (los
     trozos que chocan, línea a línea). Si ya está resuelto, también `resolution`.
   - `warnings`: aristas que se caen, credenciales que faltan, etc.
   - `result_hash`: la huella del resultado que se fusionaría.
3. Lo que falta está en `pending`: conflictos sin resolver o con la resolución caducada
   (`stale`, porque uno de los lados cambió después).
4. Los valores llegan **recortados**. Para escribir un valor a mano necesitas el campo entero:
   `action='get'`, `scope='value'`, `data={'key': <key>, 'side': 'base'|'ours'|'theirs'}`.
5. **Los secretos no salen nunca.** Sólo verás su huella (`fingerprint`). No pidas su valor ni
   intentes reconstruirlo.

`flow_id` es siempre el **principal**. Si te pasan una rama, la puerta usa su principal.

## Decidir cada conflicto

Antes de elegir, entiende qué quería cada lado. Lee `changes.ours` y `changes.theirs`. Si la
propuesta lo dice, lee también la descripción y los comentarios.

| Conflicto | Cómo decidir |
|---|---|
| **Prompt, instrucciones o texto largo** (`multiline`, con `hunks`) | **Combina la intención de los dos lados**: lee el campo entero de `ours` y de `theirs` (`scope='value'`) y escribe UN texto que conserve lo que aporta cada uno. Por ejemplo, el principal añadió «tutea al cliente» y la rama cambió el saludo: el resultado tutea Y usa el saludo nuevo. Sin marcadores de conflicto (`<<<<<<<`). `choice='manual'` con el `value` ENTERO del campo. |
| **Código** (PyCode, JsCode, SQL) | Igual: combina los dos cambios si son compatibles y comprueba que el código sigue siendo válido: los dos `import`, las dos funciones, nada repetido. Si son incompatibles (los dos reescriben la misma función de formas distintas), elige el lado que encaje con el resto del flujo resultante y dilo en la explicación. |
| **Un valor simple** (modelo, temperatura, un número, una opción) | Elige un lado (`ours` o `theirs`). La rama es el cambio que se propone, así que por defecto gana, salvo que el principal lo cambiara por un motivo que la rama no conoce (un modelo retirado, una URL nueva). |
| **Secreto** (credencial, API key, `field.secret=true`) | **Sólo `ours` o `theirs`**: `manual` está prohibido y la plataforma lo rechaza. Lo normal es `ours`, la credencial que usa el principal en producción. |
| **Nodo borrado en un lado y cambiado en el otro** (`node_delete_modify` / `node_modify_delete`) | ¿Sigue haciendo falta el nodo? Si la rama lo quitó a propósito (lo sustituye otro), `theirs`. Si el principal lo arregló y la rama sólo lo tocó de pasada, `ours`. |
| **El mismo nodo añadido en los dos** (`node_add_add`) | `both` conserva los dos: el de la rama se renombra y se recablea. Si son el mismo paso, quédate con uno. |
| **Conexiones** (`input_clash`, `edge_dangling`) | El resultado tiene que poder ejecutarse: una sola entrada en un campo que no es lista y ninguna arista colgando. |

Si de verdad no puedes decidir (las dos intenciones se contradicen y nada en la propuesta te
dice cuál vale), **pregúntaselo** con las dos opciones concretas antes de resolver.

## Explicar cada conflicto

Guarda las resoluciones con `action='resolve'`, `id=<n>` y
`data={'resolutions': [{key, fingerprint, choice, value?, explanation}]}`. Puedes mandar
varias de una vez.

- **Cada resolución lleva su `explanation`.** Sin ella no se guarda ninguna
  (`explanation_required`). Una o dos frases para la persona que revisa: qué elegiste y por
  qué. Por ejemplo: «Uno el saludo nuevo de la rama con el tuteo que añadió el principal». No
  basta con «elijo theirs».
- `key` y `fingerprint` se copian tal cual del conflicto. Si la huella cambió, la resolución
  queda `stale`: vuelve a leer y resuelve de nuevo.
- `choice=null` quita una resolución.
- Resolver no cambia el flujo ni pide permiso. Lo cambia la fusión.
- La persona ve tus resoluciones en la vista de la propuesta, marcadas como del asistente, y
  puede cambiarlas.

## Fusionar: siempre con permiso

1. Cuando `pending` esté vacío, llama a `action='merge'`, `id=<n>`, `authorized=false`. Te
   devuelve el **plan**: qué entra, cada conflicto resuelto con su explicación, los avisos y el
   `result_hash`.
2. **Enséñale el plan** en pocas líneas: los cambios de la rama, cómo resolviste cada choque y
   los avisos. Pregúntale si fusionas.
3. Si te dice que sí, repite **la misma llamada** con `authorized=true`, sin añadir nada.
   Fusiona exactamente lo que vio: la plataforma lo comprueba con el `result_hash`.
4. Si contesta `outdated` (la rama o el principal cambiaron entretanto), **no se ha fusionado**.
   Enséñale el plan nuevo y vuelve a preguntar.
5. Al fusionar, el principal tiene una versión nueva, `fusion-<n>`, que se guarda sola en su
   repositorio. **Sólo se despliega sola si el flujo tiene «desplegar al fusionar»** en su
   protección: NappAI la despliega, tras pasar sus comprobaciones si se exigen. Si no, desplegarla
   es aparte: ofrécelo, no lo hagas sin que lo pida. Antes de decir si está en producción,
   compruébalo con `kind='versions'`, `action='list'`.

Respuestas que no son un plan:

- `unresolved_conflicts`: quedan conflictos por resolver.
- `blocked`: la protección del principal pide algo que no depende de ti, como aprobaciones de
  otra persona o una petición de cambios vigente. Díselo con los `blockers`.
- `assistant_merge_disabled`: la protección no deja fusionar al asistente. Dile que la fusione
  él con el botón «Fusionar» de la propuesta. Tus resoluciones se quedan.
- `protected_flow`: el principal sólo cambia por propuestas. No intentes editarlo directamente.

## Lo que el asistente NO hace

- **No aprueba propuestas.** Las aprobaciones son siempre de una persona distinta del autor. Si
  la protección pide aprobaciones, dile quién puede darlas (quien tenga Escritura en el flujo).
- **No fusiona sin el sí** al plan que acaba de ver.
- **No toca secretos.** Sólo `ours` o `theirs`, nunca un valor escrito.
- **No guarda el lienzo de una rama en el principal ni al revés.** La plataforma lo rechaza
  (`flow_graph_of_branch`). Lo de una rama llega al principal con una propuesta.

## Ramas

- `nappai_platform(kind='branches', action='list', flow_id)` lista las ramas, cada una con su
  `flow_id`, su base, su última versión, si tiene borrador sin versionar (`draft_changed`), su
  propuesta abierta y su rama git (`nappai/branch/<nombre>` en el repositorio del principal).
- `action='create'`: `name` (como mucho 40 caracteres, tipo `nuevo-saludo`) y, si quiere, `id` =
  la versión de partida. Sin ella sale de la versión actual. Pide permiso.
- `action='update'` con `id=<flow_id de la rama>` la archiva. Con `scope='update_from_root'` le
  trae lo nuevo del principal, para probarlo en su playground antes de fusionar. Si chocan, no
  la actualiza: los conflictos se resuelven en la propuesta.
- Para proponer la fusión: `kind='merge_proposals'`, `action='create'`, `flow_id=<la rama>`,
  `data={'title', 'description'}`. Pide permiso. Hay una propuesta abierta por rama.
