package by.restauranthub;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class Checkout {
    record Selection(@Min(1) long menuItemId, @Min(1) @Max(99) int quantity) {}
    record CartInput(@Min(1) long restaurantId, @NotNull @Size(max = 50) List<@NotNull @Valid Selection> items) {}
    record Cart(long id, long restaurantId, List<Selection> items, BigDecimal total) {}
    record Order(long id, String status, BigDecimal total, long restaurantId) {}
    record Payment(long id, String status, BigDecimal amount, String paymentUrl) {}
    record Cancellation(long id, String status, String refundStatus) {}
    private record Line(long dishId, int quantity, BigDecimal price, boolean available) {}
    private record CartHead(long id, long restaurantId) {}

    private final JdbcTemplate db;
    private final Catalog catalog;

    Checkout(JdbcTemplate db, Catalog catalog) {
        this.db = db;
        this.catalog = catalog;
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    Cart cart(long customerId) {
        CartHead head = cartHead(customerId);
        List<Selection> selected = db.query("""
            SELECT menu_item_id,quantity FROM cart_item WHERE cart_id=? ORDER BY menu_item_id
            """, (row, n) -> new Selection(row.getLong(1), row.getInt(2)), head.id());
        return new Cart(head.id(), head.restaurantId(), selected, total(lines(head.id())));
    }

    @Transactional
    Cart replaceCart(long customerId, CartInput input) {
        lockCustomer(customerId);
        catalog.requireRestaurant(input.restaurantId());
        Set<Long> unique = new HashSet<>();
        for (Selection item : input.items()) {
            if (!unique.add(item.menuItemId())) {
                throw new ApiFailure(400, "Позиции корзины не должны повторяться");
            }
            var dish = catalog.detail(item.menuItemId());
            if (!dish.available() || dish.restaurantId() != input.restaurantId()) {
                throw new ApiFailure(409, "Все позиции должны быть доступны в выбранном ресторане");
            }
        }
        CartHead head = cartHead(customerId);
        db.update("UPDATE cart SET restaurant_id=? WHERE id=?", input.restaurantId(), head.id());
        db.update("DELETE FROM cart_item WHERE cart_id=?", head.id());
        for (Selection item : input.items()) {
            db.update("INSERT INTO cart_item(cart_id,menu_item_id,quantity) VALUES (?,?,?)",
                    head.id(), item.menuItemId(), item.quantity());
        }
        return cart(customerId);
    }

    @Transactional
    Order order(long customerId, long cartId, String requestKey) {
        lockCustomer(customerId);
        CartHead cart = cartHead(customerId);
        if (cart.id() != cartId) {
            throw new ApiFailure(404, "Корзина не найдена");
        }
        var previous = db.queryForList("SELECT id FROM orders WHERE customer_id=? AND request_key=?",
                Long.class, customerId, requestKey);
        if (!previous.isEmpty()) {
            return detail(customerId, previous.getFirst());
        }
        catalog.requireRestaurant(cart.restaurantId());
        List<Line> lines = lines(cartId);
        if (lines.isEmpty() || lines.stream().anyMatch(line -> !line.available())) {
            throw new ApiFailure(409, "Корзина пуста или позиция недоступна");
        }
        Long id = db.queryForObject("""
            INSERT INTO orders(customer_id,restaurant_id,status,total,request_key)
            VALUES (?,?,'PENDING_PAYMENT',?,?) RETURNING id
            """, Long.class, customerId, cart.restaurantId(), total(lines), requestKey);
        for (Line line : lines) {
            db.update("""
                INSERT INTO order_item(order_id,dish_id,quantity,unit_price) VALUES (?,?,?,?)
                """, id, line.dishId(), line.quantity(), line.price());
        }
        db.update("DELETE FROM cart_item WHERE cart_id=?", cartId);
        return detail(customerId, id);
    }

    List<Order> orders(long customerId) {
        return db.query("""
            SELECT id,status,total,restaurant_id FROM orders WHERE customer_id=? ORDER BY id DESC
            """, (row, n) -> new Order(row.getLong(1), row.getString(2), row.getBigDecimal(3), row.getLong(4)),
            customerId);
    }

    Order detail(long customerId, long id) {
        return db.query("""
            SELECT id,status,total,restaurant_id FROM orders WHERE customer_id=? AND id=?
            """, (row, n) -> new Order(row.getLong(1), row.getString(2), row.getBigDecimal(3), row.getLong(4)),
            customerId, id).stream().findFirst().orElseThrow(() -> new ApiFailure(404, "Заказ не найден"));
    }

    @Transactional
    Payment pay(long customerId, long orderId, String method) {
        if (!"DEMO".equals(method)) {
            throw new ApiFailure(400, "Поддерживается только учебный способ DEMO");
        }
        lockCustomer(customerId);
        Order order = lockOrder(customerId, orderId);
        if (!"PENDING_PAYMENT".equals(order.status())) {
            throw new ApiFailure(409, "Этот заказ нельзя оплатить");
        }
        Long id = db.queryForObject("""
            INSERT INTO payment(order_id,amount,status,provider_ref) VALUES (?,?,'SUCCESS',?) RETURNING id
            """, Long.class, orderId, order.total(), "demo-" + orderId);
        db.update("UPDATE orders SET status='PAID' WHERE id=?", orderId);
        return new Payment(id, "SUCCESS", order.total(), "/api/v1/orders/" + orderId);
    }

    @Transactional
    Cancellation cancel(long customerId, long orderId, String reason, boolean unpaidOnly) {
        lockCustomer(customerId);
        Order order = lockOrder(customerId, orderId);
        if (!Set.of("PENDING_PAYMENT", "PAID").contains(order.status())
                || (unpaidOnly && !"PENDING_PAYMENT".equals(order.status()))) {
            throw new ApiFailure(409, "Этот заказ нельзя отменить");
        }
        String refundStatus = "NOT_REQUIRED";
        if ("PAID".equals(order.status())) {
            db.update("""
                INSERT INTO refund(payment_id,amount,status)
                SELECT id,amount,'SUCCESS' FROM payment WHERE order_id=? AND status='SUCCESS'
                """, orderId);
            db.update("UPDATE payment SET status='REFUNDED' WHERE order_id=?", orderId);
            refundStatus = "SUCCESS";
        }
        db.update("UPDATE orders SET status='CANCELLED',cancel_reason=? WHERE id=?", reason.strip(), orderId);
        return new Cancellation(orderId, "CANCELLED", refundStatus);
    }

    private Order lockOrder(long customerId, long orderId) {
        return db.query("""
            SELECT id,status,total,restaurant_id FROM orders WHERE customer_id=? AND id=? FOR UPDATE
            """, (row, n) -> new Order(row.getLong(1), row.getString(2), row.getBigDecimal(3), row.getLong(4)),
            customerId, orderId).stream().findFirst().orElseThrow(() -> new ApiFailure(404, "Заказ не найден"));
    }

    private CartHead cartHead(long customerId) {
        return db.queryForObject("SELECT id,restaurant_id FROM cart WHERE customer_id=?",
                (row, n) -> new CartHead(row.getLong(1), row.getLong(2)), customerId);
    }

    private void lockCustomer(long customerId) {
        db.queryForObject("SELECT id FROM customer WHERE id=? FOR UPDATE", Long.class, customerId);
    }

    private List<Line> lines(long cartId) {
        return db.query("""
            SELECT m.dish_id,i.quantity,m.price,m.available AND NOT m.archived AND m.restaurant_id = c.restaurant_id
            FROM cart_item i JOIN cart c ON c.id=i.cart_id JOIN menu_item m ON m.id=i.menu_item_id
            WHERE i.cart_id=?
            """, (row, n) -> new Line(row.getLong(1), row.getInt(2), row.getBigDecimal(3), row.getBoolean(4)), cartId);
    }

    private BigDecimal total(List<Line> lines) {
        return lines.stream().map(line -> line.price().multiply(BigDecimal.valueOf(line.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
