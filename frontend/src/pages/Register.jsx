import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '', email: '', password: '', confirmPassword: '', role: 'student',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (form.password !== form.confirmPassword) {
      return setError('Passwords do not match')
    }
    if (form.password.length < 6) {
      return setError('Password must be at least 6 characters')
    }

    setLoading(true)
    try {
      await register(form.name, form.email, form.password, form.role)
      navigate('/login', { state: { registered: true } })
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-vh-100 d-flex align-items-center bg-light py-5">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-6 col-lg-5">

            <div className="text-center mb-4">
              <i className="bi bi-mortarboard-fill display-4 text-warning"></i>
              <h2 className="fw-bold mt-2">Create Account</h2>
              <p className="text-muted">Join the Lab RAG Assistant</p>
            </div>

            {/* Role selector cards */}
            <div className="row g-3 mb-4">
              {[
                { value: 'student', icon: 'bi-person-fill', label: 'Student', desc: 'Enroll in courses and get guided help' },
                { value: 'instructor', icon: 'bi-person-workspace', label: 'Instructor', desc: 'Create courses and upload materials' },
              ].map(({ value, icon, label, desc }) => (
                <div className="col-6" key={value}>
                  <div
                    className={`card border-2 cursor-pointer h-100 ${form.role === value ? 'border-warning bg-warning bg-opacity-10' : 'border-light'}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setForm({ ...form, role: value })}
                  >
                    <div className="card-body text-center p-3">
                      <i className={`bi ${icon} fs-3 ${form.role === value ? 'text-warning' : 'text-muted'}`}></i>
                      <div className="fw-semibold mt-1">{label}</div>
                      <small className="text-muted">{desc}</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="card shadow-sm border-0">
              <div className="card-body p-4">
                {error && (
                  <div className="alert alert-danger py-2">
                    <i className="bi bi-exclamation-circle me-2"></i>{error}
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Full Name</label>
                    <input
                      type="text"
                      name="name"
                      className="form-control"
                      placeholder="John Doe"
                      value={form.name}
                      onChange={onChange}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Email</label>
                    <input
                      type="email"
                      name="email"
                      className="form-control"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={onChange}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Password</label>
                    <input
                      type="password"
                      name="password"
                      className="form-control"
                      placeholder="Min 6 characters"
                      value={form.password}
                      onChange={onChange}
                      required
                    />
                  </div>

                  <div className="mb-4">
                    <label className="form-label fw-semibold">Confirm Password</label>
                    <input
                      type="password"
                      name="confirmPassword"
                      className="form-control"
                      placeholder="Repeat password"
                      value={form.confirmPassword}
                      onChange={onChange}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn-warning w-100 fw-semibold text-dark"
                    disabled={loading}
                  >
                    {loading
                      ? <><span className="spinner-border spinner-border-sm me-2" />Creating account…</>
                      : <><i className="bi bi-person-plus me-2"></i>Create Account</>
                    }
                  </button>
                </form>
              </div>
            </div>

            <p className="text-center text-muted mt-3">
              Already have an account?{' '}
              <Link to="/login" className="text-decoration-none fw-semibold">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
