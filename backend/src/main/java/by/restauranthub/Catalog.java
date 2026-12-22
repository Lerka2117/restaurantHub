package by.restauranthub;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;

@Service
class Catalog {
    record Restaurant(long id, String name, String address, String hours) {}
    record Dish(long id, long restaurantId, long categoryId, String category, String name,
                String ingredients, BigDecimal price, boolean available) {}

    private static final String MENU = """
        SELECT m.id, m.restaurant_id, d.category_id, c.name AS category, d.name,
               d.ingredients, m.price, m.available
        FROM menu_item m JOIN dish d ON d.id = m.dish_id
        JOIN category c ON c.id = d.category_id
        JOIN restaurant r ON r.id = m.restaurant_id
        WHERE r.published AND NOT m.archived
        """;
    private static final RowMapper<Dish> DISH = (row, n) -> new Dish(row.getLong("id"),
        row.getLong("restaurant_id"), row.getLong("category_id"), row.getString("category"),
        row.getString("name"), row.getString("ingredients"), row.getBigDecimal("price"),
        row.getBoolean("available"));

    private final JdbcTemplate db;

    Catalog(JdbcTemplate db) {
        this.db = db;
    }

    List<Restaurant> restaurants() {
        return db.query("SELECT id,name,address,hours FROM restaurant WHERE published ORDER BY id",
                (row, n) -> new Restaurant(row.getLong(1), row.getString(2), row.getString(3), row.getString(4)));
    }

    void requireRestaurant(long id) {
        if (!Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM restaurant WHERE id=? AND published)", Boolean.class, id))) {
            throw new ApiFailure(404, "Ресторан не найден");
        }
    }

    List<Dish> list(long restaurantId, String search, Long categoryId, BigDecimal maxPrice) {
        return list(restaurantId, search, categoryId, maxPrice, null, null, null);
    }

    List<Dish> list(long restaurantId, String search, Long categoryId, BigDecimal maxPrice,
                    Integer page, Integer size, String sort) {
        if ((page != null && page < 1) || (size != null && (size < 1 || size > 100))) {
            throw new ApiFailure(422, "Страница начинается с 1, размер от 1 до 100");
        }
        String order = switch (sort == null ? "default" : sort) {
            case "default" -> "m.id";
            case "price-asc" -> "m.price ASC, m.id";
            case "price-desc" -> "m.price DESC, m.id";
            default -> throw new ApiFailure(400, "Неизвестный порядок сортировки");
        };
        if ((search != null && search.length() > 150) || (categoryId != null && categoryId < 1)
                || (maxPrice != null && maxPrice.signum() < 0)) {
            throw new ApiFailure(400, "Недопустимый фильтр меню");
        }
        requireRestaurant(restaurantId);
        StringBuilder sql = new StringBuilder(MENU).append(" AND m.restaurant_id=?");
        List<Object> params = new ArrayList<>();
        params.add(restaurantId);
        if (search != null && !search.isBlank()) {
            sql.append(" AND strpos(lower(d.name),?) > 0");
            params.add(search.strip().toLowerCase(Locale.ROOT));
        }
        if (categoryId != null) {
            sql.append(" AND d.category_id=?");
            params.add(categoryId);
        }
        if (maxPrice != null) {
            sql.append(" AND m.price <= ?");
            params.add(maxPrice);
        }
        sql.append(" ORDER BY ").append(order);
        if (page != null || size != null) {
            int limit = size == null ? 20 : size;
            sql.append(" LIMIT ? OFFSET ?");
            params.add(limit);
            params.add(((long) (page == null ? 1 : page) - 1) * limit);
        }
        return db.query(sql.toString(), DISH, params.toArray());
    }

    Dish detail(long id) {
        return db.query(MENU + " AND m.id=?", DISH, id).stream().findFirst()
                .orElseThrow(() -> new ApiFailure(404, "Блюдо не найдено"));
    }
}
