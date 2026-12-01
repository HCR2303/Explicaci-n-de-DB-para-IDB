# DB HCRuiz — Bases de datos e IA

Landing page interactiva que explica bases de datos relacionales, no relacionales y vectoriales, y cómo las usa un asistente de IA con RAG.

## Estructura
```
DB HCRuiz/
├── iniciar.bat                 Compila y ejecuta el servidor (Windows)
├── server/src/BaseDatosServer.java   Servidor HTTP + API (Java 8+, sin dependencias)
└── public/
    ├── index.html
    ├── scss/styles.scss        Fuente de estilos (SASS)
    ├── css/styles.css          CSS compilado
    └── js/app.js               Interactividad
```

## Ejecutar
Doble clic en `iniciar.bat`, o:
```
cd server
javac --release 8 -encoding UTF-8 -d out src/BaseDatosServer.java
java -cp out BaseDatosServer 8080 ../public
```
Abrir http://localhost:8080

## API
- `GET /api/search?q=texto` — búsqueda semántica sobre la base vectorial en memoria.
- `GET /api/rag?q=texto` — flujo RAG simulado (embedding, recuperación, prompt y respuesta).

Si se abre `index.html` directamente sin servidor, el JavaScript usa un motor local equivalente.

## Recompilar estilos
```
npx sass --no-source-map public/scss/styles.scss public/css/styles.css
```
