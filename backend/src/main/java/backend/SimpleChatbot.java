package backend;

import com.sun.net.httpserver.HttpServer;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpExchange;

import com.google.genai.Client;
import com.google.genai.ResponseStream;
import com.google.genai.types.GenerateContentResponse;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;

public class SimpleChatbot {
    
    private static final Client sharedClient = buildClient();
    private static final Map<String, ChatHandler.CachedResponse> cache = new ConcurrentHashMap<>();
    private static final long CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
    private static final Semaphore rateLimiter = new Semaphore(10);
    
    public static void main(String[] args) throws IOException {
        int port = 8080;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        
        // Chat endpoint
        server.createContext("/api/chat", new ChatHandler());
        
        // Health check endpoint
        server.createContext("/api/health", new HealthHandler());
        
        server.setExecutor(null);
        server.start();
        
        System.out.println("Simple Chatbot Server started on port " + port);
        System.out.println("Chat endpoint: http://localhost:" + port + "/api/chat");
        System.out.println("Using Gemini API");
    }

    private static Client buildClient() {
        String apiKey = System.getenv("GEMINI_API_KEY");
        System.out.println("DEBUG: GEMINI_API_KEY is: " + (apiKey != null ? "PRESENT" : "NULL"));
        if (apiKey != null && !apiKey.isBlank()) {
            return Client.builder().apiKey(apiKey).build();
        }
        return new Client();
    }
    
    static class ChatHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            // Add CORS headers
            exchange.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
            exchange.getResponseHeaders().add("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            exchange.getResponseHeaders().add("Access-Control-Allow-Headers", "Content-Type, Authorization");
            
            if ("OPTIONS".equals(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(204, -1);
                return;
            }
            
            if (!"POST".equals(exchange.getRequestMethod())) {
                sendError(exchange, 405, "Method not allowed");
                return;
            }

            if (!rateLimiter.tryAcquire()) {
                sendError(exchange, 429, "Too many requests. Please try again later.");
                return;
            }

            try {
                String requestBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                boolean wantsStream = wantsStream(exchange);

                CachedResponse cached = cache.get(requestBody);
                if (cached != null && !cached.isExpired()) {
                    if (wantsStream) {
                        streamCachedResponse(exchange, cached.response);
                    } else {
                        sendJsonReply(exchange, cached.response);
                    }
                    return;
                }

                String reply;
                if (wantsStream) {
                    reply = streamResponse(exchange, requestBody);
                } else {
                    reply = fetchResponse(requestBody);
                    sendJsonReply(exchange, reply);
                }

                if (reply != null && !reply.isBlank()) {
                    cache.put(requestBody, new CachedResponse(reply));
                    cleanupExpiredCache();
                }
            } catch (Exception e) {
                e.printStackTrace();
                if (wantsStream(exchange)) {
                    streamCachedResponse(exchange, "Sorry, I encountered an error.");
                } else {
                    sendError(exchange, 500, "Error calling AI: " + e.getMessage());
                }
            } finally {
                rateLimiter.release();
            }
        }

        private boolean wantsStream(HttpExchange exchange) {
            String accept = exchange.getRequestHeaders().getFirst("Accept");
            return accept != null && accept.contains("text/event-stream");
        }

        private String fetchResponse(String requestBody) {
            GenerateContentResponse response = sharedClient.models.generateContent(
                "gemini-3-flash-preview",
                requestBody,
                null
            );
            if (response == null || response.text() == null || response.text().isBlank()) {
                return "The model returned an empty response.";
            }
            return response.text();
        }

        private String streamResponse(HttpExchange exchange, String requestBody) throws IOException {
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream; charset=UTF-8");
            exchange.getResponseHeaders().add("Cache-Control", "no-cache");
            exchange.getResponseHeaders().add("Connection", "keep-alive");
            exchange.sendResponseHeaders(200, 0);

            StringBuilder full = new StringBuilder();
            try (OutputStream os = exchange.getResponseBody();
                 ResponseStream<GenerateContentResponse> stream = sharedClient.models.generateContentStream(
                     "gemini-3-flash-preview",
                     requestBody,
                     null
                 )) {
                String lastText = "";
                for (Object chunkObj : stream) {
                    if (!(chunkObj instanceof GenerateContentResponse)) {
                        continue;
                    }
                    GenerateContentResponse chunk = (GenerateContentResponse) chunkObj;
                    if (chunk == null || chunk.text() == null) {
                        continue;
                    }
                    String text = chunk.text();
                    String delta = text;
                    if (text.startsWith(lastText)) {
                        delta = text.substring(lastText.length());
                    }
                    lastText = text;
                    if (!delta.isEmpty()) {
                        full.append(delta);
                        writeSse(os, delta);
                    }
                }
                writeSse(os, "[DONE]");
            }
            return full.toString();
        }

        private void streamCachedResponse(HttpExchange exchange, String reply) throws IOException {
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream; charset=UTF-8");
            exchange.getResponseHeaders().add("Cache-Control", "no-cache");
            exchange.getResponseHeaders().add("Connection", "keep-alive");
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream os = exchange.getResponseBody()) {
                if (reply != null && !reply.isBlank()) {
                    writeSse(os, reply);
                }
                writeSse(os, "[DONE]");
            }
        }

        private void writeSse(OutputStream os, String data) throws IOException {
            String payload = "data: " + escapeSse(data) + "\n\n";
            os.write(payload.getBytes(StandardCharsets.UTF_8));
            os.flush();
        }

        private void sendJsonReply(HttpExchange exchange, String reply) throws IOException {
            String safeReply = reply != null ? reply : "No response.";
            String json = "{\"reply\":\"" + escapeJson(safeReply) + "\"}";
            byte[] responseBytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
            exchange.sendResponseHeaders(200, responseBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(responseBytes);
            }
        }

        private void sendError(HttpExchange exchange, int status, String message) throws IOException {
            String json = "{\"error\":\"" + escapeJson(message) + "\"}";
            byte[] responseBytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
            exchange.sendResponseHeaders(status, responseBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(responseBytes);
            }
        }

        private void cleanupExpiredCache() {
            cache.entrySet().removeIf(entry -> entry.getValue().isExpired());
        }

        private String escapeJson(String text) {
            return text
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t");
        }

        private String escapeSse(String text) {
            return text
                .replace("\r", "")
                .replace("\n", "\\n");
        }

        private static class CachedResponse {
            final String response;
            final long timestamp;

            CachedResponse(String response) {
                this.response = response;
                this.timestamp = System.currentTimeMillis();
            }

            boolean isExpired() {
                return System.currentTimeMillis() - timestamp > CACHE_TTL_MS;
            }
        }
    }
    
    static class HealthHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            exchange.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
            
            String response = "{\"status\":\"ok\"}";
            byte[] responseBytes = response.getBytes(StandardCharsets.UTF_8);
            
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, responseBytes.length);
            
            OutputStream os = exchange.getResponseBody();
            os.write(responseBytes);
            os.close();
        }
    }
}
