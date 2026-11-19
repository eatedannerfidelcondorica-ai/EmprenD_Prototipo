"""Prueba de rendimiento con Locust.
    locust -f tests/rendimiento/locustfile.py --headless -u 20 -r 5 -t 60s --host http://127.0.0.1:8000 --csv docs/rendimiento
"""
from locust import HttpUser, between, task


class Emprendedor(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        r = self.client.post("/api/v1/auth/token/", json={"email": "rosa@emprend.bo", "password": "Demo2026!"}, name="login")
        self.client.headers["Authorization"] = "Bearer " + r.json()["access"]

    @task(4)
    def panel(self):
        self.client.get("/api/v1/analitica/panel/", name="panel")

    @task(3)
    def productos(self):
        self.client.get("/api/v1/productos/", name="productos")

    @task(2)
    def predicciones(self):
        self.client.get("/api/v1/predicciones/", name="predicciones")

    @task(2)
    def ventas(self):
        self.client.get("/api/v1/ventas/?page_size=20", name="ventas")
