import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { AppLayout } from '@/components/layout/AppLayout'
import IndexPage from '@/pages/IndexPage'
import ClassesPage from '@/pages/ClassesPage'
import RelationsPage from '@/pages/RelationsPage'
import PropertiesPage from '@/pages/PropertiesPage'
import InstancesPage from '@/pages/InstancesPage'
import ActionTypesPage from '@/pages/ActionTypesPage'
import InferenceRulesPage from '@/pages/InferenceRulesPage'
import SparqlPage from '@/pages/SparqlPage'
import GlobalSearchPage from '@/pages/GlobalSearchPage'
import ValidationPage from '@/pages/ValidationPage'
import ReasoningPage from '@/pages/ReasoningPage'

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
          <Route path="/ontologies/:id/action-types" element={<ActionTypesPage />} />
          <Route path="/ontologies/:id/inference-rules" element={<InferenceRulesPage />} />
          <Route path="/ontologies/:id/sparql" element={<SparqlPage />} />
          <Route path="/ontologies/:id/reasoning" element={<ReasoningPage />} />
          <Route path="/ontologies/:id/search" element={<GlobalSearchPage />} />
          <Route path="/ontologies/:id/validation" element={<ValidationPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}