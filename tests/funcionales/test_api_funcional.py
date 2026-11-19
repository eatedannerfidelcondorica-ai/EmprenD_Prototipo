"""Pruebas funcionales de la API sobre el servidor en ejecución (PostgreSQL con datos de demostración).

Ejecutar con el servidor encendido:
    EMPREND_URL=http://127.0.0.1:8000 python -m pytest tests/funcionales -v -p no:django
"""
import os
from datetime import date, datetime, timedelta

import pytest
import requests

URL = os.environ.get("EMPREND_URL", "http://127.0.0.1:8000") + "/api/v1"


@pytest.fixture(scope="module")
def api():
    r = requests.post(URL + "/auth/token/", json={"email": "rosa@emprend.bo", "password": "Demo2026!"}, timeout=20)
    assert r.status_code == 200
    s = requests.Session()
    s.headers["Authorization"] = "Bearer " + r.json()["access"]
    return s


def lista(r):
    d = r.json()
    return d["results"] if isinstance(d, dict) and "results" in d else d


def test_CP08_filtrar_ventas_por_semana(api):
    desde, hasta = date(2026, 11, 9), date(2026, 11, 15)
    r = api.get(URL + "/ventas/", params={"desde": desde.isoformat(), "hasta": hasta.isoformat(), "page_size": 500}, timeout=30)
    assert r.status_code == 200
    ventas = lista(r)
    assert len(ventas) > 0
    for v in ventas:
        f = datetime.fromisoformat(v["fecha_hora"]).date()
        assert desde <= f <= hasta + timedelta(days=1)


def test_CP10_prediccion_producto_con_historial(api):
    prods = lista(api.get(URL + "/productos/", params={"page_size": 100}, timeout=30))
    p = next(x for x in prods if x.get("prediccion"))
    r = api.get(URL + f"/predicciones/producto/{p['id']}/", timeout=30)
    d = r.json()
    assert r.status_code == 200 and d["prediccion"] is not None
    pr = d["prediccion"]
    assert pr["limite_inferior"] <= pr["cantidad"] <= pr["limite_superior"]
    assert d["modelo"]["wape"] > 0


def test_CP11_prediccion_producto_nuevo(api):
    r = api.post(URL + "/productos/", json={"nombre": "Producto nuevo sin historial", "precio_venta": "30.00", "stock_inicial": 5}, timeout=30)
    assert r.status_code == 201
    d = api.get(URL + f"/predicciones/producto/{r.json()['id']}/", timeout=30).json()
    assert d["prediccion"] is None              # la interfaz muestra «historial insuficiente»
    assert d["minimo_semanas"] >= 4
    api.delete(URL + f"/productos/{r.json()['id']}/", timeout=30)
