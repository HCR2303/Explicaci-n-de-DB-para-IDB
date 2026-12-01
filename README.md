# DB HCRuiz — Bases de datos e IA

Landing page interactiva que explica bases de datos relacionales, no relacionales y vectoriales, y cómo las usa un asistente de IA con RAG.

## Estructura
```
DB HCRuiz/
├── index.html                  Página principal (raíz, compatible con GitHub Pages)
├── css/styles.css              CSS compilado
├── scss/styles.scss            Fuente de estilos (SASS)
├── js/app.js                   Interactividad
├── iniciar.bat                 Compila y ejecuta el servidor Java (Windows)
└── server/src/BaseDatosServer.java   Servidor HTTP + API (Java 8+, sin dependencias)
```

## Publicación en GitHub Pages
GitHub Pages sirve solo archivos estáticos, por lo que la API Java no se ejecuta ahí.
La página lo detecta y usa automáticamente el motor vectorial equivalente escrito en JavaScript.

## Ejecutar localmente con la API Java
Doble clic en `iniciar.bat`, o:
```
cd server
javac --release 8 -encoding UTF-8 -d out src/BaseDatosServer.java
java -cp out BaseDatosServer 8080 ..
```
Abrir http://localhost:8080

## API
- `GET /api/search?q=texto` — búsqueda semántica sobre la base vectorial en memoria.
- `GET /api/rag?q=texto` — flujo RAG simulado (embedding, recuperación, prompt y respuesta).

## Recompilar estilos
```
npx sass --no-source-map scss/styles.scss css/styles.css
```
