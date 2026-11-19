# EmprenD — Prototipo funcional

Sistema web de monitoreo y control de microemprendimientos locales con predicción de demanda.
Proyecto Integrador II — UNIFRANZ. Autor: Danner Fidel Condori Candia.

Informe completo (APA 7): [docs/H4_T2_Condori_Danner.pdf](docs/H4_T2_Condori_Danner.pdf)

## Estructura

```
EmprenD_Prototipo/
├── src/
│   ├── backend/      API REST en Django 5.2 + Django REST Framework (JWT, Argon2)
│   │   └── apps/     cuentas, inventario, ventas, prediccion, analitica
│   └── frontend/     Interfaz en React 19 + TypeScript + Vite
├── tests/
│   ├── unitarias/    Pruebas de caja blanca (pytest + pytest-django)
│   └── selenium/     Pruebas de caja negra automatizadas (Selenium WebDriver)
├── docs/             Diagramas, evidencias, reportes de cobertura y de Selenium
├── pytest.ini
├── .coveragerc
└── requirements-pruebas.txt
```

## Funcionalidades principales del prototipo

| N.º | Funcionalidad | Validaciones |
|----|---------------|--------------|
| 1 | Inicio de sesión con bloqueo temporal | campos obligatorios, formato de correo, credenciales, bloqueo de 15 min al 5.º intento fallido |
| 2 | Gestión de productos (crear, editar, dar de baja, buscar) | nombre obligatorio, precio mayor a cero, stock y mínimo no negativos |
| 3 | Registro de ventas con descuento automático de stock | cantidad mayor a cero, no se vende más de lo disponible, venta vacía rechazada |
| 4 | Alertas de stock mínimo y predicción de demanda semanal (Random Forest / XGBoost) | cantidad sugerida redondeada al paquete del proveedor |
| 5 | Reportes y finanzas (exportación a Excel) | filtros por fecha, acceso solo al propio negocio |

## Instalación

```bash
python -m venv venv
venv\Scripts\activate            # Windows  (Linux/macOS: source venv/bin/activate)
pip install -r src/backend/requirements.txt -r requirements-pruebas.txt

cd src/frontend
npm install
npm run build                    # genera src/backend/frontend_dist
cd ../backend
python manage.py migrate
python manage.py runserver       # http://127.0.0.1:8000
```

Sin la variable `DB_NAME` el sistema usa la base SQLite de demostración `emprend_demo.sqlite3`.
Cuenta de demostración: `rosa@emprend.bo` / `Demo2026!`.

## Pruebas

```bash
# Caja blanca + pruebas existentes de la API, con cobertura de sentencias y ramas
python -m pytest tests/unitarias src/backend/apps/ventas/tests.py --cov --cov-report=term --cov-report=html

# Caja negra con Selenium (levanta su propio servidor en el puerto 8001 con una copia limpia de la base)
python -m pytest tests/selenium -v --html=docs/reporte_selenium.html --self-contained-html
```

Para ver el navegador mientras se ejecutan las pruebas: `set SELENIUM_HEADLESS=0` (Windows) o
`export SELENIUM_HEADLESS=0` (Linux/macOS).

Las capturas de evidencia quedan en `docs/evidencias/evidencia_CPxx.png` y el reporte de cobertura en
`docs/cobertura_html/index.html`.
