# Datasets públicos de Kaggle en Storage

Consulta `nappai_catalog(action="get", name="Kaggle", operation=...)` para cada operación. El componente no descarga
nada en el flujo: un servicio privado del despliegue importa el dataset y lo deja en el Storage de la cuenta. El
flujo recibe referencias (ruta, tamaño y huella SHA-256), nunca los bytes del dataset.

1. **Encontrar el dataset.** Si el usuario no da la referencia, usa `Operation=Search Datasets` con `query`.
   Después, `Get Dataset Metadata` con `dataset_ref` (`propietario/nombre`, por ejemplo `uciml/iris`) y
   `dataset_version` lista los archivos de esa versión y su licencia. Fija siempre una versión: la misma versión
   da siempre los mismos archivos.
2. **Flujo A · Solicitar dataset de Kaggle.** `Kaggle` con `Operation=Import to Storage`, `dataset_ref`,
   `dataset_version`, `mode=File` y `file_name` (un archivo de esa versión: CSV, TSV, JSON, JSONL o Parquet).
   Con `mode=Archive` se importa la versión entera como ZIP y `file_name` no se usa. Deja `request_key` vacío salvo
   que el usuario quiera repetir una importación ya hecha: una clave nueva vuelve a importar. Conecta
   `result → Parse Data.data` y `Parse Data.text → Text Output.input_value`, con la plantilla
   `Trabajo {job_id}. Estado {status}. Dataset {dataset_ref}, versión {dataset_version}.` El flujo responde al
   momento con el recibo; la descarga sigue fuera del flujo.
3. **Flujo B · Recuperar dataset importado.** `Webhook` → `Kaggle` con `Operation=Get Result` → Parse Data →
   Text Output. Conecta `Webhook.output_data → Kaggle.job`. Plantilla con `{dataset_ref}`, `{dataset_version}`,
   `{artifact.path}`, `{artifact.sha256}` y `{license_scope}`. B solo lee y no necesita la credencial del ejecutor. El aviso
   puede llegar dos veces: no añadas en B acciones con efectos sin deduplicar por `event_id`.
4. **Sin webhook.** Para consultar a mano, `Get Import Status` con `job_id` devuelve el estado; cuando sea
   `succeeded`, `Get Result` con el mismo `job_id` devuelve las referencias.
5. **Entrega.** Crea cada flujo con `nappai_flow(action="create")` y aplica su grafo con su propio ID. Si piden
   JSON importables, exporta cada flujo con `nappai_platform(kind="flows", action="export", scope="json")`
   siguiendo el protocolo de vista previa y autorización de `nappai-plataforma`. Deja vacía la credencial:
   la persona elige su credencial **Kaggle (NappAI runner)** (`kaggleRunnerApi`) tras importar A. Explica que el administrador debe registrar
   el ID del flujo B desplegado para que el aviso llegue al terminar cada importación.

6. **Usar el archivo en otro flujo.** Empieza con `Kaggle` en `Operation=Get Result` y su `job_id` (o el
   `Webhook` de B en `job`). Para leer el contenido, añade `NappaiStorageFiles` con `Operation=Get File`,
   `selection_mode=By Path`, `content=Text` (o `File` para pasarlo como binario), Batch Mode encendido
   (`mapping_mode=true`) y `file_path` = `{artifact.path}`. Conecta `Kaggle.result → NappaiStorageFiles.mapping_data`.
   No cablees nada a `file_path`: es un campo de destino y el lienzo rechaza la conexión. La salida trae `name`,
   `path` y `text` para **Parse Data** o un agente. Get File carga como máximo 50 MB; un archivo mayor se procesa en
   su propio ejecutor, no dentro del flujo. Para entrenar, pasa la ruta a **Model Training → Train**:
   `Kaggle.result → Parse Data.data` con la plantilla `{artifact.path}` y `Parse Data.text → Model Training.dataset`.
