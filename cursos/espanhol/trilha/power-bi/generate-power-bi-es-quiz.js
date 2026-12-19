const fs = require('node:fs');
const path = require('node:path');

const scenarios = [
    'preparar un informe mensual de ventas',
    'revisar datos de pedidos y productos',
    'comparar resultados reales con metas',
    'analizar ventas por región',
    'investigar un total inesperado',
    'limpiar fechas con formatos inconsistentes',
    'combinar archivos mensuales de transacciones',
    'crear un panel para ejecutivos',
    'filtrar datos por trimestre fiscal',
    'analizar compras repetidas de clientes',
    'publicar un informe en un área de trabajo',
    'revisar el acceso de usuarios externos',
    'seguir inventario por almacén',
    'preparar una página accesible',
    'probar seguridad basada en roles',
    'actualizar datos desde una fuente local',
    'crear una medida de margen',
    'comparar categorías de productos',
    'documentar supuestos del modelo',
    'conciliar totales con la fuente',
    'practicar un concepto nuevo de Power BI',
    'repasar apuntes antes de una evaluación',
    'planificar una sesión de estudio',
    'escribir valores en una hoja con precisión',
    'revisar una consulta de Power Query',
    'validar relaciones entre tablas',
    'comprobar una visualización',
    'compartir resultados con el equipo'
];

const questionFrames = [
    (scenario, topic) => `Al trabajar con ${scenario}, ¿qué decisión aplica correctamente ${topic}?`,
    (scenario, topic) => `En el escenario de ${scenario}, ¿qué afirmación sobre ${topic} es correcta?`,
    (scenario, topic) => `Durante la revisión de ${scenario}, ¿qué acción está alineada con ${topic}?`,
    (scenario, topic) => `Considerando ${scenario}, ¿cómo debe aplicarse ${topic}?`,
    (scenario, topic) => `Si el equipo analiza ${scenario}, ¿qué práctica demuestra dominio de ${topic}?`,
    (scenario, topic) => `Para evitar errores al tratar ${scenario}, ¿qué principio de ${topic} debe seguirse?`,
    (scenario, topic) => `Al validar ${scenario}, ¿qué elección es adecuada para ${topic}?`
];

const domains = [
    {
        name: 'Cómo estudiar de la manera correcta',
        slug: 'como-estudiar',
        distractors: [
            'Releer el mismo texto sin intentar recuperar las ideas.',
            'Dejar todo el estudio para la noche anterior.',
            'Copiar apuntes sin comprobar si se comprendieron.',
            'Ignorar los errores para evitar temas difíciles.',
            'Estudiar durante horas sin pausas ni planificación.',
            'Cambiar de método sin evaluar los resultados.',
            'Consultar la respuesta antes de intentar resolver.',
            'Marcar un tema como aprendido sin poder explicarlo.'
        ],
        facts: [
            ['Recuperación activa', 'Intentar recordar una idea antes de consultar las notas.', 'La recuperación activa fortalece el recuerdo y revela lagunas de comprensión.'],
            ['Repaso espaciado', 'Revisar el contenido en sesiones distribuidas durante varios días.', 'Los intervalos ayudan a consolidar el aprendizaje.'],
            ['Práctica intercalada', 'Alternar temas relacionados después de comprender sus fundamentos.', 'La práctica intercalada ayuda a elegir el método adecuado para cada problema.'],
            ['Elaboración', 'Explicar una idea con palabras propias y relacionarla con conocimientos previos.', 'Elaborar crea conexiones significativas más allá de memorizar una definición.'],
            ['Metas específicas', 'Definir una tarea observable y limitada, como resolver tres ejercicios.', 'Las metas concretas hacen que el estudio sea ejecutable y medible.'],
            ['Planificación realista', 'Reservar bloques compatibles con el tiempo disponible y priorizar objetivos.', 'Un plan realista favorece la constancia y evita acumular trabajo.'],
            ['Estudio enfocado', 'Silenciar notificaciones y mantener solo el material necesario abierto.', 'Reducir interrupciones ayuda a sostener la atención y la memoria de trabajo.'],
            ['Notas útiles', 'Registrar ideas principales, ejemplos y dudas con palabras propias.', 'Las notas elaboradas apoyan la revisión sin sustituir la comprensión.'],
            ['Autoevaluación', 'Responder preguntas sin consultar el material y comprobar la precisión.', 'La autoevaluación muestra qué puede recuperarse y qué necesita revisión.'],
            ['Análisis de errores', 'Identificar la causa del error y practicar una pregunta semejante.', 'Analizar errores convierte las fallas en evidencia para el próximo estudio.'],
            ['Uso de retroalimentación', 'Comparar la retroalimentación con la solución propia y aplicar la corrección.', 'La retroalimentación es útil cuando conduce a una mejora concreta.'],
            ['Sueño y aprendizaje', 'Mantener una rutina de sueño adecuada después de estudiar.', 'El sueño participa en la consolidación de la memoria y la atención.'],
            ['Pausas planificadas', 'Tomar pausas breves entre bloques de concentración.', 'Las pausas ayudan a conservar la atención durante sesiones largas.'],
            ['Repaso acumulativo', 'Incluir material anterior en sesiones posteriores.', 'El repaso acumulativo fortalece ideas previas junto con contenido nuevo.'],
            ['Calibración de confianza', 'Comparar la confianza con la corrección de la respuesta.', 'Calibrar la confianza permite detectar conceptos mal comprendidos.'],
            ['Ejemplos resueltos', 'Estudiar el razonamiento de un ejemplo y resolver uno semejante sin copiar.', 'Los ejemplos ayudan a transferir el método a nuevas situaciones.'],
            ['Práctica de transferencia', 'Aplicar una idea aprendida a una situación nueva pero relacionada.', 'La transferencia muestra si el conocimiento puede usarse fuera del ejemplo original.'],
            ['Organización por bloques', 'Agrupar detalles relacionados y practicar cómo se conectan.', 'Los bloques organizan información compleja en patrones comprensibles.']
        ]
    },
    {
        name: 'Práctica de mecanografía',
        slug: 'practica-mecanografia',
        distractors: [
            'Mirar el teclado después de cada carácter.',
            'Priorizar velocidad aunque aumenten los errores.',
            'Mantener hombros y muñecas tensos.',
            'Presionar las teclas con más fuerza de la necesaria.',
            'Usar un solo dedo para todas las teclas.',
            'Continuar sin pausas pese al dolor.',
            'Alejar el teclado y estirar el cuerpo.',
            'Ignorar los errores porque solo importa la velocidad.'
        ],
        facts: [
            ['Posición inicial', 'Colocar los dedos en la fila inicial antes de comenzar.', 'La fila inicial proporciona una referencia consistente para alcanzar otras teclas.'],
            ['Mecanografía táctil', 'Localizar las teclas por tacto sin mirar continuamente el teclado.', 'La mecanografía táctil desarrolla memoria motora y libera la atención.'],
            ['Precisión antes que velocidad', 'Escribir con precisión y aumentar el ritmo gradualmente.', 'La velocidad útil depende de la precisión y la corrección.'],
            ['Postura cómoda', 'Sentarse con apoyo estable, hombros relajados y teclado al alcance.', 'Una postura equilibrada reduce tensión innecesaria.'],
            ['Muñecas neutrales', 'Mantener las muñecas rectas y relajadas.', 'El alineamiento neutro reduce tensión durante la práctica.'],
            ['Ritmo constante', 'Mantener una cadencia cómoda y regular.', 'Un ritmo controlado ayuda a reducir errores y construir velocidad sostenible.'],
            ['Corrección de errores', 'Detectar el error, corregirlo y continuar sin acelerar.', 'Corregir errores refuerza patrones de movimiento precisos.'],
            ['Seguimiento del progreso', 'Comparar velocidad y precisión en ejercicios equivalentes.', 'Mediciones consistentes muestran si mejora tanto la velocidad como la calidad.'],
            ['Asignación de dedos', 'Usar los dedos asignados y volver a la posición de referencia.', 'Distribuir las teclas reduce desplazamientos innecesarios.'],
            ['Práctica gradual', 'Aumentar dificultad y duración en pasos manejables.', 'La progresión gradual desarrolla coordinación sin perder técnica.'],
            ['Pausas de práctica', 'Tomar descansos breves durante sesiones largas.', 'Las pausas ayudan a evitar fatiga y mantener la calidad.'],
            ['Alcance del teclado', 'Colocar el teclado cerca para mantener hombros relajados.', 'Una distancia adecuada evita estirar los brazos.'],
            ['Práctica regular', 'Practicar en sesiones cortas y frecuentes.', 'La práctica frecuente refuerza la memoria motora.'],
            ['Fila de números', 'Practicar números con los dedos asignados y a ritmo controlado.', 'La práctica específica mejora la precisión con valores e identificadores.'],
            ['Puntuación y símbolos', 'Practicar signos con los dedos correctos y precisión.', 'La práctica de símbolos mejora la escritura de textos y fórmulas.'],
            ['Atención a la pantalla', 'Mantener la vista en el texto para detectar errores.', 'Mirar la pantalla ayuda a conservar el flujo visual.'],
            ['Atajos de teclado', 'Aprender atajos gradualmente y comprobar su efecto.', 'Los atajos pueden mejorar edición y navegación.'],
            ['Edición precisa', 'Corregir el texto previsto sin alterar el contenido cercano.', 'La edición cuidadosa evita introducir nuevos errores.']
        ]
    },
    {
        name: 'Fundamentos de Power BI',
        slug: 'fundamentos-power-bi',
        distractors: [
            'Ignorar la validación y publicar cualquier resultado.',
            'Usar el formato para sustituir la preparación de datos.',
            'Cambiar datos de la fuente desde un visual.',
            'Compartir sin comprobar quién tendrá acceso.',
            'Crear cálculos sin considerar el modelo semántico.',
            'Suponer que la conexión garantiza datos correctos.',
            'Confundir autoría con administración de permisos.',
            'Ignorar la actualización después de publicar.'
        ],
        facts: [
            ['Power BI Desktop', 'Usar Desktop para conectar datos, crear modelos y diseñar informes.', 'Desktop es el entorno principal de autoría.'],
            ['Servicio Power BI', 'Usar el servicio para publicar, compartir y administrar contenido.', 'El servicio complementa la creación con distribución y colaboración.'],
            ['Modelo semántico', 'Organizar tablas, relaciones, medidas y metadatos.', 'El modelo semántico ofrece una estructura analítica reutilizable.'],
            ['Informe', 'Usar un informe como conjunto de páginas interactivas basadas en un modelo.', 'Los informes permiten explorar datos mediante páginas y visuales.'],
            ['Panel', 'Usar un panel para reunir bloques de monitorización en el servicio.', 'Los paneles agregan mosaicos de informes y otros contenidos.'],
            ['Modo Import', 'Cargar datos en el modelo y actualizarlos según una programación.', 'Import almacena datos en el modelo y requiere actualización.'],
            ['Modo DirectQuery', 'Mantener consultas conectadas a la fuente según capacidades y rendimiento.', 'DirectQuery depende del rendimiento y límites de la fuente.'],
            ['Power Query', 'Preparar datos con pasos reproducibles antes de cargar.', 'Power Query registra limpieza y transformación.'],
            ['DAX', 'Crear medidas y cálculos analíticos sobre el modelo.', 'DAX responde al contexto de filtros del informe.'],
            ['Actualización', 'Configurar y supervisar la actualización del modelo.', 'La actualización sincroniza datos importados con la fuente.'],
            ['Selección de visual', 'Elegir el visual según la comparación, tendencia o composición.', 'El visual debe corresponder con la pregunta analítica.'],
            ['Validación', 'Comparar totales y muestras con la fuente y reglas conocidas.', 'La validación detecta problemas de preparación y cálculo.'],
            ['Licencias', 'Comprobar requisitos de licencia y capacidad antes de compartir.', 'Las licencias afectan quién puede consumir contenido.'],
            ['Puerta de enlace', 'Configurar una puerta de enlace para fuentes locales.', 'La puerta de enlace conecta el servicio con fuentes protegidas.'],
            ['Áreas de trabajo', 'Organizar contenido y asignar roles apropiados.', 'Las áreas de trabajo apoyan colaboración y administración.'],
            ['Origen de datos', 'Elegir el conector adecuado y verificar credenciales.', 'La conexión requiere autorización y configuración correcta.'],
            ['Informe y panel', 'Distinguir páginas interactivas de mosaicos de monitorización.', 'Informe y panel tienen propósitos y niveles de interacción distintos.'],
            ['Seguridad', 'Aplicar permisos según el público y la sensibilidad.', 'La seguridad limita acceso y distribución del contenido.']
        ]
    },
    {
        name: 'Obtención de datos y Power Query',
        slug: 'power-query',
        distractors: [
            'Cargar datos sin comprobar tipos y errores.',
            'Eliminar pasos sin revisar consultas dependientes.',
            'Aplicar filtros solo después de cargar todo.',
            'Ignorar credenciales y privacidad.',
            'Repetir limpieza manual en cada actualización.',
            'Confundir anexar filas con combinar columnas.',
            'Aceptar cualquier valor como texto.',
            'Desactivar actualización sin informar.'
        ],
        facts: [
            ['Proceso ETL', 'Extraer, transformar y cargar datos con pasos reproducibles.', 'ETL organiza la preparación antes del modelo.'],
            ['Conector', 'Elegir el conector que corresponde al origen y método de acceso.', 'El conector determina cómo se obtiene y autentica la fuente.'],
            ['Importación', 'Cargar datos después de revisar columnas, tipos y valores.', 'Una importación válida debe conservar la información esperada.'],
            ['Plegado de consultas', 'Permitir que pasos compatibles se ejecuten en la fuente.', 'El plegado puede reducir transferencia y procesamiento local.'],
            ['Tipos de datos', 'Asignar tipos correctos a fechas, números y texto.', 'Los tipos determinan cálculos, filtros y ordenación.'],
            ['Detección de errores', 'Revisar errores de conversión y valores inesperados.', 'La detección evita que problemas ocultos lleguen al modelo.'],
            ['Valores nulos', 'Decidir si conservar, reemplazar o eliminar valores nulos.', 'El tratamiento de nulos depende del significado del dato.'],
            ['Eliminar columnas', 'Eliminar solo campos que no aportan al análisis.', 'Quitar columnas innecesarias reduce complejidad y tamaño.'],
            ['Filtrar filas', 'Aplicar filtros antes de cargar datos irrelevantes.', 'Filtrar temprano mejora rendimiento y calidad.'],
            ['Dividir columnas', 'Separar valores según delimitador o posición.', 'Dividir crea campos útiles para análisis y agrupación.'],
            ['Combinar consultas', 'Unir tablas mediante claves comunes.', 'Combinar agrega columnas relacionadas por una clave.'],
            ['Anexar consultas', 'Agregar filas de tablas con estructura compatible.', 'Anexar apila tablas con columnas equivalentes.'],
            ['Columnas personalizadas', 'Crear una columna con una expresión basada en datos existentes.', 'Las columnas personalizadas permiten calcular atributos nuevos.'],
            ['Agrupar por', 'Resumir filas según categorías y funciones de agregación.', 'Agrupar transforma detalle en resultados resumidos.'],
            ['Dinámizar', 'Convertir valores de filas en columnas.', 'Dinámizar reorganiza datos para análisis tabular.'],
            ['Anular dinamización', 'Convertir columnas en pares de atributo y valor.', 'Anular dinamización normaliza datos en formato largo.'],
            ['Parámetros', 'Usar parámetros para cambiar rutas, valores o fuentes.', 'Los parámetros hacen las consultas reutilizables.'],
            ['Actualización', 'Probar que todos los pasos se ejecutan con datos nuevos.', 'La actualización confirma que la consulta sigue siendo reproducible.']
        ]
    },
    {
        name: 'Modelado de datos',
        slug: 'modelado-datos',
        distractors: [
            'Crear relaciones entre cualquier columna sin comprobar cardinalidad.',
            'Usar una tabla plana para toda la información.',
            'Duplicar claves sin definir el grano.',
            'Activar todas las relaciones bidireccionales.',
            'Ignorar la tabla de fechas.',
            'Conectar dimensiones directamente entre sí.',
            'Usar nombres técnicos sin explicación.',
            'Ocultar errores de relación con visuales.'
        ],
        facts: [
            ['Modelo en estrella', 'Organizar una tabla de hechos con dimensiones relacionadas.', 'El esquema en estrella facilita filtros y medidas.'],
            ['Tabla de hechos', 'Guardar eventos, claves y valores numéricos.', 'La tabla de hechos contiene lo que se quiere agregar.'],
            ['Dimensiones', 'Describir entidades como producto, cliente y fecha.', 'Las dimensiones proporcionan atributos para filtrar y agrupar.'],
            ['Grano', 'Definir qué representa una fila de cada tabla.', 'El grano determina claves y nivel de detalle.'],
            ['Relaciones', 'Conectar tablas mediante columnas comunes.', 'Las relaciones permiten propagar filtros entre tablas.'],
            ['Cardinalidad', 'Elegir uno a muchos, muchos a uno o muchos a muchos según los datos.', 'La cardinalidad describe cuántas filas pueden coincidir.'],
            ['Dirección del filtro', 'Configurar la dirección necesaria para el análisis.', 'La dirección determina qué tabla recibe filtros.'],
            ['Tabla de fechas', 'Crear una dimensión de fechas continua y marcada.', 'La tabla de fechas permite análisis temporal consistente.'],
            ['Claves', 'Usar claves únicas y sin valores ambiguos.', 'Las claves fiables hacen posibles relaciones correctas.'],
            ['Relación inactiva', 'Mantener una relación inactiva y activarla con una medida cuando sea necesario.', 'Las relaciones inactivas permiten múltiples fechas sin ambigüedad.'],
            ['Dimensión de rol', 'Usar tablas separadas cuando una dimensión tiene varios roles.', 'Las dimensiones de rol evitan relaciones ambiguas.'],
            ['Muchos a muchos', 'Aplicar muchos a muchos solo con una regla clara y una tabla puente.', 'Este patrón requiere control para evitar duplicación.'],
            ['Filtro bidireccional', 'Usar filtros bidireccionales solo cuando el análisis lo requiere.', 'La bidirección puede producir resultados inesperados.'],
            ['RLS', 'Definir reglas de seguridad sobre las filas visibles.', 'RLS restringe datos según el usuario o rol.'],
            ['Nombres claros', 'Usar nombres comprensibles para tablas, columnas y medidas.', 'Los nombres claros facilitan el uso del modelo.'],
            ['Ocultar campos', 'Ocultar claves técnicas y campos que no deben usarse.', 'Ocultar reduce ruido sin eliminar la estructura.'],
            ['Columnas calculadas', 'Crear columnas cuando el valor se necesita por fila.', 'Las columnas calculadas se almacenan en el modelo.'],
            ['Validación del modelo', 'Comprobar relaciones, totales y filtros con casos conocidos.', 'La validación confirma que el modelo responde como se espera.']
        ]
    },
    {
        name: 'DAX',
        slug: 'dax',
        distractors: [
            'Usar una columna calculada para todo.',
            'Ignorar el contexto de filtro.',
            'Copiar una fórmula sin probarla.',
            'Crear relaciones para reemplazar DAX.',
            'Usar texto como número sin conversión.',
            'Aplicar CALCULATE sin revisar filtros.',
            'Omitir casos vacíos y errores.',
            'Confiar en la primera respuesta sin validar.'
        ],
        facts: [
            ['Medidas', 'Crear cálculos que responden al contexto de filtro.', 'Las medidas se evalúan cuando un visual solicita el resultado.'],
            ['Columnas calculadas', 'Calcular valores por fila y almacenarlos en el modelo.', 'Las columnas calculadas se procesan durante la actualización.'],
            ['Contexto de filtro', 'Considerar filtros de informe, segmento y visual.', 'El contexto de filtro determina qué filas participan.'],
            ['Contexto de fila', 'Evaluar una expresión para la fila actual cuando se itera.', 'El contexto de fila describe la fila que se está procesando.'],
            ['CALCULATE', 'Modificar el contexto de filtro antes de evaluar una expresión.', 'CALCULATE agrega, reemplaza o elimina filtros.'],
            ['SUM', 'Sumar los valores de una columna numérica.', 'SUM agrega una columna sin recorrer una expresión por fila.'],
            ['SUMX', 'Evaluar una expresión por fila y sumar los resultados.', 'SUMX itera sobre una tabla y agrega la expresión.'],
            ['COUNTROWS', 'Contar las filas visibles de una tabla.', 'COUNTROWS responde al contexto de filtro aplicado.'],
            ['AVERAGE', 'Calcular el promedio de una columna numérica.', 'AVERAGE devuelve la media de los valores visibles.'],
            ['IF', 'Devolver un resultado según una condición verdadera o falsa.', 'IF permite crear ramas lógicas en medidas y columnas.'],
            ['RELATED', 'Obtener un valor de una tabla relacionada uno a muchos.', 'RELATED sigue una relación activa desde la tabla actual.'],
            ['ALL', 'Eliminar filtros de una tabla o columna.', 'ALL permite cálculos como porcentajes sobre el total.'],
            ['FILTER', 'Crear una tabla filtrada para una expresión.', 'FILTER aplica una condición fila por fila.'],
            ['RANKX', 'Clasificar valores dentro del contexto de filtro.', 'RANKX devuelve la posición de cada valor.'],
            ['SWITCH', 'Elegir resultados según varias condiciones.', 'SWITCH simplifica cadenas largas de IF.'],
            ['Funciones de fecha', 'Usar funciones de fecha para periodos y acumulados.', 'Las funciones de fecha requieren una tabla calendario válida.'],
            ['Tabla calendario', 'Crear una tabla continua con atributos de tiempo.', 'Una tabla calendario facilita análisis de fechas.'],
            ['Validación de contexto', 'Probar medidas con filtros, subtotales y casos vacíos.', 'La validación confirma el contexto y el resultado esperado.']
        ]
    },
    {
        name: 'Informes y visualizaciones',
        slug: 'informes-visuales',
        distractors: [
            'Usar el mismo visual para cualquier pregunta.',
            'Añadir decoración sin función analítica.',
            'Ignorar títulos y etiquetas.',
            'Usar escalas que distorsionan la comparación.',
            'Elegir colores solo por preferencia.',
            'Omitir pruebas de interacciones.',
            'Mostrar demasiadas categorías en un visual.',
            'No comprobar el diseño en pantalla pequeña.'
        ],
        facts: [
            ['Gráfico de barras', 'Comparar categorías con barras y etiquetas claras.', 'Las barras facilitan comparar magnitudes.'],
            ['Gráfico de líneas', 'Mostrar tendencias a lo largo de una secuencia temporal.', 'Las líneas evidencian cambios en el tiempo.'],
            ['Gráfico circular', 'Mostrar partes de un total con pocas categorías.', 'Los sectores son difíciles de comparar con muchas categorías.'],
            ['Tarjeta', 'Destacar un indicador principal con contexto.', 'Una tarjeta necesita período y unidad para interpretarse.'],
            ['Segmentación', 'Filtrar el informe mediante controles visibles.', 'Las segmentaciones permiten explorar atributos relevantes.'],
            ['Drill-through', 'Abrir una página de detalle filtrada por el contexto seleccionado.', 'Drill-through conecta resumen y detalle.'],
            ['Información sobre herramientas', 'Mostrar contexto adicional al pasar el cursor.', 'Las tooltips enriquecen el visual sin saturarlo.'],
            ['Marcadores', 'Guardar estados de visualización y navegación.', 'Los marcadores conservan filtros y visibilidad.'],
            ['Accesibilidad', 'Usar contraste, etiquetas y alternativas comprensibles.', 'La accesibilidad amplía la comprensión.'],
            ['Diseño', 'Organizar elementos por importancia y alineación.', 'Una jerarquía clara guía la lectura.'],
            ['Interacciones', 'Configurar cómo un visual filtra o resalta otros.', 'Las interacciones deben apoyar la exploración.'],
            ['Filtros', 'Aplicar filtros de visual, página o informe según el alcance.', 'El alcance determina dónde actúa una restricción.'],
            ['Reducir ruido', 'Eliminar elementos sin aporte analítico.', 'Menos ruido mejora el foco y la interpretación.'],
            ['Escalas y ejes', 'Usar escalas proporcionales y límites claros.', 'Los ejes consistentes evitan comparaciones engañosas.'],
            ['Diseño móvil', 'Adaptar la página a pantallas pequeñas.', 'El diseño móvil conserva la información esencial.'],
            ['Títulos y etiquetas', 'Indicar medida, población y período.', 'Los títulos informativos reducen ambigüedad.'],
            ['Uso del color', 'Aplicar colores consistentes, contrastados y limitados.', 'El color debe comunicar diferencias sin distraer.'],
            ['Narrativa de datos', 'Ordenar visuales desde la pregunta hasta el hallazgo.', 'Una secuencia narrativa ayuda a interpretar la evidencia.']
        ]
    },
    {
        name: 'Publicación y uso compartido',
        slug: 'publicacion-compartido',
        distractors: [
            'Dar administrador a todos.',
            'Publicar datos sensibles sin revisar políticas.',
            'Suponer que publicación configura actualización.',
            'Compartir un enlace sin probar permisos.',
            'Ignorar la puerta de enlace.',
            'Usar credenciales personales permanentes.',
            'Desactivar RLS para simplificar.',
            'Mantener accesos antiguos.'
        ],
        facts: [
            ['Publicación', 'Publicar en el área de trabajo adecuada y verificar el contenido.', 'La publicación envía el informe al servicio para configuración y validación.'],
            ['Roles del área', 'Asignar el mínimo permiso necesario a cada persona.', 'Los roles limitan operaciones según la responsabilidad.'],
            ['Aplicación', 'Distribuir contenido curado mediante una aplicación.', 'Las aplicaciones ofrecen una experiencia organizada para consumidores.'],
            ['RLS', 'Configurar y probar seguridad a nivel de fila.', 'RLS limita las filas visibles según el usuario.'],
            ['Actualización programada', 'Programar horarios y supervisar resultados.', 'La actualización programada mantiene datos importados al día.'],
            ['Puerta de enlace', 'Mantener una puerta de enlace para fuentes locales.', 'La puerta de enlace conecta el servicio con fuentes protegidas.'],
            ['Credenciales', 'Configurar credenciales válidas y administradas.', 'Las credenciales permiten acceder a la fuente durante la actualización.'],
            ['Compartir de forma segura', 'Compartir con destinatarios específicos y revisar permisos.', 'El acceso debe corresponder al público y sensibilidad.'],
            ['Licencias', 'Comprobar licencia y capacidad del publicador y consumidores.', 'Las licencias afectan el acceso al contenido compartido.'],
            ['Privacidad', 'Evaluar clasificación y finalidad antes de publicar.', 'La publicación debe respetar políticas de privacidad.'],
            ['Etiquetas de sensibilidad', 'Aplicar etiquetas definidas por la organización.', 'Las etiquetas ayudan a proteger la clasificación.'],
            ['Pipelines', 'Promover contenido entre desarrollo, prueba y producción.', 'Los pipelines controlan la implementación por etapas.'],
            ['Aval de contenido', 'Certificar o promover contenido según la gobernanza.', 'El aval ayuda a identificar contenido fiable.'],
            ['Exportación', 'Controlar la exportación según sensibilidad y permisos.', 'La exportación puede sacar datos fuera del informe.'],
            ['Suscripciones', 'Configurar suscripciones para destinatarios y horarios pertinentes.', 'Las suscripciones no sustituyen permisos de acceso.'],
            ['Prueba de permisos', 'Probar el acceso con una cuenta representativa.', 'La prueba confirma que cada público ve solo lo previsto.'],
            ['Auditoría', 'Revisar registros y actividades relevantes.', 'La auditoría apoya investigación y gobernanza.'],
            ['Revisión de accesos', 'Eliminar permisos que ya no sean necesarios.', 'La revisión periódica reduce accesos excesivos.']
        ]
    },
    {
        name: 'ChatGPT para Power BI',
        slug: 'chatgpt-power-bi',
        distractors: [
            'Copiar cualquier respuesta sin probarla.',
            'Compartir datos personales con el asistente.',
            'Suponer que una fórmula es correcta por parecer convincente.',
            'Omitir el contexto del modelo.',
            'Usar una respuesta para producción sin revisión.',
            'Ignorar la sintaxis de DAX.',
            'Confiar en información inventada.',
            'No comprobar el resultado con datos reales.'
        ],
        facts: [
            ['Cuenta', 'Crear una cuenta y acceder a la interfaz mediante credenciales protegidas.', 'La cuenta permite usar el servicio con seguridad.'],
            ['Pregunta clara', 'Expresar el objetivo, datos disponibles y resultado esperado.', 'Una petición clara reduce ambigüedad.'],
            ['Contexto', 'Incluir tablas, columnas y reglas relevantes.', 'El contexto permite generar una respuesta ajustada al modelo.'],
            ['Modelo de datos', 'Describir relaciones, claves y medidas existentes.', 'El asistente necesita conocer la estructura para sugerir cálculos.'],
            ['Generación de DAX', 'Solicitar una fórmula DAX con el resultado esperado.', 'La IA puede ayudar a redactar una fórmula inicial.'],
            ['Verificación', 'Probar la fórmula con datos y casos conocidos.', 'La comprobación detecta errores de sintaxis y contexto.'],
            ['Sintaxis', 'Revisar nombres, paréntesis, comas y funciones.', 'La sintaxis debe coincidir con el lenguaje DAX.'],
            ['Casos de prueba', 'Usar valores simples para comprobar el resultado.', 'Los casos simples hacen visible el comportamiento esperado.'],
            ['Contexto de filtro', 'Comprobar cómo filtros y relaciones afectan el cálculo.', 'El contexto determina el resultado de una medida.'],
            ['Fuentes', 'Contrastar respuestas importantes con documentación oficial.', 'La documentación ayuda a verificar detalles técnicos.'],
            ['Privacidad', 'No incluir datos sensibles ni credenciales.', 'La protección de datos debe aplicarse antes de enviar una petición.'],
            ['Alucinaciones', 'Tratar cualquier dato técnico no verificado como sospechoso.', 'La IA puede inventar detalles que parecen plausibles.'],
            ['Ejemplos', 'Pedir ejemplos pequeños y adaptables al modelo.', 'Los ejemplos ayudan a comprender la lógica propuesta.'],
            ['Iteración', 'Corregir la petición con errores y restricciones observadas.', 'La iteración mejora el resultado al añadir información precisa.'],
            ['Documentación', 'Consultar documentación oficial para confirmar funciones.', 'La documentación proporciona una referencia fiable.'],
            ['Formato', 'Solicitar explicaciones y pasos en un formato comprensible.', 'Un formato claro facilita revisar y aplicar la respuesta.'],
            ['Corrección de errores', 'Pegar el mensaje de error y describir el contexto.', 'El error y el contexto permiten diagnosticar una fórmula.'],
            ['Uso responsable', 'Mantener revisión humana y juicio profesional.', 'La IA apoya el trabajo, pero no sustituye la validación.']
        ]
    }
];

function createQuestions(domain) {
    const questions = [];
    domain.facts.forEach(([topic, answer, explanation], factIndex) => {
        scenarios.forEach((scenario, scenarioIndex) => {
            const frame = questionFrames[(factIndex + scenarioIndex) % questionFrames.length];
            const correctIndex = (factIndex + scenarioIndex) % 4;
            const distractors = Array.from({ length: 3 }, (_, index) =>
                domain.distractors[(factIndex + scenarioIndex + index) % domain.distractors.length]
            );
            const options = [...distractors];
            options.splice(correctIndex, 0, answer);
            const questionNumber = questions.length + 1;
            questions.push({
                id: `${domain.slug}-${String(questionNumber).padStart(3, '0')}`,
                discipline: domain.name,
                topic,
                question: frame(scenario, topic),
                options,
                correctIndex,
                correctAnswer: answer,
                explanation
            });
        });
    });
    return questions;
}

const bank = domains.map(domain => ({
    name: domain.name,
    questions: createQuestions(domain)
}));

for (const item of bank) {
    const questionTexts = new Set(item.questions.map(question => question.question));
    const questionIds = new Set(item.questions.map(question => question.id));
    if (
        item.questions.length < 501
        || questionTexts.size !== item.questions.length
        || questionIds.size !== item.questions.length
        || item.questions.some(question =>
            question.options.length !== 4
            || new Set(question.options).size !== 4
            || question.options[question.correctIndex] !== question.correctAnswer
        )
    ) {
        throw new Error(`Banco de preguntas inválido para ${item.name}.`);
    }
}

const outputPath = path.join(__dirname, 'power-bi-es-quiz.json');
fs.writeFileSync(outputPath, `${JSON.stringify(bank, null, 2)}\n`);
console.log(`Archivo generado: ${outputPath}`);
for (const item of bank) console.log(`${item.name}: ${item.questions.length} preguntas únicas`);
