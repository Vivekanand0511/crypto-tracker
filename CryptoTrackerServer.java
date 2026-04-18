import com.sun.net.httpserver.HttpServer;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpExchange;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.concurrent.ConcurrentHashMap;
import java.time.Instant;

public class CryptoTrackerServer {
    // In-memory cache to prevent CoinGecko Rate Limit (429) errors
    private static final ConcurrentHashMap<String, CacheEntry> cache = new ConcurrentHashMap<>();
    private static final long CACHE_DURATION_MS = 60000; // 60 seconds

    static class CacheEntry {
        String data;
        long timestamp;
        CacheEntry(String data, long timestamp) {
            this.data = data;
            this.timestamp = timestamp;
        }
    }

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
        server.createContext("/api/proxy", new ProxyHandler());
        server.setExecutor(null); 
        server.start();
        System.out.println("Pro caching server running on http://localhost:8080");
    }

    static class ProxyHandler implements HttpHandler {
        private static final HttpClient client = HttpClient.newHttpClient();

        @Override
        public void handle(HttpExchange t) throws IOException {
            t.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
            t.getResponseHeaders().add("Content-Type", "application/json");

            String query = t.getRequestURI().getQuery();
            String endpoint = "";
            if (query != null && query.startsWith("endpoint=")) {
                endpoint = query.substring(9); 
            }

            if (endpoint.isEmpty()) {
                sendResponse(t, 400, "{\"error\": \"Missing endpoint parameter\"}");
                return;
            }

            // Check cache first
            long now = Instant.now().toEpochMilli();
            if (cache.containsKey(endpoint) && (now - cache.get(endpoint).timestamp) < CACHE_DURATION_MS) {
                sendResponse(t, 200, cache.get(endpoint).data);
                return;
            }

            // Fetch from API if not in cache
            try {
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create("https://api.coingecko.com/api/v3/" + endpoint))
                        .GET()
                        .build();

                HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
                
                // Store successful responses in the cache
                if (response.statusCode() == 200) {
                    cache.put(endpoint, new CacheEntry(response.body(), now));
                }
                
                sendResponse(t, response.statusCode(), response.body());
            } catch (Exception e) {
                sendResponse(t, 500, "{\"error\": \"Failed to fetch data\"}");
            }
        }

        private void sendResponse(HttpExchange t, int statusCode, String responseBody) throws IOException {
            byte[] bytes = responseBody.getBytes();
            t.sendResponseHeaders(statusCode, bytes.length);
            OutputStream os = t.getResponseBody();
            os.write(bytes);
            os.close();
        }
    }
}