import type { Exercise, Kind, Muscle } from './types'

interface Opts {
  secondary?: Muscle[]
  kind?: Kind
  compound?: boolean
  dumbbell?: boolean
  step?: number
}

/** Los id son fijos: así, al compartir una rutina, el ejercicio de tu amigo es el mismo que el tuyo. */
function ex(id: string, title: string, muscle: Muscle, description: string, o: Opts = {}): Exercise {
  return {
    id: `base-${id}`,
    title,
    description,
    muscle,
    secondary: o.secondary ?? [],
    kind: o.kind ?? 'weight',
    compound: o.compound ?? false,
    dumbbell: o.dumbbell ?? false,
    step: o.step ?? (o.dumbbell ? 2 : 2.5),
    restSec: null,
    archived: false,
    createdAt: 0,
  }
}

const multi = { compound: true }

export const CATALOG: Exercise[] = [
  // Pecho
  ex('press-banca', 'Press banca', 'pecho', 'Con barra, tumbado. Baja hasta el pecho y empuja.', { ...multi, secondary: ['triceps', 'hombros'] }),
  ex('press-inclinado-mancuernas', 'Press inclinado con mancuernas', 'pecho', 'Banco a unos 30 grados.', { ...multi, dumbbell: true, secondary: ['hombros', 'triceps'] }),
  ex('press-pecho-maquina', 'Press de pecho en máquina', 'pecho', 'Sentado, empuja hacia delante.', { ...multi, step: 5, secondary: ['triceps', 'hombros'] }),
  ex('aperturas-polea', 'Aperturas en polea', 'pecho', 'Codos algo flexionados, junta las manos delante.'),
  ex('contractora', 'Contractora (peck deck)', 'pecho', 'Aperturas sentado en máquina.', { step: 5 }),
  ex('fondos', 'Fondos en paralelas', 'pecho', 'Tronco algo inclinado hacia delante.', { ...multi, kind: 'bodyweight', secondary: ['triceps', 'hombros'] }),
  ex('flexiones', 'Flexiones', 'pecho', 'Cuerpo recto, pecho cerca del suelo.', { ...multi, kind: 'bodyweight', secondary: ['triceps', 'core'] }),
  // Espalda
  ex('dominadas', 'Dominadas', 'espalda', 'Agarre prono. Anota solo el lastre que añadas.', { ...multi, kind: 'bodyweight', secondary: ['biceps'] }),
  ex('jalon-pecho', 'Jalón al pecho', 'espalda', 'Lleva la barra a la parte alta del pecho.', { ...multi, step: 5, secondary: ['biceps'] }),
  ex('remo-barra', 'Remo con barra', 'espalda', 'Tronco inclinado, barra hacia el ombligo.', { ...multi, secondary: ['biceps'] }),
  ex('remo-polea', 'Remo en polea baja', 'espalda', 'Sentado, espalda recta, junta las escápulas.', { ...multi, step: 5, secondary: ['biceps'] }),
  ex('remo-mancuerna', 'Remo con mancuerna a una mano', 'espalda', 'Apoyado en el banco. Anota las repeticiones de un lado.', { ...multi, dumbbell: true, secondary: ['biceps'] }),
  ex('pullover-polea', 'Pullover en polea', 'espalda', 'Brazos casi rectos, baja la barra hasta las caderas.'),
  ex('peso-muerto', 'Peso muerto', 'espalda', 'Desde el suelo, barra pegada a las piernas.', { ...multi, secondary: ['isquios', 'gluteos', 'core'] }),
  // Hombros
  ex('press-militar', 'Press militar', 'hombros', 'De pie, barra por encima de la cabeza.', { ...multi, secondary: ['triceps'] }),
  ex('press-hombro-mancuernas', 'Press de hombro con mancuernas', 'hombros', 'Sentado con respaldo.', { ...multi, dumbbell: true, secondary: ['triceps'] }),
  ex('elevaciones-laterales', 'Elevaciones laterales', 'hombros', 'Sube hasta la altura del hombro, sin impulso.', { dumbbell: true, step: 1 }),
  ex('pajaros', 'Pájaros (deltoides posterior)', 'hombros', 'Tronco inclinado, abre los brazos.', { dumbbell: true, step: 1 }),
  ex('face-pull', 'Face pull', 'hombros', 'Cuerda hacia la cara, codos altos.', { secondary: ['espalda'] }),
  // Bíceps
  ex('curl-biceps', 'Curl de bíceps con barra', 'biceps', 'Codos pegados al cuerpo.', { secondary: ['antebrazo'] }),
  ex('curl-mancuernas', 'Curl con mancuernas', 'biceps', 'Alterno o a la vez, girando la muñeca.', { dumbbell: true, step: 1, secondary: ['antebrazo'] }),
  ex('curl-martillo', 'Curl martillo', 'biceps', 'Palmas enfrentadas.', { dumbbell: true, step: 1, secondary: ['antebrazo'] }),
  ex('curl-predicador', 'Curl predicador', 'biceps', 'Brazos apoyados en el banco.'),
  // Tríceps
  ex('triceps-polea', 'Tríceps en polea', 'triceps', 'Extiende los codos sin mover los hombros.'),
  ex('extension-overhead', 'Extensión por encima de la cabeza', 'triceps', 'Con cuerda o mancuerna, codos altos.'),
  ex('press-frances', 'Press francés', 'triceps', 'Tumbado, baja la barra hacia la frente.'),
  ex('triceps-paralelas', 'Tríceps en paralelas', 'triceps', 'Tronco vertical y codos pegados al cuerpo. Anota solo el lastre que añadas.', { kind: 'bodyweight', secondary: ['pecho', 'hombros'] }),
  // Antebrazo
  ex('curl-muneca', 'Curl de muñeca', 'antebrazo', 'Antebrazos apoyados, flexiona las muñecas.'),
  // Cuádriceps
  ex('sentadilla', 'Sentadilla', 'cuadriceps', 'Barra en la espalda, baja al menos hasta el paralelo.', { ...multi, secondary: ['gluteos', 'core'] }),
  ex('prensa', 'Prensa de piernas', 'cuadriceps', 'Anota el peso de los discos, sin el carro.', { ...multi, step: 5, secondary: ['gluteos'] }),
  ex('hack', 'Sentadilla hack', 'cuadriceps', 'En máquina, espalda apoyada.', { ...multi, step: 5, secondary: ['gluteos'] }),
  ex('bulgara', 'Sentadilla búlgara', 'cuadriceps', 'Pie trasero elevado. Anota las repeticiones de una pierna.', { ...multi, dumbbell: true, secondary: ['gluteos'] }),
  ex('zancadas', 'Zancadas', 'cuadriceps', 'Paso largo, rodilla cerca del suelo. Anota las de una pierna.', { ...multi, dumbbell: true, secondary: ['gluteos'] }),
  ex('extension-cuadriceps', 'Extensión de cuádriceps', 'cuadriceps', 'En máquina, sube hasta estirar la rodilla.', { step: 5 }),
  // Isquios
  ex('peso-muerto-rumano', 'Peso muerto rumano', 'isquios', 'Rodillas casi fijas, cadera hacia atrás.', { ...multi, secondary: ['gluteos', 'espalda'] }),
  ex('curl-femoral-tumbado', 'Curl femoral tumbado', 'isquios', 'Talones hacia el glúteo.', { step: 5 }),
  ex('curl-femoral-sentado', 'Curl femoral sentado', 'isquios', 'Muslos sujetos, flexiona las rodillas.', { step: 5 }),
  // Glúteos
  ex('hip-thrust', 'Hip thrust', 'gluteos', 'Espalda en el banco, empuja con la cadera.', { ...multi, step: 5, secondary: ['isquios'] }),
  ex('abduccion', 'Abducción de cadera en máquina', 'gluteos', 'Abre las rodillas contra la resistencia.', { step: 5 }),
  // Gemelos
  ex('gemelo-pie', 'Elevación de gemelos de pie', 'gemelos', 'Recorrido completo, pausa abajo.', { step: 5 }),
  ex('gemelo-sentado', 'Elevación de gemelos sentado', 'gemelos', 'Rodillas a 90 grados.', { step: 5 }),
  // Core
  ex('plancha', 'Plancha', 'core', 'Antebrazos apoyados, cuerpo recto. Se anota en segundos.', { kind: 'time' }),
  ex('plancha-lateral', 'Plancha lateral', 'core', 'Sobre un antebrazo. Anota los segundos de un lado.', { kind: 'time' }),
  ex('crunch-polea', 'Crunch en polea', 'core', 'De rodillas, acerca las costillas a la cadera.'),
  ex('elevacion-piernas', 'Elevación de piernas colgado', 'core', 'Sin balanceo, sube las rodillas o las piernas.', { kind: 'bodyweight' }),
]
