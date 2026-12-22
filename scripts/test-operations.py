"""Integration tests for employee workflows, administration and sessions.

Role fixtures are written to the isolated development database. The test runner
must explicitly provide RH_TEST_DSN and a matching test payment callback token.
"""
import os
import unittest
from datetime import datetime, timedelta, timezone
from importlib.machinery import SourceFileLoader

import psycopg

base = SourceFileLoader("test_api", os.path.join(os.path.dirname(__file__), "test-api.py")).load_module()
DSN = os.environ["RH_TEST_DSN"]


class Operations(base.API):
    def as_role(self, role, restaurant=None):
        credentials, _ = self.account()
        with psycopg.connect(DSN) as db:
            result = db.execute("UPDATE customer SET role=%s WHERE email=%s RETURNING id",
                                (role, credentials["email"]))
            user_id = result.fetchone()[0]
            if restaurant is not None:
                db.execute("INSERT INTO employee(id,restaurant_id) VALUES (%s,%s)", (user_id,restaurant))
        return self.request("POST","/auth/login",200,credentials)["accessToken"]

    def test_staff_and_management(self):
        _, buyer = self.account()
        employee = self.as_role("EMPLOYEE", 1)
        outsider = self.as_role("EMPLOYEE", 2)
        admin = self.as_role("ADMIN")
        item = self.filled_cart(buyer)
        order = self.request("POST","/orders",201,{"cartId":item["id"]},buyer,"operations")
        ident = order["id"]
        self.request("POST",f"/orders/{ident}/payments",201,{"method":"DEMO"},buyer)
        self.request("POST",f"/orders/{ident}/cancel",409,{"reason":"MCP","unpaidOnly":True},buyer)
        self.request("GET","/staff/orders",403,token=buyer)
        self.assertIn(ident,[o["id"] for o in self.request("GET","/staff/orders",200,token=employee)])
        self.assertNotIn(ident,[o["id"] for o in self.request("GET","/staff/orders",200,token=outsider)])
        path=f"/orders/{ident}/status"
        self.request("PATCH",path,404,{"status":"ACCEPTED"},outsider)
        self.request("PATCH",path,409,{"status":"COMPLETED"},employee)
        for status in ("ACCEPTED","COOKING","READY","COMPLETED"):
            self.assertEqual(self.request("PATCH",path,200,{"status":status},employee)["status"],status)
        now=datetime.now(timezone.utc).date()
        report=self.request("GET",f"/reports/restaurants?from={now-timedelta(days=1)}&to={now+timedelta(days=1)}",200,token=admin)
        self.assertTrue(any(x["restaurantId"]==1 and x["completedOrders"]>=1 for x in report))
        name={"name":"Учебная площадка","address":"Минск, учебный адрес","hours":"10–22"}
        self.request("POST","/admin/restaurants",403,name,buyer)
        restaurant=self.request("POST","/admin/restaurants",201,name,admin)["id"]
        try:
            self.request("GET",f"/menu?restaurantId={restaurant}",404)
            self.request("PATCH",f"/admin/restaurants/{restaurant}",200,{"published":True},admin)
            dish=self.request("POST","/admin/menu",201,{"name":"Учебный десерт","categoryId":3,
                "restaurantId":restaurant,"ingredients":"Шоколад","price":3.50},admin)
            self.request("PUT",f"/admin/menu/{dish['id']}",200,{"price":4.00,"available":False},admin)
            self.assertFalse(self.request("GET",f"/menu/{dish['id']}",200)["available"])
        finally:
            self.request("PATCH",f"/admin/restaurants/{restaurant}",200,{"published":False},admin)
        self.request("POST","/payments/callback",401,{"providerRef":f"demo-{ident}","orderId":ident,
            "status":"SUCCESS","amount":29})

    def test_session_profile_and_logout(self):
        # The token must have an expiry in PostgreSQL.
        credentials, token = self.account()
        profile=self.request("GET","/auth/me",200,token=token)
        self.assertEqual(profile["email"],credentials["email"])
        with psycopg.connect(DSN) as db:
            self.assertTrue(db.execute("SELECT expires_at>now() FROM customer_session WHERE token=%s",(token,)).fetchone()[0])
        from urllib.request import Request, urlopen
        request=Request(base.BASE+"/auth/logout",method="POST",headers={"Authorization":"Bearer "+token})
        with urlopen(request,timeout=10) as result:
            self.assertEqual(result.status,204)
        self.request("GET","/auth/me",401,token=token)


if __name__ == "__main__":
    suite=unittest.TestSuite(Operations(name) for name in ("test_staff_and_management","test_session_profile_and_logout"))
    raise SystemExit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
