import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { AppLayout } from '@/components/layout/AppLayout'
import IndexPage from '@/pages/IndexPage'
import ClassesPage from '@/pages/ClassesPage'
import RelationsPage from '@/pages/RelationsPage'
import PropertiesPage from '@/pages/PropertiesPage'
import InstancesPage from '@/pages/InstancesPage'
import InstancesListPage from '@/pages/InstancesListPage'
import ActionTypesPlaceholder from '@/pages/ActionTypesPlaceholder'
import InferenceRulesPage from '@/pages/InferenceRulesPage'

export default function App() {
  return (
    <BrowserRouter>
      <Toaster theme="dark" position="bottom-center" />
      <Routes>
        <Route path="/" element={<Navigate to="/ontologies" replace />} />
        <Route path="/ontologies" element={<IndexPage />} />
        <Route element={<AppLayout />}>
          <Route path="/ontologies/:id/classes" element={<ClassesPage />} />
          <Route path="/ontologies/:id/relations" element={<RelationsPage />} />
          <Route path="/ontologies/:id/properties" element={<PropertiesPage />} />
          <Route path="/ontologies/:id/instances" element={<InstancesPage />} />
          <Route path="/ontologies/:id/instances/list" element={<InstancesListPage />} />
          <Route path="/ontologies/:id/action-types" element={<ActionTypesPlaceholder />} />
          <Route path="/ontologies/:id/inference-rules" element={<InferenceRulesPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}