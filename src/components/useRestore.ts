import { useUi } from './context'
import { FileError, readBackup } from '../db/transfer'
import { fmtDate } from '../domain/format'
import { pickFile } from './files'

/** Elegir una copia, comprobarla, pedir confirmación y restaurarla. */
export function useRestore() {
  const { toast, confirm } = useUi()
  return async () => {
    const text = await pickFile()
    if (text === null) return
    try {
      const info = readBackup(text)
      const from = info.exportedAt ? ` del ${fmtDate(info.exportedAt)}` : ''
      const ok = await confirm({
        title: 'Restaurar copia',
        text: `La copia${from} tiene ${info.workouts} entrenos y ${info.sets} series. Sustituirá todo lo que hay ahora en este móvil.`,
        ok: 'Restaurar',
        danger: true,
      })
      if (!ok) return
      await info.restore()
      toast('Copia restaurada')
    } catch (e) {
      toast(e instanceof FileError ? e.message : 'No se ha podido restaurar la copia.', 'error')
    }
  }
}
