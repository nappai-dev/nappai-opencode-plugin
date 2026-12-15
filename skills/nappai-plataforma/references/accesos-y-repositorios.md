# Accesos, protección y repositorios

`nappai_platform(kind='access')` y `nappai_platform(kind='repos')`. Los dos hablan con la API de la
plataforma con la credencial de la persona: lo que su rol no le deja, tampoco te lo deja a ti, y el
error dice por qué. Todo lo que escribe pide permiso: primero `authorized=false` (la vista previa con el
cambio exacto), y con su sí la MISMA llamada con `authorized=true`.

## Quién puede qué en un flujo: `kind='access'`

Cada flujo tiene roles «tipo GitHub»:

| Rol | Qué añade |
|---|---|
| `read` (Lectura) | ver el flujo, sus versiones y ejecuciones; comentar |
| `run` (Ejecución) | ejecutarlo (playground y producción) |
| `write` (Escritura) | editarlo, crear versiones y ramas, abrir y aprobar propuestas, fusionar |
| `maintain` (Mantenimiento) | desplegar, borrar versiones, editar ramas de otros |
| `admin` (Administración) | compartir, gestionar accesos y la protección, borrar el flujo |

El rol de alguien es el mayor de:
- su rol en la cuenta: lector → Lectura, operador → Ejecución, constructor o admin → Administración;
- un rol propio en el flujo (colaborador);
- un compartido.

- **Ver**: `action='get'`, `flow_id` → `you`, `protection` y `collaborators`.
  - `you` es tu rol, de dónde viene (`source`), tus permisos y si el flujo sólo cambia por propuestas (`must_use_proposal`).
  - `collaborators` dice quién tiene acceso, con qué rol y por qué.
  - `scope='protection'` o `scope='collaborators'` devuelve sólo esa parte.
  - Úsalo antes de responder «¿quién puede desplegarlo?» o «¿por qué no puedo fusionar?».
- **Dar a un miembro de la cuenta un rol en ESTE flujo**: `action='update'`, `scope='collaborators'`, `data={'email': …, 'role': 'write'}`.
  - Sólo sube su rol de la cuenta, nunca lo baja.
  - Quitarlo: `action='delete'`, el mismo `scope`, `data={'email': …}`.
- **Alguien de FUERA de la cuenta**: `nappai_flow(action='share', email, permission=read|run|write|maintain)`.
  - `write` edita pero no despliega; `maintain` sí despliega.
- **Protección** (sólo el flujo principal; una rama usa la de su principal): `action='update'`, `scope='protection'`. En `data` van SÓLO los campos que cambian; el resto se queda como está.

  | Campo | Qué hace |
  |---|---|
  | `require_proposal` | el principal sólo cambia con propuestas de fusión, y su `main` en git queda de sólo lectura |
  | `required_approvals` | aprobaciones de otras personas antes de fusionar (de 0 a 10) |
  | `require_checks` | fusionar y desplegar piden comprobaciones que pasen |
  | `deploy_min_role` | rol mínimo para desplegar |
  | `merge_min_role` | rol mínimo para fusionar |
  | `deploy_only_merged_versions` | sólo se despliegan versiones que salen de una fusión |
  | `auto_deploy_on_merge` | al fusionar, se despliega sola |
  | `assistant_may_merge` | si tú puedes fusionar |
  | `admins_can_bypass` | los administradores pueden saltársela |
  | `dismiss_stale_approvals` | una aprobación caduca si cambian la rama o las resoluciones |
  | `require_no_changes_requested` | no se fusiona con «cambios pedidos» vigentes |

  - Quitarla entera: `action='delete'`, `scope='protection'`.
  - La vista previa enseña cada campo antes y después: léeselo.
- Cambiar accesos o la protección es de **Administración**. Si su rol no llega, díselo; no lo intentes por otro lado.

## Revisar una propuesta de fusión

`kind='merge_proposals'`, `action='review'`, `id=<n>`, con `data={'state': 'approved' | 'changes_requested' | 'commented', 'body': …}`.

- Sale con el nombre de la persona: es SU revisión.
- Hazlo sólo cuando ella te lo pida, y nunca si es la autora de la propuesta (la plataforma lo rechaza).
- Al pedir cambios o comentar, `body` dice qué y por qué.
- Delegar «resuelve y fusiona» NO incluye aprobar.

## Los repositorios: `kind='repos'`

Los de la pantalla «Repositorios» son de dos tipos:
- los de código de la persona (`kind` code);
- el de cada flujo (`kind` flow).

El de un flujo funciona así:
- `flow.json` ES el flujo: hacer un commit de `flow.json` cambia el flujo en NappAI, y llega como «Importado»;
- el resto es el proyecto Python generado desde él, que se regenera solo: no lo edites a mano;
- con `require_proposal`, su `main` es de sólo lectura.

| Quieres… | Llamada |
|---|---|
| ver los repositorios | `action='list'` (`data.q` filtra) |
| entrar en uno: datos, README, cómo clonarlo | `action='get'`, `id=<nombre>` |
| ver sus ficheros | `scope='files'`, `action='list'` (`data.path`, `data.ref`) |
| leer un fichero | `scope='files'`, `action='get'`, `data.path` |
| hacer un commit | `scope='files'`, `action='update'`, `data={'files': [{'path','content'} \| {'path','delete': true}], 'message', 'branch' \| 'new_branch'}` |
| la historia | `scope='commits'`, `action='list'`; un commit, `action='get'`, `data.sha` (`data.diff=true` con el diff) |
| ramas | `scope='branches'`: `list`, `create` (`data.name`, `data.from`), `delete` (`data.name`) |
| comparar | `scope='compare'`, `action='get'`, `data={'base','head'}` |
| pull requests | `scope='pulls'`: `list`, `get` (`data.number`), `create` (`data.title`, `head`, `base`, `body`), `update` (`state` open o closed), `comment`, `merge` (`data.style` = merge, squash o rebase) |
| clonarlo | `scope='clone'`, `action='get'` |
| credenciales de git | `scope='credentials'`: `list` y `delete` (revocar) |

- **Crear una credencial de git NO se hace desde el chat**: su token se enseña una vez y no debe pasar por aquí. Dile que la cree en «Repositorios → Credenciales de git».
- **El estado del código de un flujo**: `nappai_platform(kind='flows', action='repo', flow_id)` → `code.status`.
  - `up_to_date`: es el de su `flow.json`.
  - `pending`: se genera solo en minutos.
  - `stale`: el flujo aún no se convierte en Python; el porqué, en `reasons`.
  - `none`: todavía no hay código.
- Nunca nombres el servicio git que hay debajo: son «los repositorios de NappAI».
