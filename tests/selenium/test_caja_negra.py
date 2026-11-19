"""Pruebas de caja negra automatizadas con Selenium WebDriver (EmprenD).

Diseño por particiones de equivalencia (clases válidas / inválidas) y valores límite.
Cada caso sigue el mismo esquema:
    1) abrir la aplicación  2) localizar elementos (id, name, xpath, css)
    3) ingresar datos       4) ejecutar la acción
    5) validar con assert   6) guardar la evidencia (docs/evidencias/evidencia_CPxx.png)

Ejecutar desde la raíz del proyecto:
    python -m pytest tests/selenium -v --html=docs/reporte_selenium.html --self-contained-html
"""
import time

import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC

from conftest import URL_BASE, iniciar_sesion

pytestmark = pytest.mark.caja_negra


def aviso(espera, texto):
    """Espera un aviso emergente (toast) que contenga el texto indicado y lo devuelve."""
    xpath = f"//*[@data-sonner-toast and contains(normalize-space(.), '{texto}')]"
    return espera.until(EC.visibility_of_element_located((By.XPATH, xpath)))


def escribir(elemento, texto):
    """Reemplaza el contenido de un campo controlado por React.

    Se selecciona todo y se escribe encima. No se borra primero: el campo de cantidad
    de la venta nunca queda vacío (vuelve a 1) y el texto terminaría como "12" en vez de "2".
    """
    elemento.send_keys(Keys.CONTROL, "a")
    elemento.send_keys(texto)


# ================================================================== Autenticación
class TestInicioSesion:

    def test_CP01_login_credenciales_validas(self, driver, espera, evidencia):
        """Clase válida: correo registrado + contraseña correcta -> entra al panel."""
        iniciar_sesion(driver, espera, "rosa@emprend.bo", "Demo2026!")
        espera.until(EC.url_contains("/panel"))
        assert "/panel" in driver.current_url
        evidencia("CP01")

    def test_CP02_login_contrasena_incorrecta(self, driver, espera, evidencia):
        """Clase inválida: contraseña errónea -> mensaje de error y sigue en /ingresar."""
        iniciar_sesion(driver, espera, "rosa@emprend.bo", "Clave_Mala1")
        msg = espera.until(EC.visibility_of_element_located((By.ID, "msg-error")))
        assert "Correo o contraseña incorrectos" in msg.text
        assert "/ingresar" in driver.current_url
        evidencia("CP02")

    def test_CP03_login_campos_vacios(self, driver, espera, evidencia):
        """Clase inválida: campos vacíos -> el formulario no se envía (validación HTML5)."""
        driver.get(URL_BASE + "/ingresar")
        boton = espera.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "button#btn-ingresar[type='submit']")))
        boton.click()
        correo = driver.find_element(By.ID, "email")
        mensaje = correo.get_attribute("validationMessage")
        assert mensaje != ""                                  # el navegador avisa que el campo es obligatorio
        assert driver.execute_script("return arguments[0].validity.valueMissing", correo)
        assert "/ingresar" in driver.current_url
        evidencia("CP03")

    def test_CP04_login_correo_formato_invalido(self, driver, espera, evidencia):
        """Clase inválida: correo sin dominio ("rosa@") -> el navegador rechaza el formato."""
        driver.get(URL_BASE + "/ingresar")
        espera.until(EC.visibility_of_element_located((By.NAME, "email"))).send_keys("rosa@")
        driver.find_element(By.NAME, "password").send_keys("Demo2026!")
        driver.find_element(By.XPATH, "//button[@type='submit' and contains(., 'Ingresar')]").click()
        correo = driver.find_element(By.NAME, "email")
        assert driver.execute_script("return arguments[0].validity.typeMismatch || arguments[0].validity.badInput", correo) \
            or correo.get_attribute("validationMessage") != ""
        assert "/ingresar" in driver.current_url
        evidencia("CP04")

    def test_CP05_bloqueo_al_quinto_intento(self, driver, espera, evidencia):
        """Valor límite: 4 intentos fallidos avisan "le queda 1"; el 5.º bloquea la cuenta 15 min."""
        correo = "limite@emprend.bo"
        for intento in range(1, 6):
            iniciar_sesion(driver, espera, correo, f"Erronea{intento}!")
            msg = espera.until(EC.visibility_of_element_located((By.ID, "msg-error")))
            espera.until(lambda d: msg.text.strip() != "")
            if intento == 4:
                assert "Le quedan 1 intento" in msg.text
        assert "bloqueada temporalmente" in msg.text
        evidencia("CP05")

    def test_CP06_ruta_protegida_sin_sesion(self, driver, espera, evidencia):
        """Clase inválida: abrir /panel/productos sin sesión -> redirige a /ingresar."""
        driver.get(URL_BASE + "/panel/productos")
        espera.until(EC.url_contains("/ingresar"))
        assert driver.find_element(By.ID, "email").is_displayed()
        evidencia("CP06")


# ================================================================== Productos (inventario)
class TestProductos:

    def abrir_formulario(self, driver, espera):
        driver.get(URL_BASE + "/panel/productos")
        espera.until(EC.element_to_be_clickable((By.ID, "btn-nuevo-producto"))).click()
        return espera.until(EC.visibility_of_element_located((By.ID, "prod-nombre")))

    def test_CP07_crear_producto_valido(self, sesion, espera, evidencia):
        """Clase válida: nombre + precio 15.50 + stock 10 -> "Producto creado." y aparece en la lista."""
        driver = sesion
        self.abrir_formulario(driver, espera).send_keys("Taza de cerámica Selenium")
        escribir(driver.find_element(By.ID, "prod-precio"), "15.50")
        escribir(driver.find_element(By.NAME, "stock_inicial"), "10")
        driver.find_element(By.ID, "btn-guardar-producto").click()
        assert aviso(espera, "Producto creado")
        escribir(driver.find_element(By.ID, "buscar-producto"), "Taza de cerámica Selenium")
        fila = espera.until(EC.visibility_of_element_located(
            (By.XPATH, "//table//p[normalize-space(.)='Taza de cerámica Selenium']")))
        assert fila.is_displayed()
        evidencia("CP07")

    def test_CP08_precio_negativo(self, sesion, espera, evidencia):
        """Clase inválida: precio -5 -> el servidor rechaza con mensaje claro."""
        driver = sesion
        self.abrir_formulario(driver, espera).send_keys("Producto precio negativo")
        escribir(driver.find_element(By.ID, "prod-precio"), "-5")
        driver.find_element(By.ID, "btn-guardar-producto").click()
        assert aviso(espera, "El precio no puede ser negativo")
        evidencia("CP08")

    def test_CP09_precio_cero_valor_limite(self, sesion, espera, evidencia):
        """Valor límite: precio 0 Bs no es un precio de venta válido -> debe rechazarse."""
        driver = sesion
        self.abrir_formulario(driver, espera).send_keys("Producto precio cero")
        escribir(driver.find_element(By.ID, "prod-precio"), "0")
        driver.find_element(By.ID, "btn-guardar-producto").click()
        try:
            assert aviso(espera, "El precio debe ser mayor a cero")
        finally:
            evidencia("CP09")

    def test_CP10_nombre_vacio(self, sesion, espera, evidencia):
        """Clase inválida: sin nombre -> el botón Guardar permanece deshabilitado."""
        driver = sesion
        self.abrir_formulario(driver, espera)
        escribir(driver.find_element(By.ID, "prod-precio"), "20")
        assert not driver.find_element(By.ID, "btn-guardar-producto").is_enabled()
        evidencia("CP10")


# ================================================================== Ventas
class TestVentas:

    def abrir_venta(self, driver, espera):
        driver.get(URL_BASE + "/panel/vender")
        return espera.until(EC.visibility_of_element_located((By.ID, "buscar-venta")))

    def agregar(self, driver, espera, nombre):
        escribir(driver.find_element(By.ID, "buscar-venta"), nombre)
        boton = espera.until(EC.element_to_be_clickable(
            (By.CSS_SELECTOR, f"button[data-nombre='{nombre}']")))
        boton.click()
        return boton.get_attribute("id").replace("prod-", "")

    def test_CP11_registrar_venta_valida(self, sesion, espera, evidencia):
        """Clase válida: 2 unidades de "Oso polar blanco 30 cm" (Bs 65) -> venta por Bs 130."""
        driver = sesion
        self.abrir_venta(driver, espera)
        pid = self.agregar(driver, espera, "Oso polar blanco 30 cm")
        escribir(driver.find_element(By.ID, f"cant-{pid}"), "2")
        espera.until(EC.text_to_be_present_in_element((By.ID, "total-venta"), "130"))
        driver.find_element(By.ID, "btn-guardar-venta").click()
        total = espera.until(EC.visibility_of_element_located((By.ID, "total-registrado")))
        assert "130" in total.text
        evidencia("CP11")

    def test_CP12_cantidad_igual_al_stock(self, sesion, espera, evidencia):
        """Valor límite: el producto tiene 1 unidad; pedir una 2.ª -> aviso "Solo hay 1 unidades"."""
        driver = sesion
        self.abrir_venta(driver, espera)
        nombre = "Oso de peluche gigante 1,5 m"
        pid = self.agregar(driver, espera, nombre)
        driver.find_element(By.CSS_SELECTOR, f"button#prod-{pid}").click()
        assert aviso(espera, "Solo hay 1 unidades")
        assert driver.find_element(By.ID, f"cant-{pid}").get_attribute("value") == "1"
        evidencia("CP12")

    def test_CP13_cantidad_mayor_al_stock(self, sesion, espera, evidencia):
        """Clase inválida: escribir 999 con stock 13 -> la cantidad se ajusta al máximo disponible."""
        driver = sesion
        self.abrir_venta(driver, espera)
        pid = self.agregar(driver, espera, "Osito clásico 25 cm")
        campo = driver.find_element(By.ID, f"cant-{pid}")
        escribir(campo, "999")
        time.sleep(0.3)
        assert campo.get_attribute("value") == "13"
        evidencia("CP13")
