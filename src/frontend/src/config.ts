// Datos del creador y de contacto que aparecen en la página principal.
// Cambie aquí el teléfono o el correo y vuelva a compilar con `npm run build`.
export const CREADOR = {
  nombre: 'Danner Fidel Condori Candia',
  cargo: 'Creador y desarrollador de EmprenD',
  carrera: 'Ingeniería de Sistemas · Universidad Privada Franz Tamayo',
  telefono: '715-383',
  ciudad: 'El Alto, Bolivia',
}

export const APP = {
  nombre: 'EmprenD',
  lema: 'Monitoreo inteligente para tu emprendimiento',
  documento: '/docs/EmprenD_Documento_del_Proyecto.pdf',
}

export function enlaceWhatsApp(mensaje = 'Hola, quiero conocer EmprenD') {
  const digitos = CREADOR.telefono.replace(/\D/g, '')
  const numero = digitos.startsWith('591') ? digitos : `591${digitos}`
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}

/** Rubros de emprendimiento (deben coincidir con Negocio.Rubro en el backend). */
export const RUBROS: [string, string][] = [
  ['REGALOS', 'Peluches y regalos'], ['ROPA', 'Ropa y calzado'], ['CELULARES', 'Accesorios de celulares'],
  ['COMPUTACION', 'Laptops y computación'], ['AUTOMOTRIZ', 'Accesorios y repuestos de autos'], ['HOGAR', 'Artefactos del hogar'],
  ['TECNOLOGIA', 'Tecnología y accesorios'], ['ARTESANIA', 'Artesanía'], ['ABARROTES', 'Abarrotes y despensa'],
  ['LIBRERIA', 'Librería y bazar'], ['COMIDA', 'Comida y bebidas'], ['PANADERIA', 'Panadería y repostería'], ['OTRO', 'Otro'],
]
