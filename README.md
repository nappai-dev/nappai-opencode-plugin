# Plugin de NappAI para OpenCode

Trae a [OpenCode](https://opencode.ai) las skills con las que el asistente de NappAI construye
flujos —planificar, investigar el catálogo, construir y arreglar, y además migrar desde n8n, Make
o Zapier, montar un RAG o un agente de voz y llevar la cuenta—, los comandos `/nappai-*` y el
servidor MCP de la plataforma, que es lo que convierte esas instrucciones en cambios reales sobre
un lienzo.

Es el hermano de [`nappai-plugin`](https://github.com/nappai-dev/nappai-plugin) (Claude Code) y de
[`nappai-codex-plugin`](https://github.com/nappai-dev/nappai-codex-plugin) (Codex): las mismas
skills, empaquetadas como un plugin de OpenCode.

Probado con OpenCode 1.18.

## Instalar

El repositorio es privado y no está en npm, así que se clona y se apunta OpenCode a la carpeta:

```sh
git clone https://github.com/nappai-dev/nappai-opencode-plugin.git ~/.nappai/opencode-plugin
opencode plugin -g file://$HOME/.nappai/opencode-plugin
```

`opencode plugin -g` lo añade a la lista `"plugin"` de tu `~/.config/opencode/opencode.json`;
sin `-g`, sólo al proyecto en el que estás (`.opencode/opencode.json`). A mano es lo mismo:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["file:///home/<tú>/.nappai/opencode-plugin"]
}
```

Para actualizar: `git -C ~/.nappai/opencode-plugin pull` y reabre OpenCode.

## Poner en marcha

El plugin trae las skills y los comandos; las tools vienen del **servidor MCP** de tu despliegue,
y para él hace falta tu **API key de plataforma** —la misma con la que se llaman los flujos por
API, no un token de sesión—.

**1. Deja la key en un fichero que sólo tú puedas leer** (en tu terminal, no en el chat):

```sh
mkdir -p ~/.nappai
printf '%s' 'PEGA_TU_API_KEY' > ~/.nappai/api-key
chmod 600 ~/.nappai/api-key
```

Si ya usas el plugin de Claude Code o el de Codex, ese fichero ya existe. El `printf` en vez de
`echo` es a propósito: con `echo` el fichero se queda con un salto de línea al final.

**2. En OpenCode:** `/nappai-connect https://<host>/flow-editor-mcp/mcp` (en desarrollo,
`http://localhost:5163/flow-editor-mcp/mcp`). Comprueba la key contra el servidor **antes** de
guardar nada, y guarda la URL en `~/.nappai/mcp-url`.

**3. Reabre OpenCode.** Al arrancar, el plugin declara el servidor `nappai` con esa URL, la key en
la cabecera `Authorization` y 10 minutos de timeout. `/nappai-status` o `opencode mcp list` lo
confirman.

**El timeout importa.** OpenCode corta una petición MCP a los 5 s si no se le dice otra cosa, y
aplicar un flujo grande o ejecutarlo tarda mucho más.

**Tu `opencode.json` no se toca**, y la key no se copia a ningún fichero de OpenCode: se lee al
arrancar. Si ya declaras tú un `mcp.nappai`, el plugin respeta el tuyo.

### Por variables de entorno

`NAPPAI_MCP_URL` y `NAPPAI_API_KEY` ganan a los ficheros. Sirven para tener un despliegue por
terminal (local en una, dev01 en otra) sin reconectar:

```sh
NAPPAI_MCP_URL=https://<host>/flow-editor-mcp/mcp NAPPAI_API_KEY=… opencode
```

**No escribas la key en el chat**: lo que se teclea ahí queda en la transcripción de la
conversación y viaja al modelo en cada turno.

## Los comandos

| Comando | Qué hace |
|---|---|
| `/nappai-connect <url>` | Comprueba la key contra el servidor y guarda la URL. Repetirlo la **reemplaza** |
| `/nappai-status` | Qué URL y qué key usará el plugin, si el servidor contesta (y con cuántas tools) y si OpenCode lo ve |
| `/nappai-disconnect` | Olvida la URL guardada. No borra la key |

## Qué trae

| Skill | Cuándo entra |
|---|---|
| `nappai-opencode` | Primero: cómo se trabaja con NappAI desde OpenCode y cómo se traducen aquí las tools que nombran las demás |
| `nappai-connect` | Conectar, comprobar o desconectar el MCP |
| `nappai-plan` | Convierte el encargo en un plan y pide conformidad antes de tocar el lienzo |
| `nappai-researcher` | Averiguar qué componente existe o qué espera de verdad una API |
| `nappai-flow-builder` | Montar y configurar: topología, campos, `operation`, código y prompts |
| `nappai-fixer` | El flujo ya está montado y falla: ejecutar, leer la traza y corregir |
| `nappai-importar` | Traer un flujo de n8n, Make o Zapier |
| `nappai-rag` | Un agente que responde desde documentos |
| `nappai-voz` | Agentes de voz: llamadas, centralitas, publicarlos y probarlos |
| `nappai-plataforma` | La cuenta fuera del lienzo: API keys, equipo, consumo, credenciales, entornos |

En OpenCode las tools salen con el nombre del servidor delante: `nappai_nappai_flow_apply`,
`nappai_nappai_catalog`… La skill `nappai-opencode` se lo explica al modelo.

## Desinstalar

Quita la entrada de la lista `"plugin"` de tu `opencode.json`, y:

```sh
rm -rf ~/.nappai/opencode-plugin    # el plugin
rm ~/.nappai/mcp-url                # la URL
rm ~/.nappai/api-key                # la key, si no la usa otro plugin
```

---

## Para quien mantiene esto

| | |
|---|---|
| `index.js` | El plugin: un hook `config` que añade las skills (`skills.paths`), los tres comandos y el servidor MCP |
| `package.json` | **El único sitio** donde se toca la versión |
| `skills/nappai-opencode/` | Propia: la traducción a OpenCode y el orden de trabajo (adaptada del manual del arnés OpenCode del asistente, `deploy/arnes/agente/skills/opencode/MANUAL.md` del AI-backend) |
| `skills/nappai-connect/` | Propia: conexión, con los scripts que ejecutan los comandos |
| `skills/nappai-*` (el resto) | **Copiadas**, no se editan aquí |
| `FUENTE.json` | De qué commit de `nappai-plugin` salieron las copiadas |
| `sincroniza.py` | Las trae de nuevo |
| `tests/` | `npm test` (Node 20+, sin dependencias) |

*La superficie de cara al usuario —comandos, descripciones de las skills de conexión, mensajes de
los scripts— está en inglés; los comentarios de mantenimiento, en español.*

Las skills **no se escriben aquí**: viven en `.claude/skills/` del AI-backend y las publica
`nappai-plugin`. Para traer una versión nueva:

```sh
python3 sincroniza.py ../nappai-plugin --ref develop
# sube "version" en package.json
git add -A && git commit && git push
```

`sincroniza.py` copia con `git archive` del commit pedido, nunca lo que haya sin commitear en ese
checkout.
