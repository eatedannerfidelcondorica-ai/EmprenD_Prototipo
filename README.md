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

## Sistema publicado en la nube

- Dirección: https://jv8dskvn5wpp.ample.run (cuenta demo `rosa@emprend.bo` / `Demo2026!`).
- Servidor Ample con Debian 12, Python 3.12, Gunicorn y PostgreSQL 15 con los datos de demostración.
- El código del servidor que se despliega está en la rama `despliegue` (sin XGBoost ni Celery, por el límite de disco). El servidor se suspende tras un minuto sin uso y despierta con la primera visita.

## Novedades de la versión 1.1

- **Ventas sin internet (PWA):** la pantalla de venta funciona sin conexión; las ventas quedan en cola y se sincronizan solas al volver la señal, sin duplicarse (identificador único por venta). La app se puede instalar en el celular.
- **Escáner de código de barras** con la cámara (Nueva venta y Productos).
- **Venta por voz:** "dos cocas y un pan" agrega los productos al carrito.
- **Calendario alteño** (Alasita, Gran Poder, Carnaval, Día de la Madre, aguinaldo, etc.) usado por el modelo de predicción.
- **Predicción explicada:** cada pronóstico dice en palabras por qué sube o baja.
- **Productos nuevos:** se predicen con productos similares cuando tienen menos de 8 semanas de historial.
- **Precios y mercado:** precios sugeridos con motivo y botón "Aplicar", y comparación anónima con otros negocios (solo medianas y percentiles, mínimo 2 negocios).
- **Cuentas de empleado:** venden, atienden pedidos y registran ingresos, pero no ven costos, finanzas ni reportes, y no pueden anular ventas.
- **Tus datos son tuyos:** descarga de todos los datos en ZIP (CSV + JSON) y respaldo automático diario (`python manage.py respaldar`, tarea Celery 02:30).
- **Verificación en dos pasos (TOTP)** con Google Authenticator o similar.
- **Programa de referidos:** código `EMP-XXXXXX`; quien invita y el invitado ganan un mes gratis.
- **WhatsApp:** compartir catálogo, escribir al negocio, avisar al cliente del estado de su pedido.
- **QR de cobro** del negocio mostrado al elegir pago con QR.
- **Idioma aymara (base)** seleccionable en el panel (ES / AY). La traducción debe ser revisada por un hablante nativo.

Nuevas dependencias: `pyotp`, `segno` (backend) y `@zxing/browser`, `@zxing/library` (frontend). Tras actualizar, ejecutar `python manage.py migrate`.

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
