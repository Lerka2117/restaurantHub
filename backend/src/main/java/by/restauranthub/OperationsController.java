package by.restauranthub;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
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
class OperationsController {
    private static final String AUTH = "Authorization";
    private static final Map<String,String> NEXT = Map.of(
        "PAID","ACCEPTED", "ACCEPTED","COOKING", "COOKING","READY", "READY","COMPLETED");
    record NewRestaurant(@NotBlank @Size(max=150) String name, @NotBlank @Size(max=500) String address,
                         @NotBlank @Size(max=250) String hours) {}
    record Publish(@NotNull Boolean published) {}
    record NewDish(@NotBlank @Size(max=150) String name, @Min(1) long categoryId, @Min(1) long restaurantId,
                   @NotBlank @Size(max=1000) String ingredients,
                   @NotNull @DecimalMin("0.01") @Digits(integer=10,fraction=2) BigDecimal price) {}
    record EditDish(@NotNull @DecimalMin("0.01") @Digits(integer=10,fraction=2) BigDecimal price,
                    @NotNull Boolean available) {}
    record Status(@NotBlank @Size(max=24) String status) {}
    record Callback(@NotBlank @Size(max=100) String providerRef, @Min(1) long orderId,
                    @NotBlank @Size(max=24) String status, @NotNull @DecimalMin("0.01") BigDecimal amount) {}
    record Revenue(long restaurantId, BigDecimal revenue, long completedOrders, BigDecimal averageCheck) {}

    private final Accounts accounts;
    private final JdbcTemplate db;
    private final String callbackToken;

    OperationsController(Accounts accounts, JdbcTemplate db,
                         @Value("${PAYMENT_CALLBACK_TOKEN:}") String callbackToken) {
        this.accounts = accounts;
        this.db = db;
        this.callbackToken = callbackToken;
    }

    @PostMapping("/admin/restaurants")
    @ResponseStatus(HttpStatus.CREATED)
    Catalog.Restaurant newRestaurant(@RequestHeader(value=AUTH,required=false) String token,
                                     @Valid @RequestBody NewRestaurant input) {
        accounts.require(token, "ADMIN");
        Long id = db.queryForObject("""
            INSERT INTO restaurant(name,address,hours) VALUES (?,?,?) RETURNING id
            """, Long.class, input.name().strip(), input.address().strip(), input.hours().strip());
        return new Catalog.Restaurant(id, input.name().strip(), input.address().strip(), input.hours().strip());
    }

    @PatchMapping("/admin/restaurants/{id}")
    Map<String,Object> publish(@RequestHeader(value=AUTH,required=false) String token,
                               @PathVariable long id, @Valid @RequestBody Publish input) {
        accounts.require(token, "ADMIN");
        found(db.update("UPDATE restaurant SET published=? WHERE id=?",input.published(),id));
        return Map.of("id",id,"published",input.published());
    }

    @Transactional
    @PostMapping("/admin/menu")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,Object> newDish(@RequestHeader(value=AUTH,required=false) String token,
                               @Valid @RequestBody NewDish input) {
        accounts.require(token, "ADMIN");
        exists("SELECT EXISTS(SELECT 1 FROM restaurant WHERE id=?)",input.restaurantId());
        exists("SELECT EXISTS(SELECT 1 FROM category WHERE id=?)",input.categoryId());
        Long dishId = db.queryForObject("""
            INSERT INTO dish(category_id,name,ingredients) VALUES (?,?,?) RETURNING id
            """, Long.class,input.categoryId(),input.name().strip(),input.ingredients().strip());
        Long id = db.queryForObject("""
            INSERT INTO menu_item(restaurant_id,dish_id,price) VALUES (?,?,?) RETURNING id
            """, Long.class,input.restaurantId(),dishId,input.price());
        return Map.of("id",id,"name",input.name().strip(),"categoryId",input.categoryId(),
            "restaurantId",input.restaurantId(),"ingredients",input.ingredients().strip(),"price",input.price());
    }

    @PutMapping("/admin/menu/{id}")
    Map<String,Object> editDish(@RequestHeader(value=AUTH,required=false) String token,
                                @PathVariable long id, @Valid @RequestBody EditDish input) {
        accounts.require(token, "ADMIN");
        found(db.update("UPDATE menu_item SET price=?,available=? WHERE id=? AND NOT archived",input.price(),input.available(),id));
        return Map.of("id",id,"price",input.price(),"available",input.available());
    }

    record ManagedDish(long id, String name, java.math.BigDecimal price) {}

    @GetMapping("/admin/menu")
    List<ManagedDish> managedMenu(@RequestHeader(value=AUTH,required=false) String token) {
        accounts.require(token, "ADMIN");
        return db.query("""
            SELECT m.id,d.name,m.price FROM menu_item m JOIN dish d ON d.id=m.dish_id
            WHERE NOT m.archived ORDER BY m.id DESC
            """, (row,n)->new ManagedDish(row.getLong(1),row.getString(2),row.getBigDecimal(3)));
    }

    @DeleteMapping("/admin/menu/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void archiveDish(@RequestHeader(value=AUTH,required=false) String token, @PathVariable long id) {
        accounts.require(token, "ADMIN");
        found(db.update("UPDATE menu_item SET archived=true, available=false WHERE id=?", id));
    }

    @GetMapping("/staff/orders")
    List<Checkout.Order> queue(@RequestHeader(value=AUTH,required=false) String token) {
        return db.query("""
            SELECT id,status,total,restaurant_id FROM orders
            WHERE restaurant_id=? AND status IN ('PAID','ACCEPTED','COOKING','READY') ORDER BY id
            """, (r,n)->new Checkout.Order(r.getLong(1),r.getString(2),r.getBigDecimal(3),r.getLong(4)),
            employeeRestaurant(token));
    }

    @PatchMapping("/orders/{id}/status")
    Map<String,Object> advance(@RequestHeader(value=AUTH,required=false) String token,
                               @PathVariable long id, @Valid @RequestBody Status input) {
        long restaurant=employeeRestaurant(token);
        String current=db.queryForList("SELECT status FROM orders WHERE id=? AND restaurant_id=?",
            String.class,id,restaurant).stream().findFirst().orElseThrow(()->new ApiFailure(404,"Заказ не найден"));
        if (!input.status().equals(NEXT.get(current)) || db.update("""
            UPDATE orders SET status=? WHERE id=? AND restaurant_id=? AND status=?
            """,input.status(),id,restaurant,current)!=1) {
            throw new ApiFailure(409,"Неподдерживаемый переход состояния");
        }
        return Map.of("id",id,"status",input.status());
    }

    @GetMapping("/reports/restaurants")
    List<Revenue> report(@RequestHeader(value=AUTH,required=false) String token,
                        @RequestParam LocalDate from, @RequestParam LocalDate to) {
        accounts.require(token,"ADMIN","MANAGER");
        if (to.isBefore(from) || to.isAfter(from.plusYears(1))) {
            throw new ApiFailure(400,"Укажите период до одного года");
        }
        return db.query("""
            SELECT r.id,coalesce(sum(o.total),0),count(o.id),coalesce(round(avg(o.total),2),0)
            FROM restaurant r LEFT JOIN orders o ON o.restaurant_id=r.id AND o.status='COMPLETED'
              AND (o.created_at AT TIME ZONE 'Europe/Minsk')::date BETWEEN ? AND ?
            GROUP BY r.id ORDER BY r.id
            """, (r,n)->new Revenue(r.getLong(1),r.getBigDecimal(2),r.getLong(3),r.getBigDecimal(4)),from,to);
    }

    @PostMapping("/payments/callback")
    Map<String,Boolean> callback(@RequestHeader(value="X-Payment-Token",required=false) String token,
                                 @Valid @RequestBody Callback input) {
        if (callbackToken.isBlank() || token == null || !MessageDigest.isEqual(
            callbackToken.getBytes(StandardCharsets.UTF_8),token.getBytes(StandardCharsets.UTF_8))) {
            throw new ApiFailure(401,"Подтверждение платежа недоступно");
        }
        if (!"SUCCESS".equals(input.status()) || !Boolean.TRUE.equals(db.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM payment WHERE order_id=? AND provider_ref=? AND amount=? AND status='SUCCESS')
            """,Boolean.class,input.orderId(),input.providerRef(),input.amount()))) {
            throw new ApiFailure(409,"Учебный платёж не совпал с записью");
        }
        return Map.of("received",true);
    }

    private long employeeRestaurant(String token) {
        long id=accounts.require(token,"EMPLOYEE").id();
        return db.queryForList("SELECT restaurant_id FROM employee WHERE id=?",Long.class,id)
            .stream().findFirst().orElseThrow(()->new ApiFailure(403,"Ресторан не назначен"));
    }

    private void exists(String query,long id) {
        if (!Boolean.TRUE.equals(db.queryForObject(query,Boolean.class,id))) found(0);
    }

    private void found(int changed) {
        if (changed!=1) throw new ApiFailure(404,"Запись не найдена");
    }
}
