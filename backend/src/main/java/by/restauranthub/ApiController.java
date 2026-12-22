package by.restauranthub;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class ApiController {
    record NewOrder(@Min(1) long cartId) {}
    record Pay(@NotBlank @Size(max = 20) String method) {}
    record Cancel(@NotBlank @Size(max = 250) String reason, Boolean unpaidOnly) {}

    private static final String AUTH = "Authorization";
    private final Accounts accounts;
    private final Catalog catalog;
    private final Checkout checkout;
    private final JdbcTemplate db;

    ApiController(Accounts accounts, Catalog catalog, Checkout checkout, JdbcTemplate db) {
        this.accounts = accounts;
        this.catalog = catalog;
        this.checkout = checkout;
        this.db = db;
    }

    @GetMapping("/health")
    Map<String, String> health() {
        db.queryForObject("SELECT 1", Integer.class);
        return Map.of("status", "UP");
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    Accounts.Customer register(@Valid @RequestBody Accounts.Credentials credentials) {
        return accounts.register(credentials);
    }

    @PostMapping("/auth/login")
    Map<String, String> login(@Valid @RequestBody Accounts.Credentials credentials) {
        return accounts.login(credentials);
    }

    @GetMapping("/auth/me")
    Accounts.Customer me(@RequestHeader(value = AUTH, required = false) String token) {
        return accounts.require(token);
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@RequestHeader(value = AUTH, required = false) String token) {
        accounts.logout(token);
    }

    @GetMapping("/restaurants")
    List<Catalog.Restaurant> restaurants() {
        return catalog.restaurants();
    }

    @GetMapping("/menu")
    List<Catalog.Dish> menu(@RequestParam long restaurantId, @RequestParam(required = false) String q,
                           @RequestParam(required = false) Long categoryId,
                           @RequestParam(required = false) BigDecimal maxPrice,
                           @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                           @RequestParam(required = false) String sort) {
        return catalog.list(restaurantId, q, categoryId, maxPrice, page, size, sort);
    }

    @GetMapping("/menu/{id}")
    Catalog.Dish dish(@PathVariable long id) {
        return catalog.detail(id);
    }

    @GetMapping("/cart")
    Checkout.Cart cart(@RequestHeader(value = AUTH, required = false) String token) {
        return checkout.cart(accounts.requireCustomer(token));
    }

    @PutMapping("/cart")
    Checkout.Cart replaceCart(@RequestHeader(value = AUTH, required = false) String token,
                              @Valid @RequestBody Checkout.CartInput input) {
        return checkout.replaceCart(accounts.requireCustomer(token), input);
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    Checkout.Order placeOrder(@RequestHeader(value = AUTH, required = false) String token,
                              @RequestHeader("Idempotency-Key") String key, @Valid @RequestBody NewOrder order) {
        long user = accounts.requireCustomer(token);
        if (key.isBlank() || key.length() > 100) {
            throw new ApiFailure(400, "Idempotency-Key должен содержать от 1 до 100 символов");
        }
        return checkout.order(user, order.cartId(), key);
    }

    @GetMapping("/orders")
    List<Checkout.Order> orders(@RequestHeader(value = AUTH, required = false) String token) {
        return checkout.orders(accounts.requireCustomer(token));
    }

    @GetMapping("/orders/{id}")
    Checkout.Order order(@RequestHeader(value = AUTH, required = false) String token, @PathVariable long id) {
        return checkout.detail(accounts.requireCustomer(token), id);
    }

    @PostMapping("/orders/{id}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    Checkout.Payment pay(@RequestHeader(value = AUTH, required = false) String token, @PathVariable long id,
                         @Valid @RequestBody Pay payment) {
        return checkout.pay(accounts.requireCustomer(token), id, payment.method());
    }

    @PostMapping("/orders/{id}/cancel")
    Checkout.Cancellation cancel(@RequestHeader(value = AUTH, required = false) String token,
                                 @PathVariable long id, @Valid @RequestBody Cancel cancellation) {
        return checkout.cancel(accounts.requireCustomer(token), id, cancellation.reason(), Boolean.TRUE.equals(cancellation.unpaidOnly()));
    }
}
