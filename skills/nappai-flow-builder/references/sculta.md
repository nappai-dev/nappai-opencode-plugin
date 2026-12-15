# Piezas CAD paramétricas con Sculta

Consulta `nappai_catalog(action="get", name="ScultaCAD", operation=...)` para cada operación. El componente no
calcula nada en el flujo: un servicio privado del despliegue ejecuta el motor CAD en un contenedor aislado y deja
tres archivos en el Storage de la cuenta, en `files/sculta/<job_id>/`: `model.glb` (modelo 3D), `preview.png`
(vistas) y `drawing.svg` (plano acotado en mm), más `manifest.json`. El flujo recibe referencias (rutas, tamaños y
huellas SHA-256), nunca los bytes.

1. **Plantilla y cotas.** El piloto tiene una plantilla, `template=mounting_plate_v1`: una placa rectangular con
   cuatro taladros pasantes. `dimensions_json` es un objeto JSON con exactamente cinco números en milímetros
   (máximo 3 decimales): `width_mm` y `height_mm` de 20 a 300, `thickness_mm` de 1 a 25, `hole_diameter_mm` de
   2 a 30 y `edge_margin_mm` de 2 a 100 (del borde al centro de cada taladro). El margen debe ser al menos el
   radio del taladro más 1 mm, y entre taladros debe quedar 1 mm. Ejemplo:
   `{"width_mm": 80, "height_mm": 60, "thickness_mm": 4, "hole_diameter_mm": 5, "edge_margin_mm": 10}`.
   Si el usuario da otra unidad, convierte a mm; si pide otra forma de pieza, explica que el piloto solo tiene esta
   plantilla.
2. **Flujo A · Generar pieza CAD.** `ScultaCAD` con `Operation=Generate`, `template` y `dimensions_json`. Deja
   `request_key` vacío salvo que el usuario quiera recalcular una pieza ya hecha: vacío reutiliza la pieza con las
   mismas cotas; una clave nueva vuelve a generar. Conecta `result → Parse Data.data` y
   `Parse Data.text → Text Output.input_value`, con la plantilla `Trabajo {job_id}. Estado {status}.` El flujo
   responde al momento con el recibo; la pieza se calcula fuera del flujo. Deja **On Error** con reintentos `0`.
3. **Flujo B · Recuperar pieza CAD.** `Webhook` → `ScultaCAD` con `Operation=Get Result` → Parse Data → Text
   Output. Conecta `Webhook.output_data → ScultaCAD.job`. Plantilla con `{artifacts.model.path}`,
   `{artifacts.preview.path}`, `{artifacts.drawing.path}` y `{manifest.sha256}`. B solo lee, comprueba las huellas
   de los tres archivos y no necesita **Runner Token**. El aviso puede llegar dos veces: no añadas en B acciones
   con efectos sin deduplicar por `event_id`.
4. **Sin webhook.** Para consultar a mano, `Get Status` con `job_id` devuelve el estado (y `error.code` si falló,
   por ejemplo `invalid_geometry`); cuando sea `succeeded`, `Get Result` con el mismo `job_id` devuelve las
   referencias.
5. **Entrega.** Crea cada flujo con `nappai_flow(action="create")` y aplica su grafo con su propio ID. Si piden
   JSON importables, exporta cada flujo con `nappai_platform(kind="flows", action="export", scope="json")`
   siguiendo el protocolo de vista previa y autorización de `nappai-plataforma`. Deja **Runner Token** vacío:
   la persona elige la variable secreta de su cuenta tras importar A. Explica que el administrador debe registrar
   el ID del flujo B desplegado para que el aviso llegue al terminar cada pieza.
6. **Mostrar o usar los archivos.** Las rutas son de Storage: para abrir el SVG o el PNG en otro flujo usa
   `NappaiStorageFiles` con `Operation=Get File`, `selection_mode=By Path`, Batch Mode encendido
   (`mapping_mode=true`) y `file_path` = `{artifacts.drawing.path}` (o `{artifacts.preview.path}`). Conecta
   `ScultaCAD.result → NappaiStorageFiles.mapping_data`; no cablees nada a `file_path`.
