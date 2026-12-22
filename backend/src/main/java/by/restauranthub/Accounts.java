package by.restauranthub;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class Accounts {
    record Credentials(@NotBlank @Email @Size(max = 254) String email,
                       @NotBlank @Size(min = 8, max = 72) String password) {}
    record Customer(long id, String email, String role) {}
    private record Stored(long id, String hash) {}

    private final JdbcTemplate db;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder();
    private final String unusedPasswordHash = passwords.encode(UUID.randomUUID().toString());

    Accounts(JdbcTemplate db) {
        this.db = db;
    }

    @Transactional
    Customer register(Credentials input) {
        String email = input.email().toLowerCase(Locale.ROOT);
        validatePassword(input);
        Long id;
        try {
            id = db.queryForObject("""
                INSERT INTO customer(email,password_hash,role)
                VALUES (?, ?, 'CUSTOMER') RETURNING id
                """, Long.class, email, passwords.encode(input.password()));
        } catch (DuplicateKeyException ignored) {
            throw new ApiFailure(409, "Аккаунт с таким адресом уже существует");
        }
        db.update("INSERT INTO cart(customer_id,restaurant_id) VALUES (?,1)", id);
        return new Customer(id, email, "CUSTOMER");
    }

    Map<String, String> login(Credentials input) {
        validatePassword(input);
        var account = db.query("SELECT id,password_hash FROM customer WHERE email = ?",
                (row, n) -> new Stored(row.getLong(1), row.getString(2)),
                input.email().toLowerCase(Locale.ROOT)).stream().findFirst();
        boolean matches = passwords.matches(input.password(), account.map(Stored::hash).orElse(unusedPasswordHash));
        if (!matches || account.isEmpty()) {
            throw new ApiFailure(401, "Неверная почта или пароль");
        }
        Instant now = Instant.now();
        db.update("DELETE FROM customer_session WHERE expires_at <= now()");
        String token = UUID.randomUUID().toString();
        db.update("INSERT INTO customer_session(token,customer_id,expires_at) VALUES (?,?,?)",
            UUID.fromString(token), account.get().id(), java.sql.Timestamp.from(now.plus(2, ChronoUnit.HOURS)));
        return Map.of("accessToken", token, "tokenType", "Bearer");
    }

    Customer require(String header, String... roles) {
        UUID token = token(header);
        Customer account = db.query("""
            SELECT c.id,c.email,c.role FROM customer_session s JOIN customer c ON c.id=s.customer_id
            WHERE s.token=? AND s.expires_at>now()
            """, (row, n) -> new Customer(row.getLong(1), row.getString(2), row.getString(3)), token)
            .stream().findFirst().orElseThrow(() -> new ApiFailure(401, "Войдите в аккаунт"));
        if (roles.length > 0 && !java.util.List.of(roles).contains(account.role())) {
            throw new ApiFailure(403, "Недостаточно прав");
        }
        return account;
    }

    long requireCustomer(String header) {
        return require(header, "CUSTOMER").id();
    }

    void logout(String header) {
        db.update("DELETE FROM customer_session WHERE token=?", token(header));
    }

    private UUID token(String header) {
        if (header != null && header.startsWith("Bearer ") && header.length() == 43) {
            try {
                return UUID.fromString(header.substring(7));
            } catch (IllegalArgumentException ignored) {
                // Invalid input is handled consistently with an expired session.
            }
        }
        throw new ApiFailure(401, "Войдите в аккаунт");
    }

    private void validatePassword(Credentials input) {
        if (input.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ApiFailure(400, "Пароль должен занимать не более 72 байт UTF-8");
        }
    }
}
