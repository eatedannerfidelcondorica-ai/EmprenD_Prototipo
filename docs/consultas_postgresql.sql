\echo '--- Tablas y registros en PostgreSQL (base emprend) ---'
SELECT 'usuario' tabla, count(*) FROM usuario UNION ALL SELECT 'negocio',count(*) FROM negocio UNION ALL SELECT 'producto',count(*) FROM producto UNION ALL SELECT 'venta',count(*) FROM venta UNION ALL SELECT 'detalle_venta',count(*) FROM detalle_venta UNION ALL SELECT 'prediccion',count(*) FROM prediccion UNION ALL SELECT 'alerta',count(*) FROM alerta;
\echo '--- Ultima venta registrada desde la interfaz ---'
SELECT v.id, to_char(v.fecha_hora AT TIME ZONE 'America/La_Paz','DD/MM/YYYY HH24:MI') fecha, p.nombre producto, d.cantidad, d.precio_unitario, d.subtotal, v.total FROM venta v JOIN detalle_venta d ON d.venta_id=v.id JOIN producto p ON p.id=d.producto_id ORDER BY v.id DESC LIMIT 1;
\echo '--- Stock actualizado y movimiento de salida ---'
SELECT p.nombre, p.stock_actual, m.tipo, m.cantidad, m.motivo FROM producto p JOIN movimiento_inventario m ON m.producto_id=p.id WHERE p.id=306 ORDER BY m.id DESC LIMIT 1;
