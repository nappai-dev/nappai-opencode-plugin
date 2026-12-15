# Roles y permisos de la organización

Cómo funcionan los permisos en NappAI y cómo los gestionas por la persona con `nappai_platform`.

## El modelo, en cinco frases

1. Un **permiso** es `recurso.acción` (`flow.edit`, `credential.use`, `storage.write`,
   `assistant.act`…). El catálogo entero, con qué es de sólo lectura y dónde se puede conceder:
   `kind='permissions', action='list'`.
2. Un **rol** es un conjunto de permisos. Hay **predefinidos** (Propietario, Administrador,
   Administrador de personas, Auditor, Facturación, Miembro, Constructor, Operador, Lector, Agente de
   llamadas, Usuario de apps, Gestor de credenciales, y en un flujo Lectura · Ejecución · Escritura ·
   Mantenimiento · Administración) y **propios** de la organización. Un predefinido (menos el Propietario,
   que siempre lo tiene todo) se puede **cambiar para la organización** —lo notan todos los que lo
   tienen— y **volver a los de NappAI**; también se puede duplicar para tener uno propio.
3. Una **asignación** da un rol a una persona, un grupo o una cuenta **en un ámbito**: la organización,
   un espacio, una carpeta o un recurso (flujo, credencial, entorno, app, artefacto, agente de voz…).
   Lo de arriba vale para lo de abajo (organización → espacio → carpeta → recurso). Es **aditivo** y la
   **caducidad es opcional**: sin fecha, no caduca nunca. El rol de una persona en la organización (su
   fila del equipo) es la pertenencia misma y no caduca.
4. Las **barreras** las pone el Propietario: niegan unos permisos a todos en la organización o en un
   espacio, sea cual sea su rol (salvo los exentos). Ganan a todo.
5. Un miembro **sin asignaciones no ve nada**; los de antes de la reforma tienen su rol de siempre a
   nivel organización, así que nadie notó el cambio.

## Lo que TÚ puedes hacer

Exactamente lo que puede la persona, ni más: **tú no decides ningún permiso**. Cada llamada la decide la
plataforma con su sesión. Además, por usar el asistente necesita `assistant.use` para que leas y
`assistant.act` para que cambies algo.

- **«¿Qué puedo hacer?»** → `kind='permissions', action='get'` (su organización, cada espacio, sus
  grupos y sus roles). En un flujo concreto: `get` con `flow_id`. «¿Puedo X?» → `get` con
  `data={checks: [{permission, resource_type?, resource_id?}]}`.
- **«¿Por qué Ana (no) puede desplegar este flujo?»** → `kind='explain', action='get'` con
  `data={permission: 'flow.version.deploy', email: 'ana@…'}` y `flow_id`. Cuéntalo en una frase por
  concesión («por el rol Constructor en el espacio Ventas, vía el grupo Comercial») y por denegación
  (una barrera, una regla del flujo, el alcance de una API key, o que no tiene `assistant.act`).
- **Dar acceso** a alguien en algo → `kind='assignments', action='create'` con
  `data={principal_type: user|group|account, email|principal_id, role_id, scope_type, scope_id,
  expires_at?}`. El rol puede ir por nombre («Escritura» en un flujo, «Lector», o uno propio). En un
  recurso basta con poder compartirlo; a nivel organización hace falta `role.assign`.
- **Cambiar o quitar la caducidad** de un acceso que ya existe → `kind='assignments', action='update'`
  con `data={expires_at: '<fecha>'}` o `data={expires_at: null}` (no caduca).
- **Quitar un acceso** → `kind='assignments', action='delete'` con su `id` (de `list`). Cuenta como
  BORRAR: si la organización no deja borrar al asistente, di dónde se hace.
- **Cambiar un rol predefinido** («que los Lectores puedan reintentar ejecuciones») → `kind='roles',
  action='update'` con su id o nombre y `data.add` / `data.remove` (o `data.permissions` entera). Sólo
  cambian los permisos y vale en **toda la organización**: díselo en la vista previa. `overridden`,
  `added_vs_nappai` y `removed_vs_nappai` dicen cómo difiere; `action='restore'` lo devuelve a los de NappAI.
  El Propietario no se cambia y ningún predefinido se borra.
- **Roles propios** → `kind='roles'`: `create` con la lista de permisos, o `duplicate` de otro y `update`
  con `data.add` / `data.remove`. Si sólo quiere ajustar un predefinido, cambiarlo es más sencillo.
- **Grupos** → `kind='groups'`; meter o sacar gente: `update` con `scope='members'` y
  `data={add: [...], remove: [...]}`.
- **Personas** → `kind='members'` (`create` invita y **envía un email**; `delete` la saca de la
  organización: cuenta como borrar).
- **Espacios** → `kind='spaces'`; mover flujos, carpetas, credenciales o entornos a uno: `move`.
- **Barreras** → `kind='barriers'`: sólo el Propietario.
- **Alcance de una API key** → `kind='api_key_scope'` (`get` / `update` con `mode=inherit|restricted`).
- **Pedir acceso** cuando algo se le deniega → `kind='access_requests', action='create'` con el rol, el
  ámbito y una `justification`; quien pueda concederlo lo aprueba (`approve`) o lo deniega (`deny`).
  Al aprobar: sin `expires_at` valen las horas pedidas; con `expires_at: null` no caduca.
- **Revisiones de acceso** → `kind='access_reviews'`: crear, que el revisor decida `keep`/`revoke` en
  cada elemento (`update`), y cerrar (`close`, con qué pasa con lo pendiente).
- **Directorio (SCIM)** → `kind='scim'`: los tokens con los que el directorio de la empresa (Entra ID,
  Okta…) da de alta personas y grupos. Pide `directory.manage`, que sólo tiene el Propietario. El secreto
  de un token se enseña UNA vez: dáselo a la persona para que lo pegue en su directorio.

Toda escritura pide permiso: primero `authorized=false` (te devuelve el cambio exacto, con el rol y la
persona ya resueltos), se lo enseñas, y con su sí repites la llamada con `authorized=true`.

## Cuando la plataforma dice que no

El rechazo trae un `code`. No lo intentes por otro camino; explícalo así:

| `code` | Qué le dices |
|---|---|
| `forbidden` | Que su acceso no lo permite (y qué permiso falta). Ofrécele **pedir acceso**. |
| `escalation` | Que nadie concede permisos que no tiene él mismo en ese ámbito, ni edita un rol que tiene asignado, ni cambia sus propias asignaciones. Que lo haga quien sí los tenga. |
| `barrier` | Que una barrera del Propietario lo impide; sólo el Propietario puede quitarla o eximirle. |
| `assistant_not_allowed` | Que su rol no le deja hacerlo a través del asistente (`assistant.use` / `assistant.act`): que lo haga desde Ajustes → Organización o que pida ese permiso. |
| `role_in_use` | Que el rol tiene asignaciones: quitarlas antes o borrarlo con `force` (que las borra también: avísale). |
| `protected_flow`, `branch_forbidden`, `deploy_restricted`, `merge_restricted` | Las reglas del flujo de siempre (protección del principal, ramas): skill de fusiones. |

Nunca adivines un permiso ni digas «ya lo tienes» sin haberlo comprobado con `kind='permissions'` o
`kind='explain'`.
