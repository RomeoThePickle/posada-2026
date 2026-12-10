import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import BallotPage from '@/pages/BallotPage'
import InvalidLinkPage from '@/pages/InvalidLinkPage'

// El organizador es el único que abre estas páginas: no se cargan en la boleta.
const AdminPage = lazy(() => import('@/pages/AdminPage'))
const RevealPage = lazy(() => import('@/pages/RevealPage'))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/v/:token" element={<BallotPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/revelacion" element={<RevealPage />} />
          <Route path="*" element={<InvalidLinkPage />} />
        </Routes>
      </Suspense>
      <Toaster position="top-center" richColors closeButton />
    </BrowserRouter>
  )
}
