# Cozzi — App (React Native / Expo)

Asistente culinario inteligente controlado por voz. Proyecto de Frameworks y
Arquitectura de Software (UAQ), Equipo Chimichanga: Jahir, Jonatan y Shadday.

Esta versión parte del esqueleto "Hello World + wireframes" y agrega:
autenticación y almacenamiento remoto con Supabase, varios platillos
cocinándose a la vez, temporizadores, rangos y logros, más recetas y la base
del modo "Cocina conmigo" por voz. **La estructura de carpetas, el tema y los
componentes del esqueleto se conservan.**

---

## 1. Qué instalar

Solo necesitas:

| Herramienta | Versión | Para qué |
|---|---|---|
| Node.js | 20 LTS o superior | Ejecutar el proyecto |
| npm | 10 o superior | Instalar dependencias |
| Expo Go (funciones generales) o Chrome/Edge | — | Ver la app |
| Development build de Expo | — | Usar reconocimiento de voz nativo en celular |

Después, en la carpeta del proyecto:

```bash
npm install     # instala TODO lo de package.json (ya incluye las nuevas dependencias)
npm start       # abre Expo; escanea el QR con Expo Go
npm run web     # o bien, abre la versión web (recomendado para probar la voz)
```

El reconocimiento de voz nativo no funciona en Expo Go. Para usarlo en Android,
genera e instala un development build con `npx expo run:android`; en iOS usa
`npx expo run:ios` en macOS o un development build de EAS.

No hace falta instalar nada más a mano. Las dependencias nuevas que ya quedaron
en `package.json` son:

| Paquete | Uso |
|---|---|
| `@react-navigation/native`, `@react-navigation/native-stack`, `react-native-screens`, `react-native-safe-area-context` | Navegación (el esqueleto las usaba pero no estaban en `package.json`) |
| `expo-sqlite` | Almacenamiento relacional local de invitados en Android/iOS; en web se usa `localStorage` |
| `@react-native-async-storage/async-storage` | Sesión de Supabase y sesiones locales de cocina |
| `expo-speech` | Leer los pasos en voz alta |
| `expo-notifications` | Avisos locales de temporizadores en segundo plano |
| `@react-native-voice/voice` | Reconocimiento de voz nativo en Android/iOS |
| `@supabase/supabase-js`, `react-native-url-polyfill` | Cliente del backend Supabase |

> Si Expo Go te pide otra versión de algún paquete, ejecuta
> `npx expo install --fix` para alinear versiones con tu SDK.

Para configurar Supabase, copia `.env.example` a `.env.local` y agrega el
Project URL y la publishable key. `.env.local` no se debe subir al repositorio.

---

## 2. Qué teníamos (esqueleto)

- Todas las pantallas de los wireframes: Login, Registro, Inicio, Búsqueda,
  ¿Qué puedo cocinar?, Detalle de receta, Cocina conmigo, Lista de compras,
  Perfil y Mis recetas.
- Componentes reutilizables (`AppScreen`, `Button`, `Input`, `Chip`, `CheckRow`,
  `RecipeRow`, `SectionBanner`, `SectionTitle`, `BottomBar`, `SideMenu`).
- Sesión **simulada** (cualquier correo entraba), 5 recetas (3 sin pasos),
  perfil y rangos con datos de mentira, temporizador sin cuenta regresiva.

## 3. Qué se implementó

### Backend Supabase — `src/services/supabase.js`, `src/context/AuthContext.js`
- **Registro e inicio de sesión** usan Supabase Auth. El perfil, las alergias,
  los favoritos y el historial se consultan y guardan en Supabase.
- Puedes continuar como **invitado** sin crear una cuenta. El catálogo, las
  recetas propias, la despensa, los favoritos, el historial, las compras y el
  perfil se guardan localmente. Al iniciar sesión posteriormente, Cozzi ofrece
  importar esos datos a la cuenta; las sesiones de cocina y los temporizadores
  permanecen en el dispositivo.
- La sesión persiste con AsyncStorage en iOS/Android y el almacenamiento web
  del navegador.
- El catálogo, las recetas propias, la lista de compras y la despensa personal
  usan tablas remotas con políticas Row Level Security (RLS).
- La URL y la publishable key se configuran en `.env.local`; nunca se incluye
  una Secret key en la app.
- Las migraciones SQL crean las tablas, las políticas RLS, el perfil al
  registrarse y guardan atómicamente las recetas propias.
- Para actualizar Supabase con nuevas migraciones, ejecuta `supabase db push`
  desde el proyecto vinculado o aplica el archivo SQL correspondiente desde el
  editor SQL del dashboard.
- Las sesiones activas de cocina y temporizadores siguen en almacenamiento local.
- Las cuentas locales anteriores no se convierten automáticamente en cuentas
  Supabase; cada persona debe registrarse de nuevo.
- Al crear o editar una receta propia se puede elegir **Comida** o **Postre**;
  cada platillo usa una ilustración distinta en sus filas y en el detalle.
- Al crear o editar una receta propia se elige cuántos pasos tendrá y se escribe
  cada instrucción en su propio campo.
- En las recetas propias se pueden marcar uno o más alérgenos para cada
  ingrediente; se usan en la advertencia antes de cocinar.
- El formulario de receta permite guardar tiempo de preparación, dificultad
  (Fácil, Media o Difícil) y porciones; valida rangos razonables antes de guardar.
- El perfil permite editar el nombre y las alergias de cuentas registradas; los
  invitados también pueden personalizar su nombre y alergias, guardadas localmente.
- El perfil permite elegir entre cinco avatares ilustrados incluidos en `assets/`.
  La selección de las cuentas se guarda en Supabase y la de los invitados, localmente.
- La pantalla **Configuración** permite elegir porciones predeterminadas,
  activar o desactivar respuestas habladas y ajustar su velocidad, iniciar
  automáticamente “Oye Cozzi” al abrir una receta en Android, además de
  personalizar el sonido y la vibración de temporizadores. Las cuentas sincronizan
  estas preferencias en Supabase; las de invitado se guardan en el dispositivo.
- La primera vez que se abre Cozzi aparece una guía breve con las funciones
  principales. Se puede saltar y volver a abrir desde Configuración; el estado
  se guarda localmente en el dispositivo.
- La interfaz incluye microanimaciones al pulsar controles, cambiar de paso en
  la guía, actualizar listas y avanzar por una receta. Se respeta la preferencia
  del sistema para reducir el movimiento.
- En el perfil se pueden agregar alergias personalizadas además de las opciones
  predefinidas, y quitar las que ya no se necesiten.
- El perfil permite eliminar la cuenta registrada y sus datos remotos. La
  eliminación de perfiles de invitado borra sus datos locales de ese dispositivo.
- Antes de iniciar una receta, Cozzi advierte si sus ingredientes coinciden con
  las alergias del perfil y pregunta si se desea continuar.
- En "Cocina conmigo" se ajustan las porciones con controles en pantalla y se
  muestran las cantidades recalculadas.
- La búsqueda admite texto o voz y filtros combinables por tiempo, dificultad,
  tipo de comida, porciones mínimas y alérgenos del perfil.
- "¿Qué puedo cocinar?" permite administrar una despensa personal (agregar,
  consultar, editar y eliminar ingredientes). Las sugerencias combinan los
  ingredientes guardados con los que se escriben para una búsqueda puntual; se
  pueden agregar los faltantes de cada receta a la lista de compras.
- En el detalle de una receta se marcan los ingredientes que ya se tienen; solo
  los faltantes se agregan a la lista. Los elementos se pueden marcar como
  comprados o eliminar individualmente.
- Los temporizadores programan una notificación local para que el dispositivo
  avise aunque Cozzi esté en segundo plano o la pantalla esté bloqueada. Requiere
  permiso de notificaciones; Android puede retrasar avisos según sus ajustes de
  batería. En web el aviso solo funciona mientras la pestaña está abierta.

### Varios platillos al mismo tiempo — `src/context/CookingContext.js`
- Cada receta en curso es una **sesión** con su propio paso, porciones y
  temporizadores. Puedes cocinar arroz con pollo y quesadillas a la vez.
- **Inicio** muestra la sección "Cocinando ahora" con el paso y el tiempo
  restante de cada platillo; al tocarlo retomas donde ibas.
- En "Cocina conmigo" aparecen chips con los **otros platillos en curso** para
  cambiar de uno a otro sin perder el avance.
- **Temporizadores**: varios por platillo, cuenta regresiva real, arrancan solos
  al llegar a un paso con tiempo (`timers` en la receta) o con un comando.
  Guardan la hora de fin, así que siguen corriendo si cambias de pantalla o
  cierras la app.
- Al terminar un temporizador sale un **aviso en cualquier pantalla**
  (`TimerAlerts`), se lee en voz alta y vibra en el celular.
- Las sesiones se guardan por usuario: al reabrir la app tus platillos siguen.

### Base de "Cocina conmigo" por voz — `src/services/voice.js`, `src/utils/voiceCommands.js`
- **Leer en voz alta** (`expo-speech`): toca la tarjeta del paso o usa los
  comandos. Funciona en Android, iOS y web.
- **Intérprete de comandos** (`parseCommand`): función pura que convierte una
  frase en una acción. Entiende los comandos de la propuesta:
  siguiente / anterior / repite / continuar / pausar / más despacio,
  "¿qué sigue?", "pon un temporizador de 10 min", "cancela el temporizador",
  "¿cuánto tiempo falta?", "¿cuánto necesito?", "quiero cocinar para 6 personas"
  (recalcula cantidades), "¿con qué lo sustituyo?", "explícame" y "terminar".
  Reconoce números en dígitos o palabras ("quince minutos").
- **Preguntas culinarias contextuales**: Cozzi consulta los consejos y pasos de
  la receta activa, sus temperaturas y tiempos documentados, y algunas
  recomendaciones locales para corregir salsas líquidas/espesas, exceso de sal,
  comida quemada o reseca. No usa IA externa; si la receta no contiene el dato,
  lo indica en vez de inventarlo.
- **Comando escrito**: una caja de texto en la pantalla ejecuta exactamente la
  misma lógica que la voz. Sirve para probar y para quien no pueda hablar.
- **Micrófono**: en web (Chrome/Edge) escucha y ejecuta comandos con la Web
  Speech API. En Android/iOS usa `@react-native-voice/voice`; el permiso se
  solicita al iniciar el reconocimiento. En celular requiere un development
  build, no funciona en Expo Go.
- **Modo manos libres Android**: opcional dentro de “Cocina conmigo”. Usa el
  reconocedor de voz de Android en sesiones repetidas para detectar “Oye Cozzi”
  y luego escuchar una instrucción. Mientras el modo esté activado, Cozzi vuelve
  a escuchar automáticamente después de cada comando o respuesta. Puede depender
  de internet y consumir más batería que un detector local. Al salir de la
  pantalla, el modo se desactiva y el micrófono se cierra; hay que activarlo de
  nuevo al volver. También se detiene al minimizar la app. Si una notificación
  interrumpe el reconocimiento, Cozzi reintenta automáticamente con pausas
  crecientes sin apagar el modo manos libres.
- Los consejos tipo "¿cómo sé que está lista?" salen del campo `tips` de cada
  receta; los sustitutos, del campo `substitute` de cada ingrediente.

### Más platillos — `src/data/mock.js`
De 5 a **17 recetas completas** (ingredientes con alérgenos y sustitutos, pasos,
temporizadores y consejos): 3 desayunos, 7 comidas, 2 cenas y 5 postres.
Se agregan en `mock.js` con el mismo formato (está documentado arriba del archivo).

### Despensa personal — `pantry_items`
- CRUD de ingredientes disponibles con nombre y cantidad opcional.
- Las cuentas registradas guardan su despensa en Supabase con RLS; los invitados
  la guardan localmente en SQLite o en el almacenamiento web.
- "¿Qué puedo cocinar?" usa la despensa guardada junto con ingredientes escritos
  para generar sugerencias de recetas.

### Rangos y logros — `src/utils/ranks.js`
Se calculan **solo con el historial** de recetas completadas, como en la propuesta:

El perfil muestra ocho logros con su icono y progreso: recetas completadas,
postres, desayunos, variedad de categorías, recetas distintas y días de cocina.

| Nivel | Recetas completadas |
|---|---|
| 1 — Principiante | 0 a 4 |
| 2 — Aprendiz | 5 a 14 |
| 3 — Cocinero | 15 a 29 |
| 4 — Chef | 30 en adelante |

| Logro | Condición |
|---|---|
| Cocinero principiante | 1 receta |
| Chef casero | 5 recetas |
| Chef experto | 15 recetas |
| Repostero | 5 postres |

- Una receta cuenta al **terminar el último paso** ("Terminar receta" o el
  comando "terminar"). Si la preparas dos veces, cuenta dos veces.
- El perfil muestra nivel, barra de progreso, cuántas recetas faltan para el
  siguiente nivel, logros con nombre, favoritos reales e historial.
- Al terminar una receta se avisa si subiste de nivel o desbloqueaste un logro.

---

## 4. Estructura del proyecto

```
CozziApp/
├── App.js                  # SafeAreaProvider + AuthProvider + CookingProvider + navegación
├── index.js                # Punto de entrada
├── app.json
├── metro.config.js         # Incluye el WASM requerido por SQLite en web
├── assets/
└── src/
    ├── theme/              # Colores, espaciado y radios
    ├── navigation/         # routes.js y RootNavigator.js (con pantalla de carga de sesión)
    ├── context/
    │   ├── AuthContext.js      # Registro, login, sesión, favoritos, historial
    │   └── CookingContext.js   # NUEVO: platillos simultáneos y temporizadores
    ├── data/
    │   └── profileAvatars.js   # Avatares disponibles para personalizar el perfil
    ├── services/               # NUEVO
    │   ├── storage.js          # Esquema SQLite, consultas y persistencia auxiliar
    │   ├── timerNotifications.js # Avisos locales para temporizadores móviles
    │   └── voice.js            # Leer en voz alta y reconocimiento de voz
    ├── utils/                  # NUEVO
    │   ├── voiceCommands.js    # Frase -> comando
    │   ├── ranks.js            # Niveles y logros
    │   ├── quantities.js       # Ajuste de porciones
    │   └── notify.js           # Alertas que funcionan también en web
    ├── data/mock.js            # 17 recetas iniciales y opciones de perfil
    ├── components/             # Los del esqueleto + TimerAlerts
    └── screens/                # Una pantalla por wireframe
```

## 5. Cómo probarlo rápido

1. `npm run web`, crea una cuenta y entra.
2. En Inicio toca **Cocina conmigo** (arroz con pollo) y escribe `siguiente` dos veces:
   el paso 3 inicia un temporizador solo.
3. Regresa con ← : Inicio ya muestra **Cocinando ahora**.
4. Busca "Quesadillas", ábrela y toca **Cocina conmigo**: ahora hay dos platillos
   y aparece un chip para cambiar entre ellos.
5. Prueba `pon un temporizador de 10 segundos`, `¿con qué sustituyo la tortilla?`,
   o toca 🎤 en Chrome y habla.
6. Llega al último paso, toca **Terminar receta** y revisa el Perfil.

## 6. Limitaciones actuales

- **Reconocimiento de voz nativo**: en Android/iOS requiere un development
  build; Expo Go no incluye el módulo nativo.
- **Notificaciones en Android/iOS**: después de instalar la nueva dependencia,
  genera e instala un development build para incluir el módulo nativo. Acepta el
  permiso de notificaciones cuando Cozzi lo solicite.
- **“Oye Cozzi” en Android**: el modo manos libres usa el servicio de
  reconocimiento de voz disponible en el dispositivo para detectar la frase y
  procesar el comando. Según el proveedor configurado en Android, puede usar
  internet; no es una detección local garantizada. Requiere un development build
  con el módulo nativo de voz y el permiso del micrófono.
- **Importación de invitado**: al iniciar sesión con datos de invitado guardados
  en el dispositivo, Cozzi ofrece combinarlos con la cuenta. Se importan recetas
  propias, despensa, compras, favoritos, historial, alergias y personalizaciones
  de perfil; las sesiones y temporizadores no se transfieren. El nombre y los
  datos ya personalizados de la cuenta se conservan. Los datos locales solo se
  borran después de confirmar la importación en Supabase. Los datos locales
  antiguos que no pertenezcan al perfil de invitado no se migran automáticamente.
  Las contraseñas no se migran; las personas deben crear una cuenta Supabase.

## 7. Configuración de Supabase

El proyecto usa la URL y publishable key de `.env.local`. Ejecuta las migraciones
en orden desde el SQL Editor de Supabase:

1. `supabase/migrations/20261114224400_initial_schema.sql`
2. `supabase/migrations/20261114230500_seed_recipes.sql` (carga el catálogo y
   crea la función transaccional para guardar recetas propias).
3. `supabase/migrations/20261122204700_fix_save_user_recipe_ambiguous_column.sql`
   (corrige la función para guardar recetas propias).
4. `supabase/migrations/20261127193000_create_pantry_items.sql` (crea la
   despensa personal con políticas RLS).
5. `supabase/migrations/20261128200500_add_profile_preferences.sql` (agrega las
   preferencias de cocina, voz y temporizadores al perfil).
6. `supabase/migrations/20261128201500_add_auto_hands_free_preference.sql`
   (agrega la preferencia de activación automática de “Oye Cozzi” en Android).
7. `supabase/migrations/20261128221700_add_profile_avatar.sql`
   (agrega el avatar elegido al perfil).
8. `supabase/migrations/20261128231800_import_guest_data.sql` (crea la función
   transaccional e idempotente para importar datos de invitado).

La base de datos actual contiene tablas anteriores con nombres en español, como
`perfiles` y `recetas`; la app consulta tablas en inglés, como `profiles` y
`recipes`. Ejecutar estas migraciones crea el esquema esperado por Cozzi sin
borrar las tablas en español. La primera migración también crea el perfil
faltante de los usuarios que ya existían en Supabase Auth. Los datos guardados
en las tablas anteriores no se copian automáticamente al nuevo esquema.

Para confirmar correos, revisa **Authentication → URL Configuration** en
Supabase: el `Site URL` no debe ser `localhost` si el dispositivo que abre el
correo no puede acceder a ese servidor. El enlace puede confirmar la cuenta y
después mostrar `ERR_CONNECTION_REFUSED` al intentar redirigir; verifica en
**Authentication → Users** que el correo aparezca confirmado. Las sesiones de
cocina y temporizadores permanecen locales.

Para recuperar contraseñas, agrega `cozzi://reset-password` a **Authentication
→ URL Configuration → Redirect URLs**. En desarrollo web permite también
`http://localhost:8081/**`; en producción agrega el origen web correspondiente.
El esquema `cozzi` está declarado en `app.json`, por lo que cambiarlo requiere
recompilar la aplicación nativa.

Para habilitar la eliminación de cuentas registradas, configura la clave
`SUPABASE_SERVICE_ROLE_KEY` como secreto del proyecto (nunca en `.env.local` ni
en la app) y despliega la función:

```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
supabase functions deploy delete-account
```

Reemplaza `your-service-role-key` por la clave de servicio del proyecto y
ejecuta los comandos desde el proyecto vinculado a Supabase.

La función valida la sesión del usuario antes de eliminar su cuenta de Auth;
las relaciones del esquema borran en cascada su perfil, recetas propias,
favoritos, historial y lista de compras. La clave de servicio solo se usa en
el entorno seguro de Supabase.
