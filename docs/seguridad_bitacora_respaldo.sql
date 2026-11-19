\echo '--- PS07: bitácora de la venta registrada desde la interfaz ---'
SELECT b.accion, b.entidad, b.entidad_id, b.detalle, u.email AS usuario, b.ip, to_char(b.fecha AT TIME ZONE 'America/La_Paz','DD/MM/YYYY HH24:MI') AS fecha
FROM bitacora b LEFT JOIN usuario u ON u.id=b.usuario_id WHERE b.accion IN ('REGISTRAR_VENTA','ANULAR_VENTA') ORDER BY b.id DESC LIMIT 3;
