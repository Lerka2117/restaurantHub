package by.restauranthub;

import java.net.URI;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class RestaurantHub {
    public static void main(String[] args) {
        SpringApplication application = new SpringApplication(RestaurantHub.class);
        String database = System.getenv("RENDER_DATABASE_URL");
        if (database != null && !database.isBlank()) {
            application.setDefaultProperties(Map.of("DB_URL", jdbcUrl(database)));
        }
        application.run(args);
    }

    private static String jdbcUrl(String connectionString) {
        URI uri;
        try {
            uri = URI.create(connectionString);
        } catch (IllegalArgumentException ignored) {
            throw new IllegalStateException("Invalid Render PostgreSQL connection configuration");
        }
        if (!"postgresql".equals(uri.getScheme()) || uri.getHost() == null
                || uri.getRawPath() == null || uri.getRawPath().length() < 2) {
            throw new IllegalStateException("Invalid Render PostgreSQL connection configuration");
        }
        int port = uri.getPort() < 0 ? 5432 : uri.getPort();
        return "jdbc:postgresql://" + uri.getHost() + ":" + port + uri.getRawPath();
    }
}
