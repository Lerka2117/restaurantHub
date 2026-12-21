package by.restauranthub;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class RestaurantHub {
    public static void main(String[] args) {
        SpringApplication application = new SpringApplication(RestaurantHub.class);
        String database = System.getenv("RENDER_DATABASE_URL");
        String neon = System.getenv("DATABASE_URL");
        if (neon != null && !neon.isBlank() && System.getenv("DB_URL") == null) {
            URI uri = postgresUri(neon);
            String rawCredentials = uri.getRawUserInfo();
            int colon = rawCredentials == null ? -1 : rawCredentials.indexOf(':');
            if (colon < 1 || colon == rawCredentials.length() - 1) {
                throw new IllegalStateException("Missing PostgreSQL environment credentials");
            }
            application.setDefaultProperties(Map.of(
                "DB_URL", jdbcUrl(uri) + "?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory",
                "DB_USER", decode(rawCredentials.substring(0, colon)),
                "DB_PASSWORD", decode(rawCredentials.substring(colon + 1))));
        } else if (database != null && !database.isBlank()) {
            application.setDefaultProperties(Map.of("DB_URL", jdbcUrl(postgresUri(database))));
        }
        application.run(args);
    }

    private static URI postgresUri(String connectionString) {
        URI uri;
        try {
            uri = URI.create(connectionString);
        } catch (IllegalArgumentException ignored) {
            throw new IllegalStateException("Invalid PostgreSQL connection configuration");
        }
        if (!("postgresql".equals(uri.getScheme()) || "postgres".equals(uri.getScheme())) || uri.getHost() == null
                || uri.getRawPath() == null || uri.getRawPath().length() < 2) {
            throw new IllegalStateException("Invalid PostgreSQL connection configuration");
        }
        return uri;
    }

    private static String decode(String value) {
        return URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
    }

    private static String jdbcUrl(URI uri) {
        int port = uri.getPort() < 0 ? 5432 : uri.getPort();
        return "jdbc:postgresql://" + uri.getHost() + ":" + port + uri.getRawPath();
    }
}
