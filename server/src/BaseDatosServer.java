import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Servidor HTTP de la landing "Bases de Datos e IA" (HCRuiz).
 *
 * - Sirve los archivos estáticos de la raíz del proyecto (index.html, css, js).
 * - GET /api/search?q=...  Búsqueda semántica simulada sobre una base vectorial en memoria.
 * - GET /api/rag?q=...     Flujo RAG simulado: recuperación + contexto + respuesta.
 *
 * Sin dependencias externas: solo JDK 8+.
 */
public class BaseDatosServer {

    /* ===================== "Modelo de embeddings" didáctico ===================== */

    /** Cada dimensión del vector representa un concepto. */
    static final String[] DIMENSIONES = {
            "Descanso", "Dinero", "Salud", "Tecnología", "Formación", "Trabajo remoto"
    };

    /** Raíces de palabras asociadas a cada concepto (sin acentos). */
    static final String[][] RAICES = {
            {"vacacion", "descans", "dias libre", "dia libre", "permiso", "festiv", "asueto", "viaj", "playa", "familia", "libre"},
            {"gasto", "reembols", "dinero", "pago", "nomina", "sueldo", "factur", "viatico", "hotel", "avion", "comida", "cobr", "costo", "precio"},
            {"salud", "medic", "seguro", "enferm", "doctor", "hospital", "incapacidad", "consulta", "dolor", "receta", "bienestar"},
            {"comput", "laptop", "contrasen", "password", "sistema", "correo", "softwar", "internet", "red", "vpn", "equipo", "tecnolog", "clave"},
            {"curso", "capacit", "aprend", "formac", "certific", "taller", "estudi", "idioma", "diplomado", "beca"},
            {"casa", "remot", "home", "distancia", "hibrid", "teletrabaj", "oficina", "horario", "videollamada"}
    };

    static class Documento {
        final String id, titulo, texto;
        double[] vector;
        Documento(String id, String titulo, String texto) {
            this.id = id; this.titulo = titulo; this.texto = texto;
        }
    }

    /** Base de conocimiento: lo que un asistente de IA tendría almacenado en su base vectorial. */
    static final List<Documento> BASE = new ArrayList<Documento>();
    static {
        BASE.add(new Documento("D1", "Política de vacaciones",
                "Cada colaborador dispone de 12 días de vacaciones al cumplir su primer año, que aumentan conforme a la antigüedad. Las solicitudes de descanso se registran con 15 días de anticipación."));
        BASE.add(new Documento("D2", "Reembolso de gastos de viaje",
                "Los gastos de viaje como hotel, avión y comida se reembolsan presentando factura dentro de los 10 días posteriores. El pago se deposita en la siguiente nómina."));
        BASE.add(new Documento("D3", "Seguro de gastos médicos",
                "Todo el personal cuenta con seguro de gastos médicos mayores. Para una consulta o visita al hospital se presenta la credencial de la aseguradora."));
        BASE.add(new Documento("D4", "Cambio de contraseña",
                "La contraseña del correo y del sistema se cambia cada 90 días desde el portal de tecnología. Si el equipo se bloquea, se solicita soporte por la mesa de ayuda."));
        BASE.add(new Documento("D5", "Programa de capacitación",
                "La empresa ofrece cursos, talleres y certificaciones en línea. Las becas para idiomas y diplomados se solicitan al área de formación."));
        BASE.add(new Documento("D6", "Lineamientos de trabajo remoto",
                "El esquema híbrido permite trabajar desde casa dos días por semana, respetando el horario laboral y conectándose a la VPN para videollamadas."));
        BASE.add(new Documento("D7", "Incapacidades por enfermedad",
                "En caso de enfermedad, la incapacidad emitida por el doctor debe enviarse por correo a Recursos Humanos para justificar los días de ausencia."));
        BASE.add(new Documento("D8", "Equipo de cómputo en casa",
                "Quien trabaja a distancia puede solicitar una laptop y accesorios. El equipo de tecnología configura la red y el software necesario."));
        for (Documento d : BASE) {
            d.vector = vectorizar(d.titulo + " " + d.texto);
        }
    }

    static String normalizar(String s) {
        String n = Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return n.replaceAll("\\p{M}", "");
    }

    /** Convierte un texto en un vector de 6 dimensiones (conteo de conceptos, normalizado). */
    static double[] vectorizar(String texto) {
        String t = " " + normalizar(texto).replaceAll("[^a-z0-9 ]", " ") + " ";
        double[] v = new double[DIMENSIONES.length];
        for (int i = 0; i < RAICES.length; i++) {
            for (String raiz : RAICES[i]) {
                int idx = t.indexOf(" " + raiz);
                while (idx >= 0) {
                    v[i] += 1;
                    idx = t.indexOf(" " + raiz, idx + 1);
                }
            }
        }
        double norma = 0;
        for (double x : v) norma += x * x;
        norma = Math.sqrt(norma);
        if (norma > 0) for (int i = 0; i < v.length; i++) v[i] /= norma;
        return v;
    }

    static double coseno(double[] a, double[] b) {
        double s = 0;
        for (int i = 0; i < a.length; i++) s += a[i] * b[i];
        return s; // ambos vectores ya están normalizados
    }

    /** Proyección 2D: cada concepto es un punto en un círculo; el vector es el promedio ponderado. */
    static double[] proyectar(double[] v) {
        double x = 0, y = 0, suma = 0;
        for (int i = 0; i < v.length; i++) {
            double ang = (Math.PI * 2 * i) / v.length - Math.PI / 2;
            x += v[i] * Math.cos(ang);
            y += v[i] * Math.sin(ang);
            suma += v[i];
        }
        if (suma == 0) return new double[]{0, 0};
        return new double[]{x / suma, y / suma};
    }

    static class Resultado implements Comparable<Resultado> {
        final Documento doc; final double score;
        Resultado(Documento doc, double score) { this.doc = doc; this.score = score; }
        public int compareTo(Resultado o) { return Double.compare(o.score, score); }
    }

    static List<Resultado> buscar(double[] q) {
        List<Resultado> r = new ArrayList<Resultado>();
        for (Documento d : BASE) r.add(new Resultado(d, coseno(q, d.vector)));
        Collections.sort(r);
        return r;
    }

    /* ===================== JSON mínimo ===================== */

    static String esc(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                default: b.append(c);
            }
        }
        return "\"" + b + "\"";
    }

    static String arr(double[] v) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) {
            if (i > 0) b.append(',');
            b.append(String.format(Locale.ROOT, "%.4f", v[i]));
        }
        return b.append(']').toString();
    }

    static String jsonBusqueda(String q) {
        double[] qv = vectorizar(q);
        StringBuilder b = new StringBuilder("{");
        b.append("\"dimensiones\":[");
        for (int i = 0; i < DIMENSIONES.length; i++) {
            if (i > 0) b.append(',');
            b.append(esc(DIMENSIONES[i]));
        }
        b.append("],\"consulta\":{\"texto\":").append(esc(q))
                .append(",\"vector\":").append(arr(qv))
                .append(",\"xy\":").append(arr(proyectar(qv))).append("},");
        b.append("\"resultados\":[");
        List<Resultado> rs = buscar(qv);
        for (int i = 0; i < rs.size(); i++) {
            Resultado r = rs.get(i);
            if (i > 0) b.append(',');
            b.append("{\"id\":").append(esc(r.doc.id))
                    .append(",\"titulo\":").append(esc(r.doc.titulo))
                    .append(",\"texto\":").append(esc(r.doc.texto))
                    .append(",\"vector\":").append(arr(r.doc.vector))
                    .append(",\"xy\":").append(arr(proyectar(r.doc.vector)))
                    .append(",\"score\":").append(String.format(Locale.ROOT, "%.4f", r.score))
                    .append('}');
        }
        return b.append("]}").toString();
    }

    static String jsonRag(String q) {
        double[] qv = vectorizar(q);
        List<Resultado> rs = buscar(qv);
        List<Resultado> top = new ArrayList<Resultado>();
        for (Resultado r : rs) if (r.score > 0.2 && top.size() < 2) top.add(r);

        StringBuilder contexto = new StringBuilder();
        for (Resultado r : top) contexto.append("[").append(r.doc.titulo).append("] ").append(r.doc.texto).append("\n");

        String prompt = "Eres un asistente institucional. Responde SOLO con base en el contexto.\n\n"
                + "CONTEXTO:\n" + (top.isEmpty() ? "(sin documentos relevantes)\n" : contexto.toString())
                + "\nPREGUNTA: " + q;

        String respuesta;
        if (top.isEmpty()) {
            respuesta = "No encontré información sobre ese tema en la base de conocimiento. "
                    + "En lugar de inventar una respuesta, le sugiero consultar con el área correspondiente.";
        } else {
            Documento d = top.get(0).doc;
            respuesta = "De acuerdo con el documento «" + d.titulo + "»: " + d.texto;
            if (top.size() > 1) respuesta += " Como información complementaria, puede revisar «" + top.get(1).doc.titulo + "».";
        }

        StringBuilder b = new StringBuilder("{");
        b.append("\"pregunta\":").append(esc(q))
                .append(",\"vector\":").append(arr(qv))
                .append(",\"recuperados\":[");
        for (int i = 0; i < top.size(); i++) {
            if (i > 0) b.append(',');
            b.append("{\"titulo\":").append(esc(top.get(i).doc.titulo))
                    .append(",\"score\":").append(String.format(Locale.ROOT, "%.4f", top.get(i).score)).append('}');
        }
        b.append("],\"prompt\":").append(esc(prompt))
                .append(",\"respuesta\":").append(esc(respuesta)).append('}');
        return b.toString();
    }

    /* ===================== Servidor ===================== */

    static void enviar(HttpExchange ex, int code, String tipo, byte[] cuerpo) throws IOException {
        ex.getResponseHeaders().set("Content-Type", tipo);
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.sendResponseHeaders(code, cuerpo.length);
        OutputStream os = ex.getResponseBody();
        os.write(cuerpo);
        os.close();
    }

    static String parametro(HttpExchange ex, String nombre) throws IOException {
        String query = ex.getRequestURI().getRawQuery();
        if (query == null) return "";
        for (String par : query.split("&")) {
            String[] kv = par.split("=", 2);
            if (kv[0].equals(nombre) && kv.length > 1) return URLDecoder.decode(kv[1], "UTF-8");
        }
        return "";
    }

    static String tipoMime(String archivo) {
        if (archivo.endsWith(".html")) return "text/html; charset=utf-8";
        if (archivo.endsWith(".css")) return "text/css; charset=utf-8";
        if (archivo.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (archivo.endsWith(".svg")) return "image/svg+xml";
        if (archivo.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    public static void main(String[] args) throws IOException {
        int puerto = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        final Path raiz = Paths.get(args.length > 1 ? args[1] : "..").toAbsolutePath().normalize();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", puerto), 0);

        server.createContext("/api/search", ex -> {
            String json = jsonBusqueda(parametro(ex, "q"));
            enviar(ex, 200, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
        });

        server.createContext("/api/rag", ex -> {
            String json = jsonRag(parametro(ex, "q"));
            enviar(ex, 200, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
        });

        server.createContext("/", ex -> {
            String ruta = ex.getRequestURI().getPath();
            if (ruta.equals("/")) ruta = "/index.html";
            Path archivo = raiz.resolve(ruta.substring(1)).normalize();
            if (!archivo.startsWith(raiz) || !Files.isRegularFile(archivo)) {
                enviar(ex, 404, "text/plain; charset=utf-8", "No encontrado".getBytes(StandardCharsets.UTF_8));
                return;
            }
            enviar(ex, 200, tipoMime(archivo.toString()), Files.readAllBytes(archivo));
        });

        server.start();
        System.out.println("Servidor HCRuiz activo en http://localhost:" + puerto);
        System.out.println("Sirviendo archivos desde: " + raiz);
    }
}
