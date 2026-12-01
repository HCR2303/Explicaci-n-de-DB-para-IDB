@echo off
REM Compila y ejecuta el servidor Java de la landing DB HCRuiz
cd /d "%~dp0server"
if not exist out mkdir out
javac --release 8 -encoding UTF-8 -d out src\BaseDatosServer.java
start "" http://localhost:8080
java -cp out BaseDatosServer 8080 ..\public
