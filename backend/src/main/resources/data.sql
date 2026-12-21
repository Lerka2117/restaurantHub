INSERT INTO restaurant (id, name, address, hours, published) VALUES
  (1, 'Центральный', 'Минск, проспект Независимости, 18', '11:00–22:00', true),
  (2, 'Терраса', 'Минск, улица Зыбицкая, 6', '12:00–23:00', true)
ON CONFLICT DO NOTHING;
INSERT INTO category (id, name) VALUES (1, 'Салаты'), (2, 'Основные'), (3, 'Десерты')
ON CONFLICT DO NOTHING;
INSERT INTO dish (id, category_id, name, ingredients) VALUES
  (1, 1, 'Салат с авокадо', 'Авокадо, руккола, томаты, лимон'),
  (2, 2, 'Паста с томатами', 'Паста, томаты, базилик, пармезан'),
  (3, 2, 'Бургер RestaurantHub', 'Булочка, говядина, салат, соус'),
  (4, 3, 'Чизкейк ванильный', 'Сливочный сыр, ваниль, печенье'),
  (5, 2, 'Крем-суп из тыквы', 'Тыква, сливки, гренки'),
  (6, 1, 'Боул с киноа', 'Киноа, овощи, зелень'),
  (7, 3, 'Панна-котта', 'Сливки, малина, ваниль'),
  (8, 2, 'Пицца Маргарита', 'Моцарелла, томаты, базилик')
ON CONFLICT DO NOTHING;
INSERT INTO menu_item (id, restaurant_id, dish_id, price, available) VALUES
 (1,1,1,14.50,true), (2,2,2,19.00,true), (3,1,3,22.00,true), (4,2,4,9.50,true),
 (5,1,5,12.00,true), (6,2,6,17.00,true), (7,1,7,8.00,true), (8,2,8,21.00,true)
ON CONFLICT DO NOTHING;
SELECT setval(pg_get_serial_sequence('restaurant','id'), greatest(2, (SELECT max(id) FROM restaurant)));
SELECT setval(pg_get_serial_sequence('category','id'), greatest(3, (SELECT max(id) FROM category)));
SELECT setval(pg_get_serial_sequence('dish','id'), greatest(8, (SELECT max(id) FROM dish)));
SELECT setval(pg_get_serial_sequence('menu_item','id'), greatest(8, (SELECT max(id) FROM menu_item)));
