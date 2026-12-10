import { LockKeyhole } from 'lucide-react'
import { NoticePanel, PosadaPage } from '@/components/Layout'

export default function InvalidLinkPage() {
  return (
    <PosadaPage>
      <NoticePanel icon={<LockKeyhole size={34} />} eyebrow="AQUÍ NO HAY BOLETA" title="Pídele tu link al organizador.">
        <p>
          Cada quien tiene un link personal para votar.
          <br />
          Sin él no se puede votar (ni hacer trampa).
        </p>
      </NoticePanel>
    </PosadaPage>
  )
}
