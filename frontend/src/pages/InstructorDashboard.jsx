import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import client from '../api/client'

export default function InstructorDashboard() {
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', hint_level: 2 })
  const [error, setError] = useState('')

  const fetchCourses = async () => {
    try {
      const { data } = await client.get('/api/courses/my')
      setCourses(data)
    } catch {
      setError('Failed to load courses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCourses() }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setCreating(true)
    try {
      await client.post('/api/courses/', form)
      setShowModal(false)
      setForm({ name: '', description: '', hint_level: 2 })
      fetchCourses()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create course')
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this course and all its materials?')) return
    try {
      await client.delete(`/api/courses/${id}`)
      setCourses(courses.filter(c => c.id !== id))
    } catch {
      alert('Failed to delete course')
    }
  }

  const hintBadge = (level) => {
    const map = { 1: ['bg-success', 'Minimal hints'], 2: ['bg-warning text-dark', 'Balanced'], 3: ['bg-info text-dark', 'Generous hints'] }
    const [cls, label] = map[level] || map[2]
    return <span className={`badge ${cls}`}>{label}</span>
  }

  return (
    <div className="container py-4">
      {/* Header */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2 className="fw-bold mb-0">
            <i className="bi bi-person-workspace me-2 text-warning"></i>My Courses
          </h2>
          <p className="text-muted mb-0">{courses.length} course{courses.length !== 1 ? 's' : ''} registered</p>
        </div>
        <button className="btn btn-warning fw-semibold" onClick={() => setShowModal(true)}>
          <i className="bi bi-plus-lg me-2"></i>New Course
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Course grid */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-warning" role="status" />
          <p className="mt-2 text-muted">Loading courses…</p>
        </div>
      ) : courses.length === 0 ? (
        <div className="text-center py-5">
          <i className="bi bi-journal-x display-4 text-muted"></i>
          <h5 className="mt-3 text-muted">No courses yet</h5>
          <p className="text-muted">Create your first course to get started</p>
          <button className="btn btn-warning" onClick={() => setShowModal(true)}>
            <i className="bi bi-plus-lg me-2"></i>Create Course
          </button>
        </div>
      ) : (
        <div className="row g-4">
          {courses.map(course => (
            <div key={course.id} className="col-md-6 col-lg-4">
              <div className="card h-100 shadow-sm border-0">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <h5 className="card-title mb-0 fw-bold">{course.name}</h5>
                    {course.is_active
                      ? <span className="badge bg-success-subtle text-success">Active</span>
                      : <span className="badge bg-secondary">Inactive</span>
                    }
                  </div>

                  <p className="text-muted small mb-3" style={{ minHeight: '2.5rem' }}>
                    {course.description || <em>No description</em>}
                  </p>

                  <div className="d-flex flex-wrap gap-2 mb-3">
                    <span className="badge bg-dark">
                      <i className="bi bi-key me-1"></i>{course.course_code}
                    </span>
                    {hintBadge(course.hint_level)}
                    <span className="badge bg-secondary">
                      <i className="bi bi-people me-1"></i>{course.enrollment_count ?? 0} students
                    </span>
                  </div>
                </div>

                <div className="card-footer bg-transparent border-0 d-flex gap-2 pb-3 px-3">
                  <Link
                    to={`/instructor/courses/${course.id}`}
                    className="btn btn-dark btn-sm flex-grow-1"
                  >
                    <i className="bi bi-gear me-1"></i>Manage
                  </Link>
                  <button
                    className="btn btn-outline-danger btn-sm"
                    onClick={() => handleDelete(course.id)}
                  >
                    <i className="bi bi-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Course Modal */}
      {showModal && (
        <div className="modal show d-block" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">
                  <i className="bi bi-journal-plus me-2 text-warning"></i>New Course
                </h5>
                <button className="btn-close" onClick={() => setShowModal(false)} />
              </div>
              <form onSubmit={handleCreate}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Course Name <span className="text-danger">*</span></label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Introduction to Thermodynamics"
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Description</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Brief course description…"
                      value={form.description}
                      onChange={e => setForm({ ...form, description: e.target.value })}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">
                      Assistant Hint Level
                      <span className="ms-2 text-muted fw-normal small">
                        — How much guidance the AI gives students
                      </span>
                    </label>
                    <div className="d-flex gap-2">
                      {[
                        [1, 'Minimal', 'Socratic only'],
                        [2, 'Balanced', 'Hints + nudges'],
                        [3, 'Generous', 'More guidance'],
                      ].map(([val, label, sub]) => (
                        <div
                          key={val}
                          className={`card flex-fill text-center p-2 border-2 ${form.hint_level === val ? 'border-warning bg-warning bg-opacity-10' : ''}`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setForm({ ...form, hint_level: val })}
                        >
                          <div className="fw-semibold small">{label}</div>
                          <div className="text-muted" style={{ fontSize: '0.7rem' }}>{sub}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-warning fw-semibold" disabled={creating}>
                    {creating
                      ? <><span className="spinner-border spinner-border-sm me-2" />Creating…</>
                      : <><i className="bi bi-check-lg me-1"></i>Create Course</>
                    }
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
