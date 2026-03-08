import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

/**
 * Wraps a route and redirects to /login if user is not authenticated.
 * Optionally restricts to a specific role.
 */
export default function ProtectedRoute({ children, role }) {
  const { user } = useAuth()

  if (!user) return <Navigate to="/login" replace />

  if (role && user.role !== role) {
    const redirect = user.role === 'instructor' ? '/instructor/dashboard' : '/student/dashboard'
    return <Navigate to={redirect} replace />
  }

  return children
}
