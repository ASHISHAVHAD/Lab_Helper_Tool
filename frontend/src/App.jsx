import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'

import Login from './pages/Login'
import Register from './pages/Register'
import InstructorDashboard from './pages/InstructorDashboard'
import CourseManagement from './pages/CourseManagement'
import StudentDashboard from './pages/StudentDashboard'
import ChatPage from './pages/ChatPage'

function RootRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={user.role === 'instructor' ? '/instructor/dashboard' : '/student/dashboard'} replace />
}

function Layout({ children, noNav }) {
  return (
    <>
      {!noNav && <Navbar />}
      {children}
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Layout noNav><Login /></Layout>} />
          <Route path="/register" element={<Layout noNav><Register /></Layout>} />

          {/* Root redirect */}
          <Route path="/" element={<Layout noNav><RootRedirect /></Layout>} />

          {/* Instructor */}
          <Route path="/instructor/dashboard" element={
            <ProtectedRoute role="instructor">
              <Layout><InstructorDashboard /></Layout>
            </ProtectedRoute>
          } />
          <Route path="/instructor/courses/:courseId" element={
            <ProtectedRoute role="instructor">
              <Layout><CourseManagement /></Layout>
            </ProtectedRoute>
          } />

          {/* Student */}
          <Route path="/student/dashboard" element={
            <ProtectedRoute role="student">
              <Layout><StudentDashboard /></Layout>
            </ProtectedRoute>
          } />
          <Route path="/student/chat/:courseId" element={
            <ProtectedRoute role="student">
              <Layout><ChatPage /></Layout>
            </ProtectedRoute>
          } />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
