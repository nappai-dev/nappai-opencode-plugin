# Revisión humana de etiquetas con Label Studio

Consulta `nappai_catalog(action="get", name="LabelStudio", operation=...)` para cada operación. Las personas
revisan en Label Studio, fuera del flujo: por eso son siempre flujos separados y nunca un nodo `Wait`. El
proyecto usa el esquema `ticket_intent_v1` con cuatro clases: `facturacion`, `acceso`, `incidencia` y `consulta`.

**Conexión.** Deja `label_studio_connection` vacío y sin credencial: el nodo usa la app Label Studio de la cuenta
en NappAI Apps, la crea en el primer uso y las personas entran sin contraseña. Si la operación termina con
`app_starting`, la app está arrancando: vuelve a ejecutar en un minuto. Solo para otra instancia de Label Studio
hace falta un alias que dé un administrador y la credencial **Label Studio API**; en un ejemplo exportado, déjala
vacía y que la persona la elija tras importar.

1. **Flujo A · Preparar lote para revisar.** `LabelStudio` con `Operation=Import Tasks`, `project_id` (un número
   de ejemplo que la persona cambiará: dilo), `batch_id` (minúsculas, números, guiones; por ejemplo
   `tickets-2026-12-p01`) y `tasks_file` = ruta JSON en Storage (por ejemplo
   `files/label-studio/inbox/tickets-p01.json`). El JSON es
   `{schema_version: 1, taxonomy: "ticket_intent_v1", records: [{source_id, text, prediction?: {label, model_version}}]}`.
   Conecta `result → Parse Data.data` y `Parse Data.text → Text Output.input_value`, con la plantilla
   `Lote {batch_id}: {task_count} tareas, {prediction_count} sugerencias. Revisa en {review_url}. Recibo: {receipt_path}`.
2. **Flujo B · Exportar lote cerrado.** `LabelStudio` con `Operation=Export Annotations`, el mismo `project_id`,
   `batch_id` y conexión que A, y `revision=1` (súbelo tras nuevas correcciones). Mismo cableado, con la plantilla
   `Estado {status}: {annotated_count} anotadas, {pending_count} pendientes.` Hasta que todas estén revisadas sale
   `incomplete` sin publicar nada; se vuelve a ejecutar hasta `exported`. No pongas `{csv_path}` en esa plantilla:
   las rutas (`csv_path`, `dataset_path`) solo existen al exportar y antes Parse Data dejaría el texto literal. El CSV tiene
   `source_id,text,label` y sirve para **Model Training** (familia `text`) en otro flujo.
3. **Variante con LLM · Sugerir etiquetas.** Importa primero los tickets con A sin `prediction`. Después, un flujo
   con: `TextInput` (el JSON de hasta cinco tickets anonimizados, `[{source_id, text}]`) → `StructuredOutputComponent`
   (`input_value`), un modelo de lenguaje (el que elija la persona, por ejemplo `OpenAIModel`) en su `llm`, y
   `output_schema` con `source_id` (`str`), `suggested_label` (`str`), `require_review` (`bool`) y `evidence` (`str`).
   En su `prompt` pide un registro por `source_id`, solo las cuatro clases, y `suggested_label` vacío si duda.
   `llm_structured_output → PyCode.data`; el `code` del PyCode convierte las propuestas (el de abajo) y
   `py_code_output → LabelStudio.predictions` con `Operation=Add Predictions`, el mismo proyecto y lote, y
   `model_version` (por ejemplo `llm-2026-12`). Termina en Parse Data → Text Output con
   `Versión {model_version}: {added_count} sugerencias, {abstained_count} abstenciones.` El componente rechaza un
   `source_id` que no esté en el lote, así que los textos originales se conservan por ID y el modelo nunca los
   reescribe. Las abstenciones no se envían a Label Studio y quedan en el recibo.

   ```python
   CLASSES = {"facturacion", "acceso", "incidencia", "consulta"}
   rows = data if isinstance(data, list) else [data]
   predictions, seen = [], set()
   for row in rows:
       row = row.get("data", row) if isinstance(row, dict) else {}
       source_id = str(row.get("source_id") or "").strip()
       if not source_id or source_id in seen:
           continue
       seen.add(source_id)
       label = str(row.get("suggested_label") or "").strip().lower()
       if label in CLASSES:
           predictions.append({"source_id": source_id, "label": label})
       else:
           predictions.append({"source_id": source_id, "abstain": True})
   return {"schema_version": 1, "taxonomy": "ticket_intent_v1", "predictions": predictions}
   ```
4. **Entrega.** Crea cada flujo con `nappai_flow(action="create")` y aplica su grafo con su propio ID. Si piden
   JSON importables, exporta cada uno con `nappai_platform(kind="flows", action="export", scope="json")` siguiendo
   el protocolo de vista previa y autorización de `nappai-plataforma`. Recuerda a la persona que cambie
   `project_id` tras importar y que el orden es A → (variante LLM) → revisión en Label Studio → B.
