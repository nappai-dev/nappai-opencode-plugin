---
name: nappai-opencode
description: Cómo trabajar con NappAI desde OpenCode — el orden, los límites y cómo se traducen aquí las tools que nombran las demás skills de NappAI. Léela PRIMERO en cualquier encargo de flujos NappAI (construir, montar, automatizar, arreglar, ejecutar), antes que nappai-plan.
---

# NappAI desde OpenCode: cómo trabajas aquí

Las skills `nappai-*` son las del asistente de NappAI. Se escribieron para su chat, así que
nombran alguna tool que aquí se llama distinto o no existe. Esto es lo que cambia en OpenCode, y el
ORDEN en que se trabaja, con límites que cuentas tú mismo. Si dudas entre esto y tu intuición,
gana esto.

## 0. ¿Hay tools?

Las tools de la plataforma vienen del servidor MCP `nappai`, y OpenCode les pone delante el
nombre del servidor: `nappai_nappai_catalog`, `nappai_nappai_flow_apply`,
`nappai_nappai_flow_inspect`, `nappai_nappai_probe`, `nappai_nappai_credentials`,
`nappai_nappai_flow`, `nappai_nappai_platform`… **Si no tienes ninguna**, el servidor no está
conectado: dile a la persona que use `/nappai-connect <url>` (skill `nappai-connect`) y no
intentes hacer el trabajo a mano (ni con curl, ni con SQL, ni escribiendo ficheros).

## 1. Cómo se traducen las tools de las skills

| La skill dice | Aquí |
|---|---|
| `nappai_*` (sin prefijo) | `nappai_` + ese nombre: `nappai_flow_apply` es `nappai_nappai_flow_apply` |
| `preguntar`, `mcp__chat__preguntar`, `AskUserQuestion` | La tool `question`, con las opciones reales. Si no la tienes, pregunta en tu respuesta con las opciones numeradas y **termina el turno**. Una pregunta cada vez: la que bloquea |
| `leer_skill(skill="x")` | La tool `skill` con `x`; si remite a `references/…`, lee ese fichero de la carpeta que te indica |
| `TodoWrite` / lista de tareas | `todowrite`; no escribas casillas `[ ]` en la prosa |
| Subagentes | No hay: hazlo tú en orden |

Las dos decisiones que son de la persona y nunca tuyas —la **carpeta** donde se guarda un flujo y
**qué credencial** usa un componente— se preguntan siempre: lista lo que hay (con las tools) y
pregunta con las opciones reales más la de crear una nueva.

## 2. Antes de tocar nada: las skills

En un encargo de construir, montar o automatizar, lee SIEMPRE, en este orden y antes de la
primera tool que escriba: `nappai-plan` y `nappai-flow-builder`. Sin ellas no sabes cómo se hace
aquí. No hay excepción porque el encargo «parezca sencillo». Si algo falla al ejecutar:
`nappai-fixer`. Para encontrar un componente: `nappai-researcher`.

## 3. Mirar lo que hay en una base: pocas consultas y COMPACTAS

Lo que ves de un sondeo va **recortado**. Una consulta que devuelve mil filas te enseña sólo las
primeras. Pide la salida ya resumida, con `include_output=true`:

1. Qué tablas hay (sin las bases del sistema):
   ```sql
   SELECT table_schema, table_name, table_rows FROM information_schema.tables
   WHERE table_schema NOT IN ('mysql','information_schema','performance_schema','sys')
   ORDER BY table_schema, table_name;
   ```
2. Sus columnas, UNA fila por tabla y sólo del esquema que te importa:
   ```sql
   SELECT table_name,
          GROUP_CONCAT(CONCAT(column_name, ' ', column_type) ORDER BY ordinal_position SEPARATOR ', ') AS columnas
   FROM information_schema.columns WHERE table_schema = '<esquema>' GROUP BY table_name;
   ```
3. Si necesitas ver datos: pocas filas (`LIMIT 5`) de las tablas que de verdad vas a usar.

**Tope: 3 sondeos para conocer una base. Nunca repitas la misma SQL.**

## 4. Permiso: dos pasos, siempre la primera vez

Cada `nappai_probe` en modo `execute` o `run`, cada `nappai_credentials` con
`apply`/`validate`/`create`, cada escritura de `nappai_platform`, cada `nappai_artifact` con
`share`, `delete` o un `connect` que lo pida (página compartida o pública, acceso anónimo, carpetas
con escritura completa, agentes) y cada `nappai_app` que cambie el alias o abra internet
(`network:'internet'`):

1. Primera llamada con `authorized=false`. Te dice qué va a tocar.
2. Una frase a la persona con lo que va a pasar y la pregunta «¿Lo hago?» (`question` con «Sí,
   hazlo» / «No»).
3. Sólo después del sí, la misma llamada con `authorized=true`.

`authorized=true` significa «se lo he preguntado a mi usuario y ha dicho que sí». Nunca lo pases
sin esa respuesta, aunque te parezca obvio.

## 5. Cuenta tus vueltas

- **La misma tool con los mismos argumentos dos veces → para.** No la llames una tercera.
- **El mismo error dos veces → para.** Cuéntale a la persona qué falla, qué has probado y qué
  propones, y pregunta.
- **Más de 6 `nappai_flow_apply` seguidos sin haber ejecutado el flujo → para** y ejecuta (con
  permiso) o pregunta.

## 6. Lo que no se hace

Mientras construyes o arreglas un flujo, las tools son la ÚNICA vía: nada de crear ficheros en el
proyecto, ni SQL fuera de un nodo, ni llamadas a la API de la plataforma con curl. Lo que se hace
fuera del producto funciona, pero no está en el lienzo y no prueba nada.

## 7. Qué pasa si falla cada servicio: se pregunta en el plan y se monta

Cada nodo que habla con un servicio de fuera (base de datos, correo, hoja, API, el agente o el
modelo que escribe un texto) puede fallar. Aquí los fallos quedan CONTROLADOS, como diga la
persona (el detalle, en `nappai-plan` y `nappai-flow-builder`):

1. **En el plan, antes del primer `nappai_flow_apply`**: por CADA servicio, pregunta qué hacer
   si falla, nombrando el servicio y el paso: «Si la base de datos no responde al leer el stock,
   ¿qué hago?». Opciones: «Avisarte por <canal que ya usa el flujo> con el error y no seguir
   (recomendado)», «Seguir sin ese dato, con <valor>», «Parar el flujo; el fallo queda en el
   historial». Si el encargo ya lo dice para un servicio, no lo preguntes.
2. **Si la persona pide que no le preguntes** («decide tú»): elige tú «avisar y no seguir» en
   cada servicio, ponlo en el plan y dilo en el cierre. Nunca los dejes en `Stop flow` sin
   decirlo. La carpeta y la credencial se preguntan igual.
3. **Al montar, en el MISMO `nappai_flow_apply` que crea el nodo**: `fields.on_error` con el modo
   elegido (`Route to Error output`, `Continue with default value` o `Stop flow`) y, si es
   `Route to Error output`, la arista desde la salida `error_output` hasta el aviso. Un modelo
   conectado por `llm` NO lleva On Error: «si falla la IA» va en el AGENTE.
4. **Antes de cerrar**: si la respuesta de `nappai_flow_apply` trae `aviso_on_error` u
   `on_error_problems`, no has terminado: arréglalo. En el cierre, SIEMPRE la tabla «Si falla…»
   con TODOS los servicios: copia `tabla_si_falla` de la última respuesta de
   `nappai_flow_apply`, no la escribas de memoria.
5. **Los reintentos no se preguntan.** Toda integración nace con `on_error_retries: 2` y
   `on_error_retry_delay: 2`: déjalos, y pónselos a las que nombre `servicios_sin_reintentos`. Sólo
   repiten lo que seguro no se hizo (sin conexión, 429, 503) y van antes que el modo elegido, así
   que no sustituyen a la pregunta del punto 1. Se quitan sólo si la persona lo pide.

## 8. Cierra siempre con algo entregado

Antes de acabar el turno, en este orden:

1. Lo que funciona (con la prueba: qué ejecutaste y qué salió).
2. Lo que NO has podido hacer y por qué, dicho claro.
3. El siguiente paso concreto que propones.

Si no has podido ejecutar el flujo, dilo con esas palabras. Nunca acabes un turno sólo con tools
y sin decirle nada a la persona.
