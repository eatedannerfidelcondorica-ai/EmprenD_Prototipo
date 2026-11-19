"""Configuración común de las pruebas de caja negra con Selenium WebDriver.

- Restaura la base de datos de demostración antes de cada ejecución (la suite es reproducible).
- Levanta el servidor de Django en http://127.0.0.1:8001 con esa copia de la base.
- Entrega un navegador Chrome controlado por Selenium (sin ventana si SELENIUM_HEADLESS=1, valor por defecto).
- Guarda las evidencias en docs/evidencias/.
"""
import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

RAIZ = Path(__file__).resolve().parents[2]
BACKEND = RAIZ / "src" / "backend"
BASE_ORIGINAL = Path(__file__).parent / "datos" / "emprend_base.sqlite3"
BASE_PRUEBA = Path(__file__).parent / "datos" / "emprend_selenium.sqlite3"
EVIDENCIAS = RAIZ / "docs" / "evidencias"
PUERTO = int(os.environ.get("SELENIUM_PUERTO", "8001"))
URL_BASE = f"http://127.0.0.1:{PUERTO}"

# Cuenta de demostración del emprendedor (datos ficticios de la base demo)
EMAIL_DEMO = "rosa@emprend.bo"
CLAVE_DEMO = "Demo2026!"


def _puerto_abierto(puerto):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", puerto)) == 0


@pytest.fixture(scope="session")
def servidor():
    """Restaura la base y levanta Django solo para la sesión de pruebas."""
    shutil.copyfile(BASE_ORIGINAL, BASE_PRUEBA)
    entorno = dict(os.environ, SQLITE_PATH=str(BASE_PRUEBA))
    proceso = subprocess.Popen(
        [sys.executable, "manage.py", "runserver", f"127.0.0.1:{PUERTO}", "--noreload"],
        cwd=BACKEND, env=entorno, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(60):
        if _puerto_abierto(PUERTO):
            break
        time.sleep(0.5)
    else:
        proceso.kill()
        pytest.exit("No se pudo iniciar el servidor de EmprenD para las pruebas.")
    yield URL_BASE
    proceso.terminate()
    proceso.wait(timeout=10)


def _servicio_chromedriver():
    """Usa chromedriver-py si está instalado; si no, deja que Selenium Manager busque el driver."""
    try:
        from chromedriver_py import binary_path
        return Service(binary_path)
    except ImportError:
        return Service()


@pytest.fixture
def driver(servidor):
    opciones = webdriver.ChromeOptions()
    if os.environ.get("SELENIUM_HEADLESS", "1") == "1":
        opciones.add_argument("--headless=new")
    opciones.add_argument("--no-sandbox")
    opciones.add_argument("--disable-dev-shm-usage")
    opciones.add_argument("--window-size=1366,800")
    opciones.add_argument("--lang=es-BO")
    if os.environ.get("CHROME_BIN"):
        opciones.binary_location = os.environ["CHROME_BIN"]
    nav = webdriver.Chrome(service=_servicio_chromedriver(), options=opciones)
    nav.implicitly_wait(0)
    yield nav
    nav.quit()


@pytest.fixture
def espera(driver):
    return WebDriverWait(driver, 10)


@pytest.fixture
def evidencia(driver):
    """evidencia("CP01") guarda docs/evidencias/evidencia_CP01.png"""
    EVIDENCIAS.mkdir(parents=True, exist_ok=True)

    def guardar(codigo):
        time.sleep(0.4)  # deja terminar la animación de los avisos
        ruta = EVIDENCIAS / f"evidencia_{codigo}.png"
        driver.save_screenshot(str(ruta))
        return ruta
    return guardar


def iniciar_sesion(driver, espera, email=EMAIL_DEMO, clave=CLAVE_DEMO):
    driver.get(URL_BASE + "/ingresar")
    espera.until(EC.visibility_of_element_located((By.ID, "email"))).send_keys(email)
    driver.find_element(By.NAME, "password").send_keys(clave)
    driver.find_element(By.ID, "btn-ingresar").click()


@pytest.fixture
def sesion(driver, espera):
    """Navegador con la sesión del emprendedor ya iniciada."""
    iniciar_sesion(driver, espera)
    espera.until(EC.url_contains("/panel"))
    return driver
