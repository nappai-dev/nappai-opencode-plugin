# Capas GeoJSON para un mapa de uMap

Consulta `nappai_catalog(action="get", name="GeoJSONLayers")`. El componente trabaja con puntos WGS84 y guarda
sus archivos en Storage. Cada cuenta tiene una App **uMap** en NappAI Apps: la primera publicación la crea o la
despierta y devuelve `map_url` (la App) y `layer_url` (la capa). El `layer_id` es un nombre corto que eliges tú
(`pendientes`, `resueltas`: minúsculas, números, `-` y `_`). No hay que pedir IDs a un administrador.

## Flujo A · Preparar capas de incidencias

1. **CSV to Data List** (`CSVtoData`, beta: nómbralo, la búsqueda no lo ofrece) con `csv_file` (el CSV subido) o
   `csv_string` para datos de demostración. Columnas: `case_id,lat,lon,status,priority,updated_at`.
2. **Filter Data Values**: `filter_key=status`, `operator=equals`, `filter_value=pendiente`. Conecta
   `data_list → input_data`.
3. Dos `GeoJSONLayers` con `Operation=Build Point Layer`: `filtered_data → records` con `draft_key=pendientes` y
   `non_filtered_data → records` con `draft_key=resueltas`. Ajusta `id_field`, `lat_field`, `lon_field` y
   `property_fields=case_id,status,priority,updated_at`. Deja `source_csv` vacío.
4. Cada `result → Parse Data.data` y `Parse Data.text → Text Output.input_value`, con la plantilla
   `{status}: {feature_count} puntos, {rejected_count} rechazados. draft_path={draft_path}`.

Si un resultado es `partial`, hay filas con coordenadas inválidas: el informe está en `issues_path`. Corrige el
CSV y vuelve a ejecutar A; un borrador parcial no se puede publicar. Con un CSV en Storage y sin separar por
estado, usa una sola Build con `source_csv=files/incidencias.csv`.

## Flujo B · Publicar mapa de incidencias

Dos `GeoJSONLayers` con `Operation=Publish Layer`: `layer_id=pendientes` y `draft_path` del flujo A, y lo mismo
para `resueltas`. Cada `result → Parse Data → Text Output` con
`{layer_id} {status}: revisión {revision}, {feature_count} puntos. Mapa: {map_url} Capa: {layer_url}`.
Si el resultado trae `map_error`, la revisión está publicada en Storage pero la App no está disponible.

## El mapa ya existe y conserva su URL

Si la persona pide el mapa hecho («coloreado por tipo», «con filtros por estado»), pon en el Publish
`create_map=true`, `map_title`, `color_field` (un campo de `property_fields`) y `filter_fields` (hasta 6, separados
por comas). `map_url` abre entonces ese mapa: la App lo crea la primera vez que lo abre el dueño y nunca lo vuelve a
tocar, así que la persona lo retoca en uMap. No añadas pasos para crearlo ni esperes al mapa.

Sin `create_map`, la primera vez la persona abre `map_url`, crea un mapa con visibilidad **Solo editores y equipo** (o borrador)
y añade una capa por `layer_url` en **Datos remotos**, formato GeoJSON, sin proxy. Después, cada publicación
cambia los datos detrás de la misma URL: no se crea otro mapa ni otra capa. Repetir la publicación con el mismo
contenido devuelve `reused`.

## Flujo C · Zonas dibujadas en uMap

La gente dibuja zonas (barrios, zonas por cuadrilla) en un mapa de su App uMap y lo guarda; la App copia cada
capa dibujada a `files/umap/drawn`. El flujo las usa por nombre, sin IDs:

1. **CSV to Data List** (o un CSV de Storage en `source_csv`) con columnas de latitud y longitud.
2. `GeoJSONLayers` con `Operation=Assign Zones`: `data_list → records`, `lat_field`, `lon_field`,
   `map_name` = título del mapa en uMap, `drawn_layer` = nombre de la capa dibujada (`Zonas`). `zone_property`
   (por defecto `name`) es la propiedad que nombra cada zona; `zone_output` (por defecto `zone`) el campo que se
   añade a cada registro, vacío fuera de toda zona.
3. `result → Parse Data → Text Output` con
   `{map} · {layer}: incidencias por zona {counts}; fuera de toda zona {outside}; sin coordenadas {invalid_coordinates}`.

`records` trae cada registro con su zona; `counts`, cuántos por zona. Para avisar cuando una zona supera un
umbral, decide sobre `counts`. `Operation=Read Map Layer` (solo `map_name` y `drawn_layer`) devuelve las formas
en `geojson`. Si el mapa o la capa no existen, el error lista los nombres disponibles: pregúntale a la persona
cuál es, no lo inventes. Si nadie ha dibujado aún, pídele que dibuje y guarde el mapa en uMap.

## Variantes

- **Un solo flujo** para actualizaciones programadas: conecta cada Build `result → draft` de su Publish.
- **Recuperar**: `Operation=Get Layer Revision` y el mismo `layer_id`; con `revision` vacía devuelve la activa y
  su `data_path` se lee con Storage Files.

Sin `Wait` ni sondeos: el flujo termina al guardar; uMap lee la revisión activa cuando alguien abre el mapa.
No copies nombres, direcciones ni otros datos personales a `property_fields`. Cuando pidan archivos importables,
crea los flujos con IDs distintos y usa la exportación JSON de la plataforma.
